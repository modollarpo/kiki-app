import type { Pool } from "pg";
import { logger } from "../logger";
import { hashPassword } from "../auth";
import { demoSeedPassword } from "../env";
import { sanitizeClickUrl } from "../click-url";
import type { DbLike } from "./types";

export async function runMigrations(db: DbLike, pool: Pool) {
  // Widen any pre-existing 32-bit INTEGER columns to BIGINT. Tables created
  // before this fix stored millisecond-epoch timestamps in INTEGER, which
  // overflow on PostgreSQL. Idempotent: after the first run no `integer`
  // columns remain, so the loop is a no-op. PG-only (the DO block is pl/pgSQL).
  try {
    await pool.query(`
      DO $$
      DECLARE r record;
      BEGIN
        FOR r IN
          SELECT table_name, column_name
          FROM information_schema.columns
          WHERE table_schema = 'public' AND data_type = 'integer'
        LOOP
          EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE bigint',
                         r.table_name, r.column_name);
        END LOOP;
      END $$;
    `);
  } catch (e) {
    logger.warn("[DB] integer->bigint widen skipped:", { error: (e as Error).message });
  }

  // Revenue backfill for legacy rows (revenue defaults to 0 in schema).
  await db.exec(
    "UPDATE campaigns SET revenue = spend * roas WHERE revenue IS NULL OR revenue = 0"
  );

  // ── Commerce-Revenue Closed-Loop LTV migrations ──────────────
  // Idempotent column additions (safe for both pg and sqlite).
  const addColumnIfMissing = async (table: string, column: string, definition: string) => {
    try {
      await db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    } catch {
      // Column already exists (or not supported) — safe to ignore.
    }
  };

  await addColumnIfMissing("signals", "customer_id", "TEXT");
  await addColumnIfMissing("signals", "segment", "TEXT NOT NULL DEFAULT 'low'");
  await addColumnIfMissing("signals", "bid_multiplier", "REAL NOT NULL DEFAULT 1.0");
  await addColumnIfMissing("ltv_predictions", "customer_id", "TEXT");
  await addColumnIfMissing("users", "trial_ends_at", "TEXT");
  await addColumnIfMissing("users", "status", "TEXT NOT NULL DEFAULT 'active'");
  await addColumnIfMissing("users", "updated_at", "TEXT");
  await addColumnIfMissing("users", "mfa_enabled", "INTEGER NOT NULL DEFAULT 0");
  await addColumnIfMissing("users", "mfa_secret", "TEXT");
  await addColumnIfMissing("users", "mfa_backup_codes", "TEXT");
  await addColumnIfMissing("contacts", "tenant_id", "TEXT");
  await addColumnIfMissing("wallet_cards", "issuer", "TEXT NOT NULL DEFAULT 'local'");
  await addColumnIfMissing("wallet_cards", "issuer_card_id", "TEXT");
  await addColumnIfMissing("customer_profiles", "realized_ltv", "REAL NOT NULL DEFAULT 0");
  await addColumnIfMissing("customer_profiles", "realized_orders", "INTEGER NOT NULL DEFAULT 0");
  await addColumnIfMissing("customer_profiles", "last_commerce_sync_at", "TEXT");
  await addColumnIfMissing("customer_profiles", "commerce_platform", "TEXT");
  await addColumnIfMissing("customer_profiles", "identity_hash", "TEXT");
  await addColumnIfMissing("commerce_connections", "auth_type", "TEXT NOT NULL DEFAULT 'api_key'");
  await addColumnIfMissing("kyc_documents", "file_name", "TEXT");
  await addColumnIfMissing("kyc_documents", "mime_type", "TEXT");
  await addColumnIfMissing("kyc_documents", "file_size", "INTEGER NOT NULL DEFAULT 0");
  await addColumnIfMissing("kyc_documents", "content_base64", "TEXT");
  await addColumnIfMissing("kyc_documents", "uploaded_by", "TEXT");
  await addColumnIfMissing("fraud_events", "status", "TEXT NOT NULL DEFAULT 'open'");
  await addColumnIfMissing("fraud_events", "acknowledged_by", "TEXT");
  await addColumnIfMissing("fraud_events", "resolved_by", "TEXT");
  await addColumnIfMissing("fraud_events", "resolved_at", "TEXT");

  // External platform identifiers so bidding decisions can be pushed back to
  // the real ad sets (bids live on ad sets, not campaign budgets).
  await addColumnIfMissing("campaigns", "platform_campaign_id", "TEXT");
  await addColumnIfMissing("campaigns", "platform_ad_set_id", "TEXT");
  // Columns written by the mobile campaign create/update routes.
  await addColumnIfMissing("campaigns", "description", "TEXT");
  await addColumnIfMissing("campaigns", "daily_budget", "REAL");
  await addColumnIfMissing("campaigns", "start_date", "TEXT");
  await addColumnIfMissing("campaigns", "end_date", "TEXT");
  await addColumnIfMissing("campaigns", "auto_pause", "INTEGER NOT NULL DEFAULT 1");
  await addColumnIfMissing("campaigns", "smart_bidding", "INTEGER NOT NULL DEFAULT 1");

  // Idempotency key so a retried wallet spend is applied at most once.
  await addColumnIfMissing("wallet_transactions", "idempotency_key", "TEXT");

  // `oaas_tasks.confidence` was NOT NULL, but OaaS tasks generated from live
  // campaign data report confidence as NULL (no model evaluated them). Drop the
  // constraint on existing tables. PG-only statement; ignored on SQLite.
  try {
    await db.exec("ALTER TABLE oaas_tasks ALTER COLUMN confidence DROP NOT NULL");
  } catch { /* sqlite or already nullable */ }

  for (const ddl of [
    "CREATE INDEX IF NOT EXISTS idx_signals_customer ON signals(tenant_id, customer_id)",
    "CREATE INDEX IF NOT EXISTS idx_ltv_customer ON ltv_predictions(tenant_id, customer_id)",
    "CREATE INDEX IF NOT EXISTS idx_customer_identity ON customer_profiles(tenant_id, identity_hash)",
  ]) {
    try {
      await db.exec(ddl);
    } catch (e) {
      logger.warn("[DB] index migration skipped", { ddl, error: (e as Error).message.split("\n")[0] });
    }
  }

  // Enforce one-time application of an idempotent wallet spend. Partial index
  // so the many legacy/seed rows with a NULL key are unaffected.
  // Failure here means pre-existing duplicate keys; surface it instead of
  // silently running without the guarantee.
  try {
    await db.exec(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_wallet_tx_idempotency ON wallet_transactions(idempotency_key) WHERE idempotency_key IS NOT NULL"
    );
  } catch (e) {
    logger.error("[DB] idempotency index not created — duplicate wallet keys need review", {
      error: (e as Error).message.split("\n")[0],
    });
  }
}

export async function seedIfEmpty(db: DbLike) {
  const userCount = (await db.prepare("SELECT COUNT(*) as c FROM users").get()) as { c: number };
  if (userCount.c > 0) return;

  const trialEnd = new Date(Date.now() + 14 * 86400000).toISOString();
  const insertUser = db.prepare(`
    INSERT INTO users (id, email, name, password, role, tenant_id, tenant_name, plan, avatar_initials, trial_ends_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  await insertUser.run("u1", "demo@keekii.net", "Demo User", hashPassword(demoSeedPassword("user")), "advertiser", "t1", "Demo Workspace", "growth", "DU", trialEnd);
  await insertUser.run("u2", "admin@keekii.net", "Admin User", hashPassword(demoSeedPassword("admin")), "superadmin", "t2", "Keekii Inc.", "enterprise", "AU", trialEnd);

  const insertCampaign = db.prepare(`
    INSERT INTO campaigns (id, tenant_id, name, platform, status, roas, spend, budget, impressions, clicks, conversions, cpa, ltv_predicted, revenue)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const campaigns = [
    ["c1", "t1", "Q4 Fitness Acquisition", "meta", "active", 4.23, 8400, 15000, 245000, 12800, 420, 20.0, 312],
    ["c2", "t1", "Retargeting - Cart Abandon", "google", "active", 6.87, 4200, 10000, 180000, 9200, 680, 6.18, 485],
    ["c3", "t1", "Brand Awareness YouTube", "youtube", "active", 2.10, 12000, 20000, 520000, 28000, 120, 100.0, 180],
    ["c4", "t1", "TikTok Gen-Z Acquisition", "tiktok", "active", 3.45, 6500, 12000, 380000, 21000, 340, 19.12, 265],
    ["c5", "t1", "LinkedIn B2B Lead Gen", "linkedin", "paused", 1.82, 3200, 8000, 45000, 2100, 45, 71.11, 520],
    ["c6", "t1", "Programmatic Display Q4", "display", "active", 2.90, 5800, 10000, 890000, 15600, 280, 20.71, 195],
    ["c7", "t1", "Snapchat Stories Campaign", "snapchat", "draft", 0, 0, 5000, 0, 0, 0, 0, 0],
    ["c8", "t1", "Pinterest Holiday Shopping", "pinterest", "completed", 5.12, 9800, 12000, 310000, 18500, 520, 18.85, 380],
  ];
  for (const c of campaigns) {
    // Revenue is derived from ROAS × spend so downstream features (OaaS fees,
    // analytics, MMM) read a consistent figure rather than a default of 0.
    const revenue = Math.round((c[5] as number) * (c[6] as number));
    await insertCampaign.run(...c, revenue);
  }

  const insertAgent = db.prepare(`
    INSERT INTO agents (id, tenant_id, name, type, status, task, metric, color, last_action, action_count, config)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const agents = [
    ["a1", "t1", "Bidding Agent", "bidding", "running", "Optimizing bids across 5 active campaigns using LTV-weighted ROAS targeting", "+12.3% ROAS", "#005CFF", "Adjusted Meta bid from $2.40 to $2.18", 847, '{"model":"gpt-4o-mini","interval":300,"strategy":"ltv_weighted_roas"}'],
    ["a2", "t1", "Creative Agent", "creative", "running", "Analyzing 24 ad creatives, auto-generating variants for A/B testing", "24 variants", "#31F3C3", "Generated 3 new headline variants for Q4 Fitness", 312, '{"model":"gpt-4o","minScore":7,"autoGenerate":true}'],
    ["a3", "t1", "Smart Pacing", "pacing", "running", "Distributing $42K daily budget across time zones for optimal delivery", "98.2% pace", "#00D4AA", "Reallocated $1,200 from off-peak to prime time", 1204, '{"pacingAlgorithm":"even","dayparting":true,"timezoneAware":true}'],
    ["a4", "t1", "Signals Agent", "signals", "running", "Processing 2.4K conversion signals/hr, enriching with 90-day LTV predictions", "2.4K sig/hr", "#8B5CF6", "Enriched batch of 142 signals with LTV scores", 5621, '{"batchSize":100,"enrichmentModel":"ltv-v2","confidenceThreshold":0.7}'],
    ["a5", "t1", "SyncBrain Router", "syncbrain", "running", "Routing AI tasks across Azure OpenAI GPT-4o-mini and GPT-4o", "47 routes/min", "#F59E0B", "Routed creative analysis to GPT-4o (complex task)", 12847, '{"primaryModel":"gpt-4o-mini","fallbackModel":"gpt-4o","costThreshold":0.01}'],
    ["a6", "t1", "OaaS Optimizer", "oaas", "running", "Running 18 optimization tasks daily across budget, bidding, and creative", "18 tasks/day", "#EF4444", "Completed budget reallocation optimization", 456, '{"maxConcurrent":3,"taskTypes":["budget","bidding","creative","scheduling"]}'],
  ];
  for (const a of agents) await insertAgent.run(...a);

  const insertEntity = db.prepare("INSERT INTO kyc_entities (id, tenant_id, name, entity_type, jurisdiction, verification_status, documents_uploaded, documents_required, checks_passed, checks_failed, next_review, compliance_score) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
  await insertEntity.run("ke1", "t1", "Acme Corp LLC", "Corporation", "Delaware, US", "verified", 5, 5, 4, 0, "2026-09-15", 100);
  await insertEntity.run("ke2", "t1", "TechVentures GmbH", "GmbH", "Berlin, Germany", "pending", 3, 6, 2, 0, null, 67);
  await insertEntity.run("ke3", "t1", "GlobalTrade Holdings", "Holding Company", "Singapore", "flagged", 4, 5, 2, 1, "2026-07-20", 55);

  const insertDoc = db.prepare("INSERT INTO kyc_documents (id, tenant_id, entity_id, name, status) VALUES (?, ?, ?, ?, ?)");
  await insertDoc.run("kd1", "t1", "ke1", "Certificate of Incorporation", "uploaded");
  await insertDoc.run("kd2", "t1", "ke1", "Board Resolution", "uploaded");
  await insertDoc.run("kd3", "t1", "ke1", "UBO Declaration", "uploaded");
  await insertDoc.run("kd4", "t1", "ke1", "Proof of Address", "uploaded");
  await insertDoc.run("kd5", "t1", "ke1", "Financial Statements (Audited)", "uploaded");
  await insertDoc.run("kd6", "t1", "ke2", "Commercial Register Extract", "uploaded");
  await insertDoc.run("kd7", "t1", "ke2", "UBO Declaration", "pending");
  await insertDoc.run("kd8", "t1", "ke2", "Tax ID Certificate", "uploaded");
  await insertDoc.run("kd9", "t1", "ke3", "Certificate of Good Standing", "missing");
  await insertDoc.run("kd10", "t1", "ke3", "Source of Funds Declaration", "uploaded");

  const insertCheck = db.prepare("INSERT INTO kyc_checks (id, tenant_id, entity_id, check_name, status, check_date) VALUES (?, ?, ?, ?, ?, ?)");
  await insertCheck.run("kc1", "t1", null, "OFAC Sanctions Screening", "passed", "2026-07-01");
  await insertCheck.run("kc2", "t1", null, "EU Sanctions List", "passed", "2026-07-01");
  await insertCheck.run("kc3", "t1", null, "PEP Screening", "passed", "2026-07-01");
  await insertCheck.run("kc4", "t1", "ke3", "Adverse Media Check", "failed", "2026-07-10");
  await insertCheck.run("kc5", "t1", null, "UBO Verification", "passed", "2026-07-05");
  await insertCheck.run("kc6", "t1", null, "Business Continuity Check", "passed", "2026-07-03");
  await insertCheck.run("kc7", "t1", null, "Source of Wealth", "pending", null);

  await db.prepare("INSERT INTO wallets (id, tenant_id, balance, currency) VALUES (?, ?, ?, ?)").run("w1", "t1", 84200, "USD");
  // Matching ledger entry so wallets.balance reconciles with the transaction
  // ledger (SUM of credit/debit) — keeps nightly reconciliation clean on demo data.
  await db.prepare("INSERT INTO wallet_transactions (id, wallet_id, type, amount, description, campaign, status) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run("tx_seed_w1", "w1", "credit", 84200, "Initial funding", null, "settled");
  const insertCard = db.prepare("INSERT INTO wallet_cards (id, wallet_id, last4, brand, \"limit\", spent, campaign, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  await insertCard.run("wc1", "w1", "4892", "Visa", 15000, 8400, "Q4 Fitness", "active");
  await insertCard.run("wc2", "w1", "2341", "Mastercard", 10000, 4200, "Retargeting", "active");
  await insertCard.run("wc3", "w1", "5561", "Amex", 5000, 0, "TikTok Gen-Z", "frozen");

  const insertNotif = db.prepare("INSERT INTO notifications (id, tenant_id, user_id, severity, title, body, read, link) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  await insertNotif.run("n1", "t1", "u1", "success", "Bidding Agent optimized 12 bids", "Average ROAS improved by 0.3× across Meta campaigns", 0, "/dashboard/agents");
  await insertNotif.run("n2", "t1", "u1", "warning", "Budget threshold reached", "Retargeting campaign at 85% budget utilization", 0, "/dashboard/campaigns");
  await insertNotif.run("n3", "t1", "u1", "info", "LTV model updated", "Prediction accuracy improved to 94.2% on validation set", 1, "/dashboard/syncbrain");
  await insertNotif.run("n4", "t1", "u1", "critical", "Fraud alert: 127 IVT events blocked", "Estimated $4,240 in wasted spend prevented today", 0, "/dashboard/fraud");

  logger.info("[DB] Seeded database with demo data");
}

// Backfills the feature tables added after the original seed. Idempotent: each
// table is only populated when empty, so existing data is never overwritten.
export async function seedFeatureDemoIfEmpty(db: DbLike) {
  const tid = "t1";
  const countOf = async (table: string) =>
    ((await db.prepare(`SELECT COUNT(*) as c FROM ${table}`).get()) as { c: number }).c;

  if ((await countOf("profit_margins")) === 0) {
    const ins = db.prepare(`
      INSERT INTO profit_margins (id, tenant_id, sku, product_name, cogs, price, margin_pct, stock)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const products: Array<[string, string, number, number, number]> = [
      ["SKU-001", "Widget Pro", 12.5, 49.99, 180],
      ["SKU-002", "Basic Widget", 3.2, 19.99, 640],
      ["SKU-003", "Premium Bundle", 28.0, 89.99, 95],
      ["SKU-004", "Starter Kit", 18.75, 39.99, 210],
      ["SKU-005", "Pro Accessory", 9.1, 24.99, 430],
      ["SKU-006", "Economy Pack", 14.4, 22.0, 320],
      ["SKU-007", "Loss Leader Bundle", 18.0, 19.99, 150],
    ];
    for (const [sku, name, cogs, price, stock] of products) {
      const margin = price > 0 ? Number((((price - cogs) / price) * 100).toFixed(2)) : 0;
      await ins.run(`pm_${sku.toLowerCase()}`, tid, sku, name, cogs, price, margin, stock);
    }
  }

  if ((await countOf("creators")) === 0) {
    const ins = db.prepare(`
      INSERT INTO creators (id, tenant_id, name, handle, platform, promo_code, cost, total_conversions, total_revenue, total_ltv)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const creators: Array<[string, string, string, string, string, number, number, number, number]> = [
      ["cr1", "Ava Lifestyle", "@avalifestyle", "instagram", "AVA15", 5000, 1240, 18600, 22500],
      ["cr2", "FitWithMark", "@fitwithmark", "tiktok", "MARK20", 8000, 2100, 31500, 40200],
      ["cr3", "TechDealsDaily", "@techdeals", "youtube", "TECH10", 12000, 890, 26700, 33800],
      ["cr4", "Sarah Eats", "@saraheats", "instagram", "SARA5", 3000, 620, 9300, 11400],
    ];
    for (const c of creators) await ins.run(c[0], tid, c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8]);
  }

  if ((await countOf("creative_attributions")) === 0) {
    const ins = db.prepare(`
      INSERT INTO creative_attributions (id, tenant_id, creative_id, platform, campaign_id, model, attributions, total_revenue, total_ltv)
      VALUES (?, ?, ?, ?, ?, 'last_touch', ?, ?, ?)
    `);
    const rows: Array<[string, string, string, string, number, number, number]> = [
      ["crtv_c1_v1", "meta", "c1", "meta", 420, 35532, 131040],
      ["crtv_c2_v1", "google", "c2", "google", 680, 28854, 329800],
      ["crtv_c3_v1", "youtube", "c3", "youtube", 120, 25200, 21600],
      ["crtv_c4_v1", "tiktok", "c4", "tiktok", 340, 22425, 90100],
    ];
    for (const r of rows) await ins.run(`ca_${r[0]}`, tid, r[0], r[1], r[2], r[4], r[5], r[6]);
  }

  if ((await countOf("attribution_settings")) === 0) {
    await db.prepare("INSERT INTO attribution_settings (tenant_id, model) VALUES (?, 'last_touch')").run(tid);
  }

  if ((await countOf("dark_social_events")) === 0) {
    const ins = db.prepare(`
      INSERT INTO dark_social_events (id, tenant_id, campaign_id, referrer, share_count, converted, revenue, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
    `);
    const events: Array<[string, string, string, number, number, number, string]> = [
      ["dse1", "c1", "reddit", 42, 1, 49.99, "-1 days"],
      ["dse2", "c1", "whatsapp", 88, 1, 99.98, "-2 days"],
      ["dse3", "c4", "threads", 31, 0, 0, "-2 days"],
      ["dse4", "c2", "discord", 17, 1, 89.99, "-3 days"],
      ["dse5", "c1", "reddit", 64, 1, 149.97, "-4 days"],
      ["dse6", "c4", "instagram", 120, 1, 39.99, "-5 days"],
      ["dse7", "c2", "whatsapp", 55, 0, 0, "-6 days"],
      ["dse8", "c1", "facebook", 73, 1, 59.98, "-7 days"],
      ["dse9", "c4", "tiktok", 96, 0, 0, "-8 days"],
      ["dse10", "c1", "reddit", 28, 0, 0, "-9 days"],
    ];
    for (const e of events) await ins.run(e[0], tid, e[1], e[2], e[3], e[4], e[5], e[6]);
  }

  logger.info("[DB] Seeded feature demo data (margins, creators, attribution, dark social)");
}

// Ensures the supply-side placements referenced by the property ad tags
// (property=play|music, slot=preroll) exist. Placements are network
// infrastructure, not demo content, so this runs on every backend regardless of
// the demo-seed policy. Idempotent per row.
export async function ensureAdNetworkPlacements(db: DbLike) {
  const tid = "t1";
  const publishers = [
    { id: "pub_play", property: "play", domain: "play.keekii.net" },
    { id: "pub_music", property: "music", domain: "music.keekii.net" },
  ];
  for (const p of publishers) {
    const row = (await db
      .prepare("SELECT COUNT(*) as c FROM ad_publishers WHERE id = ?")
      .get(p.id)) as { c: number };
    if (Number(row.c) === 0) {
      await db
        .prepare("INSERT INTO ad_publishers (id, tenant_id, property, domain) VALUES (?, ?, ?, ?)")
        .run(p.id, tid, p.property, p.domain);
    }
  }

  const slots = [
    { id: "slot_play_preroll", publisherId: "pub_play", slug: "preroll", format: "video", width: 1920, height: 1080, floor: 3.5 },
    { id: "slot_music_preroll", publisherId: "pub_music", slug: "preroll", format: "audio", width: 0, height: 0, floor: 2.0 },
  ];
  for (const s of slots) {
    const row = (await db
      .prepare("SELECT COUNT(*) as c FROM ad_slots WHERE id = ?")
      .get(s.id)) as { c: number };
    if (Number(row.c) === 0) {
      await db
        .prepare(
          "INSERT INTO ad_slots (id, tenant_id, publisher_id, slug, format, default_width, default_height, floor_cpm) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .run(s.id, tid, s.publisherId, s.slug, s.format, s.width, s.height, s.floor);
    }
  }
}

// Baseline serveable creative inventory. Like the placements above this runs
// on every backend regardless of the demo policy: a network with no creatives
// can only ever answer no-fill, so an empty inventory is a broken deployment,
// not an empty demo. Media is served from the app's own /public so it works
// with no external CDN; real campaigns replace these rows via the admin.
// Idempotent per row.
export async function ensureAdNetworkCreatives(db: DbLike) {
  const tid = "t1";
  const insertCreative = db.prepare(`
    INSERT INTO ad_creatives
    (id, tenant_id, campaign_id, name, format, media_url, image_url, voiceover_url, click_url, duration_seconds, skip_after_seconds, width, height, weight)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const creatives = [
    { id: "adc_video_1", name: "Play Preroll — Demo", format: "video", media: "https://keekii.net/demo/test.mp4", duration: 15, skip: 5, w: 1920, h: 1080, weight: 10, campaign: "c1" },
    { id: "adc_video_2", name: "Play Preroll — House", format: "video", media: "https://keekii.net/demo/kiki-demo.mp4", duration: 30, skip: 5, w: 1280, h: 720, weight: 5, campaign: "c2" },
    { id: "adc_audio_1", name: "Music Preroll — Audio", format: "audio", media: "https://keekii.net/demo/ad-audio.mp3", duration: 15, skip: null, w: 0, h: 0, weight: 10, campaign: "c3" },
  ];
  for (const c of creatives) {
    const row = (await db
      .prepare("SELECT COUNT(*) as c FROM ad_creatives WHERE id = ?")
      .get(c.id)) as { c: number };
    if (Number(row.c) > 0) continue;
    // click_url is a redirect target — validate before it ever reaches the DB,
    // so a future admin write path that reuses this cannot store a
    // javascript:/data: URL. Invalid values fall back to the safe default.
    const clickUrl = sanitizeClickUrl("https://keekii.net") ?? "https://keekii.net";
    await insertCreative.run(
      c.id, tid, c.campaign, c.name, c.format, c.media, null, null,
      clickUrl, c.duration, c.skip, c.w, c.h, c.weight
    );
  }}

export async function seedBillingIfEmpty(db: DbLike) {
  const subCount = (await db.prepare("SELECT COUNT(*) as c FROM subscriptions").get()) as { c: number };
  if (subCount.c > 0) return;

  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setMonth(periodEnd.getMonth() + 1);

  await db.prepare(`
    INSERT INTO subscriptions
    (id, tenant_id, stripe_customer_id, stripe_subscription_id, plan, status,
     current_period_start, current_period_end, cancel_at_period_end, created_at)
    VALUES (?, ?, ?, ?, 'growth', 'active', ?, ?, 0, CURRENT_TIMESTAMP)
  `).run("sub_seed_1", "t1", "cus_seed_acme", "sub_stripe_seed_acme", now.toISOString(), periodEnd.toISOString());

  const insUsage = db.prepare(`
    INSERT INTO usage_records (id, tenant_id, type, quantity, unit_cost, total_cost, timestamp, metadata)
    VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
  `);
  await insUsage.run("usage_seed_1", "t1", "ai_tokens", 2_400_000, 0.00003, 0, JSON.stringify({ source: "seed" }));
  await insUsage.run("usage_seed_2", "t1", "signals_sent", 380_000, 0.0006, 0, JSON.stringify({ source: "seed" }));
  await insUsage.run("usage_seed_3", "t1", "ad_spend", 42000, 0, 0, JSON.stringify({ source: "seed", campaignId: "c1" }));

  const lastStart = new Date(now.getTime() - 60 * 86400000);
  const lastEnd = new Date(now.getTime() - 30 * 86400000);
  await db.prepare(`
    INSERT INTO invoices
    (id, tenant_id, stripe_invoice_id, amount, currency, status, period_start, period_end, line_items, created_at)
    VALUES (?, ?, ?, ?, 'usd', 'paid', ?, ?, ?, CURRENT_TIMESTAMP)
  `).run(
    "inv_seed_1", "t1", "in_seed_1", 2000,
    lastStart.toISOString(), lastEnd.toISOString(),
    JSON.stringify([
      { description: "Growth Plan - Monthly Subscription", amount: 2000, quantity: 1, unitPrice: 2000 },
    ])
  );

  logger.info("[DB] Seeded billing data (subscription, usage, invoice)");
}
