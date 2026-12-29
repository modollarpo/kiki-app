export const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'advertiser',
    tenant_id TEXT NOT NULL,
    tenant_name TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'starter',
    status TEXT NOT NULL DEFAULT 'active',
    mfa_enabled INTEGER DEFAULT 0,
    mfa_secret TEXT,
    mfa_backup_codes TEXT,
    avatar_initials TEXT NOT NULL DEFAULT 'U',
    trial_ends_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_login_at TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS campaigns (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    platform TEXT NOT NULL DEFAULT 'meta',
    status TEXT NOT NULL DEFAULT 'draft',
    roas REAL NOT NULL DEFAULT 0,
    spend REAL NOT NULL DEFAULT 0,
    budget REAL NOT NULL DEFAULT 1000,
    impressions INTEGER NOT NULL DEFAULT 0,
    clicks INTEGER NOT NULL DEFAULT 0,
    conversions INTEGER NOT NULL DEFAULT 0,
    cpa REAL NOT NULL DEFAULT 0,
    ltv_predicted REAL NOT NULL DEFAULT 0,
    bid REAL NOT NULL DEFAULT 0,
    target_cpa REAL NOT NULL DEFAULT 0,
    target_roas REAL NOT NULL DEFAULT 4.0,
    revenue REAL NOT NULL DEFAULT 0,
    platform_campaign_id TEXT,
    platform_ad_set_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'paused',
    task TEXT NOT NULL DEFAULT '',
    metric TEXT NOT NULL DEFAULT '—',
    color TEXT NOT NULL DEFAULT '#005CFF',
    last_action TEXT NOT NULL DEFAULT '',
    action_count INTEGER NOT NULL DEFAULT 0,
    config TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS scenario_plans (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    budget_change REAL NOT NULL DEFAULT 0,
    risk TEXT NOT NULL DEFAULT 'medium',
    status TEXT NOT NULL DEFAULT 'saved',
    created_by TEXT,
    applied_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS commerce_orders (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    platform TEXT NOT NULL DEFAULT 'unknown',
    order_id TEXT NOT NULL,
    total REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL DEFAULT 'unknown',
    processed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tenant_id, platform, order_id)
  );

  CREATE TABLE IF NOT EXISTS report_exports (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    report_type TEXT NOT NULL,
    format TEXT NOT NULL DEFAULT 'csv',
    status TEXT NOT NULL DEFAULT 'completed',
    row_count INTEGER NOT NULL DEFAULT 0,
    content TEXT,
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS api_keys (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    key_prefix TEXT NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'active',
    last_used_at TEXT,
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS webhook_endpoints (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    url TEXT NOT NULL,
    events TEXT NOT NULL DEFAULT '["*"]',
    secret TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    last_delivery_at TEXT,
    failure_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS kyc_entities (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    entity_type TEXT NOT NULL DEFAULT 'Corporation',
    jurisdiction TEXT NOT NULL DEFAULT '',
    verification_status TEXT NOT NULL DEFAULT 'pending',
    documents_uploaded INTEGER NOT NULL DEFAULT 0,
    documents_required INTEGER NOT NULL DEFAULT 5,
    checks_passed INTEGER NOT NULL DEFAULT 0,
    checks_failed INTEGER NOT NULL DEFAULT 0,
    next_review TEXT,
    compliance_score INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS kyc_documents (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'uploaded',
    file_name TEXT,
    mime_type TEXT,
    file_size INTEGER NOT NULL DEFAULT 0,
    content_base64 TEXT,
    uploaded_by TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS kyc_checks (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    entity_id TEXT,
    check_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    check_date TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS signals (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    campaign_id TEXT,
    platform TEXT NOT NULL,
    event_type TEXT NOT NULL,
    event_id TEXT,
    user_id TEXT,
    session_id TEXT,
    dedup_id TEXT,
    value REAL NOT NULL DEFAULT 0,
    ltv_predicted REAL NOT NULL DEFAULT 0,
    ltv_confidence REAL NOT NULL DEFAULT 0,
    segment TEXT NOT NULL DEFAULT 'low',
    bid_multiplier REAL NOT NULL DEFAULT 1.0,
    enriched INTEGER NOT NULL DEFAULT 0,
    delivered INTEGER NOT NULL DEFAULT 0,
    raw_data TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS ltv_predictions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    signal_id TEXT NOT NULL,
    user_id TEXT,
    predicted_ltv REAL NOT NULL,
    confidence REAL NOT NULL,
    segment TEXT DEFAULT 'low',
    horizon_days INTEGER NOT NULL DEFAULT 90,
    model_version TEXT NOT NULL DEFAULT 'v1',
    factors TEXT NOT NULL DEFAULT '[]',
    features TEXT NOT NULL DEFAULT '{}',
    actual_ltv REAL,
    feedback_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS wallets (
    id TEXT PRIMARY KEY,
    tenant_id TEXT UNIQUE NOT NULL,
    balance REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'USD'
  );

  CREATE TABLE IF NOT EXISTS wallet_cards (
    id TEXT PRIMARY KEY,
    wallet_id TEXT NOT NULL,
    last4 TEXT NOT NULL,
    brand TEXT NOT NULL DEFAULT 'Visa',
    "limit" REAL NOT NULL DEFAULT 10000,
    spent REAL NOT NULL DEFAULT 0,
    campaign TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    issuer TEXT NOT NULL DEFAULT 'local',
    issuer_card_id TEXT
  );

  CREATE TABLE IF NOT EXISTS wallet_transactions (
    id TEXT PRIMARY KEY,
    wallet_id TEXT NOT NULL,
    type TEXT NOT NULL,
    amount REAL NOT NULL,
    description TEXT NOT NULL,
    campaign TEXT,
    status TEXT NOT NULL DEFAULT 'settled',
    idempotency_key TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS wallet_topups (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    amount REAL NOT NULL,
    method TEXT NOT NULL,
    description TEXT NOT NULL,
    payment_intent_id TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    settled_at TEXT
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'info',
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    link TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS agent_actions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    agent_id TEXT,
    agent_type TEXT,
    action_type TEXT NOT NULL,
    input TEXT NOT NULL DEFAULT '{}',
    output TEXT NOT NULL DEFAULT '{}',
    details TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'success',
    duration_ms INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS bid_approvals (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    campaign_id TEXT NOT NULL,
    campaign_name TEXT NOT NULL,
    platform TEXT NOT NULL,
    current_bid REAL NOT NULL DEFAULT 0,
    new_bid REAL NOT NULL DEFAULT 0,
    change_percent REAL NOT NULL DEFAULT 0,
    reason TEXT NOT NULL DEFAULT '',
    confidence REAL NOT NULL DEFAULT 0,
    ltv_ratio REAL NOT NULL DEFAULT 0,
    stop_loss_triggered INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    resolved_at INTEGER,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS creative_generations (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    campaign_id TEXT NOT NULL,
    platform TEXT NOT NULL DEFAULT 'all',
    type TEXT NOT NULL DEFAULT 'bundle',
    copies_json TEXT NOT NULL DEFAULT '[]',
    image_url TEXT,
    image_prompt TEXT,
    platform_formats_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'draft',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS competitor_configs (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    domain TEXT NOT NULL,
    product_category TEXT NOT NULL DEFAULT 'general',
    monitored_urls_json TEXT NOT NULL DEFAULT '[]',
    price_drop_threshold REAL NOT NULL DEFAULT 15,
    last_checked_at INTEGER,
    status TEXT NOT NULL DEFAULT 'active',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS competitor_snapshots (
    id TEXT PRIMARY KEY,
    competitor_id TEXT NOT NULL,
    domain TEXT NOT NULL,
    product_category TEXT NOT NULL,
    avg_price REAL NOT NULL DEFAULT 0,
    sample_urls_json TEXT NOT NULL DEFAULT '[]',
    captured_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS fraud_events (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    signal_id TEXT,
    event_type TEXT NOT NULL,
    severity TEXT NOT NULL,
    description TEXT NOT NULL,
    blocked INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    acknowledged_by TEXT,
    resolved_by TEXT,
    resolved_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS system_metrics (
    id BIGSERIAL PRIMARY KEY,
    tenant_id TEXT,
    metric_name TEXT NOT NULL,
    metric_value REAL NOT NULL,
    tags TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS contacts (
    id TEXT PRIMARY KEY,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    email TEXT NOT NULL,
    company TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    tenant_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS tenant_integrations (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    access_token TEXT NOT NULL,
    refresh_token TEXT,
    token_expiry TEXT,
    config TEXT NOT NULL DEFAULT '{}',
    connected_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_sync_at TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS oauth_states (
    state TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    code_verifier TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    stripe_customer_id TEXT NOT NULL,
    stripe_subscription_id TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'starter',
    status TEXT NOT NULL DEFAULT 'active',
    current_period_start TEXT NOT NULL,
    current_period_end TEXT NOT NULL,
    cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
    stripe_subscription_item_id TEXT,
    stripe_price_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS usage_records (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    type TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    unit_cost REAL NOT NULL DEFAULT 0,
    total_cost REAL NOT NULL DEFAULT 0,
    timestamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    metadata TEXT NOT NULL DEFAULT '{}'
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    stripe_invoice_id TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'usd',
    status TEXT NOT NULL DEFAULT 'open',
    period_start TEXT NOT NULL,
    period_end TEXT NOT NULL,
    line_items TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS oaas_tasks (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    campaign_id TEXT,
    campaign_name TEXT,
    title TEXT NOT NULL,
    agent TEXT NOT NULL DEFAULT 'Bid Optimizer',
    type TEXT NOT NULL DEFAULT 'budget',
    status TEXT NOT NULL DEFAULT 'pending',
    expected_impact TEXT,
    confidence INTEGER,
    details TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS ltv_models (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    version TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'staging',
    weights TEXT NOT NULL DEFAULT '{}',
    factors TEXT NOT NULL DEFAULT '[]',
    feature_importance TEXT NOT NULL DEFAULT '{}',
    sample_count INTEGER NOT NULL DEFAULT 0,
    rmse REAL NOT NULL DEFAULT 0,
    mape REAL NOT NULL DEFAULT 0,
    r2 REAL NOT NULL DEFAULT 0,
    segment_accuracy TEXT NOT NULL DEFAULT '{}',
    confidence_calibration REAL NOT NULL DEFAULT 0,
    drift_score REAL NOT NULL DEFAULT 0,
    trained_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    promoted_at TEXT,
    metadata TEXT NOT NULL DEFAULT '{}'
  );

  CREATE TABLE IF NOT EXISTS prediction_feedback (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    prediction_id TEXT NOT NULL,
    predicted_ltv REAL NOT NULL,
    actual_ltv REAL NOT NULL,
    error_pct REAL NOT NULL,
    segment_predicted TEXT NOT NULL,
    segment_actual TEXT NOT NULL,
    factors_at_prediction TEXT NOT NULL DEFAULT '[]',
    feedback_source TEXT NOT NULL DEFAULT 'wallet',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS metacognition_log (
    id BIGSERIAL PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    model_id TEXT,
    event_type TEXT NOT NULL,
    insight TEXT NOT NULL,
    confidence_before REAL,
    confidence_after REAL,
    action_taken TEXT,
    factors_affected TEXT NOT NULL DEFAULT '[]',
    metadata TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS feature_store (
    id BIGSERIAL PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    feature_name TEXT NOT NULL,
    feature_value REAL NOT NULL,
    sample_count INTEGER NOT NULL DEFAULT 0,
    mean REAL,
    stddev REAL,
    min_val REAL,
    max_val REAL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  -- Impression log for Frequency Governor
  CREATE TABLE IF NOT EXISTS impression_log (
    id BIGSERIAL PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    campaign_id TEXT,
    ad_id TEXT,
    placement TEXT,
    impression_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_impression_user ON impression_log(tenant_id, user_id, platform);
  CREATE INDEX IF NOT EXISTS idx_impression_time ON impression_log(tenant_id, impression_time);

  -- Campaign metrics snapshot for live polling
  CREATE TABLE IF NOT EXISTS campaign_metrics_snapshot (
    id BIGSERIAL PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    campaign_id TEXT NOT NULL,
    impressions INTEGER NOT NULL DEFAULT 0,
    clicks INTEGER NOT NULL DEFAULT 0,
    conversions REAL NOT NULL DEFAULT 0,
    conversion_value REAL NOT NULL DEFAULT 0,
    spend REAL NOT NULL DEFAULT 0,
    revenue REAL NOT NULL DEFAULT 0,
    roas REAL NOT NULL DEFAULT 0,
    cpc REAL NOT NULL DEFAULT 0,
    cpm REAL NOT NULL DEFAULT 0,
    ctr REAL NOT NULL DEFAULT 0,
    conversion_rate REAL NOT NULL DEFAULT 0,
    frequency REAL NOT NULL DEFAULT 0,
    reach INTEGER NOT NULL DEFAULT 0,
    period_start TEXT NOT NULL,
    period_end TEXT NOT NULL,
    collected_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_metrics_campaign ON campaign_metrics_snapshot(tenant_id, platform, campaign_id);
  CREATE INDEX IF NOT EXISTS idx_metrics_time ON campaign_metrics_snapshot(tenant_id, collected_at);

  -- Customer profiles from CRM sync
  CREATE TABLE IF NOT EXISTS customer_profiles (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    external_id TEXT,
    email TEXT,
    phone TEXT,
    first_name TEXT,
    last_name TEXT,
    total_orders INTEGER NOT NULL DEFAULT 0,
    total_spent REAL NOT NULL DEFAULT 0,
    predicted_ltv REAL NOT NULL DEFAULT 0,
    ltv_confidence REAL NOT NULL DEFAULT 0,
    ltv_segment TEXT DEFAULT 'low',
    repeat_purchase_probability REAL NOT NULL DEFAULT 0,
    first_order_at TEXT,
    last_order_at TEXT,
    average_order_value REAL NOT NULL DEFAULT 0,
    days_since_last_order INTEGER,
    churn_risk REAL NOT NULL DEFAULT 0,
    acquisition_source TEXT,
    acquisition_campaign TEXT,
    tags TEXT NOT NULL DEFAULT '[]',
    metadata TEXT NOT NULL DEFAULT '{}',
    synced_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_customer_tenant ON customer_profiles(tenant_id);
  CREATE INDEX IF NOT EXISTS idx_customer_email ON customer_profiles(tenant_id, email);
  CREATE INDEX IF NOT EXISTS idx_customer_segment ON customer_profiles(tenant_id, ltv_segment);

  -- Link signals / predictions to a resolved customer profile (identity resolution)
  -- Added for the Commerce-Revenue Closed-Loop LTV feature.
  -- SQLite/Postgres are tolerant of ADD COLUMN IF NOT EXISTS via separate statements.
  -- NOTE: applied via runMigrations() guard below to remain idempotent.

  -- Realized LTV from commerce orders (ground truth for the LTV loop)
  CREATE TABLE IF NOT EXISTS commerce_connections (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    shop_domain TEXT,
    api_key_encrypted TEXT,
    webhook_secret TEXT,
    last_order_at TEXT,
    total_orders INTEGER NOT NULL DEFAULT 0,
    total_revenue REAL NOT NULL DEFAULT 0,
    config TEXT NOT NULL DEFAULT '{}',
    connected_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_sync_at TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_commerce_tenant ON commerce_connections(tenant_id);
  CREATE INDEX IF NOT EXISTS idx_commerce_platform ON commerce_connections(tenant_id, platform);

  -- Audience segments for portability
  CREATE TABLE IF NOT EXISTS audience_segments (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    segment_type TEXT NOT NULL DEFAULT 'ltv',
    criteria TEXT NOT NULL DEFAULT '{}',
    member_count INTEGER NOT NULL DEFAULT 0,
    last_synced_at TEXT,
    platform_mappings TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_segment_tenant ON audience_segments(tenant_id);

  -- Catalog products for ASC override
  CREATE TABLE IF NOT EXISTS catalog_products (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL DEFAULT 0,
    category TEXT,
    image_url TEXT,
    ltv_contribution REAL NOT NULL DEFAULT 0,
    cac REAL NOT NULL DEFAULT 0,
    repeat_rate REAL NOT NULL DEFAULT 0,
    margin REAL NOT NULL DEFAULT 0,
    suppressed INTEGER NOT NULL DEFAULT 0,
    suppression_reason TEXT,
    metadata TEXT NOT NULL DEFAULT '{}',
    synced_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_catalog_tenant ON catalog_products(tenant_id);
  CREATE INDEX IF NOT EXISTS idx_catalog_suppressed ON catalog_products(tenant_id, suppressed);

  -- Incrementality experiments
  CREATE TABLE IF NOT EXISTS incrementality_experiments (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    campaign_id TEXT NOT NULL,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    holdout_percentage REAL NOT NULL DEFAULT 0.10,
    treatment_conversions INTEGER NOT NULL DEFAULT 0,
    treatment_impressions INTEGER NOT NULL DEFAULT 0,
    treatment_spend REAL NOT NULL DEFAULT 0,
    treatment_revenue REAL NOT NULL DEFAULT 0,
    control_conversions INTEGER NOT NULL DEFAULT 0,
    control_impressions INTEGER NOT NULL DEFAULT 0,
    control_spend REAL NOT NULL DEFAULT 0,
    control_revenue REAL NOT NULL DEFAULT 0,
    incremental_roas REAL NOT NULL DEFAULT 0,
    incremental_conversions REAL NOT NULL DEFAULT 0,
    confidence_level REAL NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_experiment_tenant ON incrementality_experiments(tenant_id);
  CREATE INDEX IF NOT EXISTS idx_experiment_campaign ON incrementality_experiments(tenant_id, campaign_id);

  -- Token refresh tracking
  CREATE TABLE IF NOT EXISTS token_refresh_log (
    id BIGSERIAL PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    integration_id TEXT NOT NULL,
    status TEXT NOT NULL,
    old_expiry TEXT,
    new_expiry TEXT,
    error_message TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_token_refresh ON token_refresh_log(tenant_id, platform);

  CREATE TABLE IF NOT EXISTS creatives (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    campaign_id TEXT,
    type TEXT NOT NULL DEFAULT 'headline',
    content TEXT NOT NULL,
    platform TEXT NOT NULL DEFAULT 'multi',
    status TEXT NOT NULL DEFAULT 'draft',
    ai_score REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_creatives_tenant ON creatives(tenant_id);
  CREATE INDEX IF NOT EXISTS idx_creatives_campaign ON creatives(tenant_id, campaign_id);

  CREATE TABLE IF NOT EXISTS reset_tokens (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    token TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS onboarding_progress (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    step_id TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 1,
    completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tenant_id, step_id)
  );

  -- Profit margins (COGS-aware bidding). One row per SKU per tenant.
  CREATE TABLE IF NOT EXISTS profit_margins (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    sku TEXT NOT NULL,
    product_name TEXT NOT NULL,
    cogs REAL NOT NULL DEFAULT 0,
    price REAL NOT NULL DEFAULT 0,
    margin_pct REAL NOT NULL DEFAULT 0,
    stock INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tenant_id, sku)
  );
  CREATE INDEX IF NOT EXISTS idx_profit_margins_tenant ON profit_margins(tenant_id);

  -- Influencer creators tracked for promo-code / referral attribution.
  CREATE TABLE IF NOT EXISTS creators (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    handle TEXT NOT NULL,
    platform TEXT NOT NULL DEFAULT 'meta',
    promo_code TEXT NOT NULL,
    cost REAL NOT NULL DEFAULT 0,
    total_conversions INTEGER NOT NULL DEFAULT 0,
    total_revenue REAL NOT NULL DEFAULT 0,
    total_ltv REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_creators_tenant ON creators(tenant_id);

  -- Per-creative / per-variant revenue attribution rows.
  CREATE TABLE IF NOT EXISTS creative_attributions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    creative_id TEXT NOT NULL,
    platform TEXT NOT NULL DEFAULT 'unknown',
    campaign_id TEXT,
    model TEXT NOT NULL DEFAULT 'last_touch',
    attributions INTEGER NOT NULL DEFAULT 0,
    total_revenue REAL NOT NULL DEFAULT 0,
    total_ltv REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_creative_attr_tenant ON creative_attributions(tenant_id);

  -- Selected attribution model per tenant.
  CREATE TABLE IF NOT EXISTS attribution_settings (
    tenant_id TEXT PRIMARY KEY,
    model TEXT NOT NULL DEFAULT 'last_touch',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  -- Dark-social events (untagged shares / referrals).
  CREATE TABLE IF NOT EXISTS dark_social_events (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    campaign_id TEXT,
    referrer TEXT,
    share_count INTEGER NOT NULL DEFAULT 0,
    converted INTEGER NOT NULL DEFAULT 0,
    revenue REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_dark_social_tenant ON dark_social_events(tenant_id);

  -- Audit trail of every bid change the engine computed and whether it was
  -- actually applied on the ad platform (ad-set level), held for approval,
  -- rejected, or skipped because no platform mapping/connector existed.
  CREATE TABLE IF NOT EXISTS bid_history (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    campaign_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    platform_campaign_id TEXT,
    platform_ad_set_id TEXT,
    action_type TEXT NOT NULL DEFAULT 'bid_adjustment',
    current_bid REAL NOT NULL DEFAULT 0,
    new_bid REAL NOT NULL DEFAULT 0,
    change_percent REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'computed',
    applied INTEGER NOT NULL DEFAULT 0,
    reason TEXT,
    error TEXT,
    details TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_bid_history_tenant ON bid_history(tenant_id);
  CREATE INDEX IF NOT EXISTS idx_bid_history_campaign ON bid_history(tenant_id, campaign_id);

  -- ── Ad Network (supply-side serving) ──────────────────────
  -- Publishers are the streaming properties the network serves into
  -- (play.keekii.net / music.keekii.net). Slots are the per-property
  -- placements an ad request targets.
  CREATE TABLE IF NOT EXISTS ad_publishers (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    property TEXT NOT NULL,
    domain TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_ad_publishers_tenant ON ad_publishers(tenant_id, property);

  CREATE TABLE IF NOT EXISTS ad_slots (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    publisher_id TEXT NOT NULL,
    slug TEXT NOT NULL,
    format TEXT NOT NULL DEFAULT 'video',
    default_width INTEGER NOT NULL DEFAULT 0,
    default_height INTEGER NOT NULL DEFAULT 0,
    floor_cpm REAL NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_ad_slots_publisher ON ad_slots(tenant_id, publisher_id, slug);

  -- Serveable creatives. campaign_id links back to a demand campaign so
  -- delivery can be billed and attributed. Media is a CDN URL (video/audio)
  -- so the same row serves both VAST and JSON consumers.
  CREATE TABLE IF NOT EXISTS ad_creatives (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    campaign_id TEXT,
    name TEXT NOT NULL DEFAULT '',
    format TEXT NOT NULL DEFAULT 'video',
    media_url TEXT,
    image_url TEXT,
    voiceover_url TEXT,
    click_url TEXT,
    duration_seconds INTEGER NOT NULL DEFAULT 15,
    skip_after_seconds INTEGER,
    width INTEGER NOT NULL DEFAULT 0,
    height INTEGER NOT NULL DEFAULT 0,
    weight INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active',
    starts_at TEXT,
    ends_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_ad_creatives_tenant ON ad_creatives(tenant_id, format, status);

  -- One row per filled ad response. id doubles as the signed impression id.
  CREATE TABLE IF NOT EXISTS ad_impressions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    publisher_id TEXT,
    slot_id TEXT,
    creative_id TEXT,
    campaign_id TEXT,
    format TEXT NOT NULL DEFAULT 'video',
    price_cpm REAL NOT NULL DEFAULT 0,
    user_hash TEXT,
    request_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_ad_impressions_tenant ON ad_impressions(tenant_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_ad_impressions_user ON ad_impressions(user_hash, created_at);

  -- Append-only serving event log (VAST tracking + JSON beacons).
  CREATE TABLE IF NOT EXISTS ad_events (
    id BIGSERIAL PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    impression_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    value REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_ad_events_impression ON ad_events(impression_id);
  CREATE INDEX IF NOT EXISTS idx_ad_events_type ON ad_events(tenant_id, event_type, created_at);

  -- Mobile API tables (kept separate from the web \`notifications\` inbox,
  -- which has a different shape).
  CREATE TABLE IF NOT EXISTS mobile_notifications (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    user_id TEXT,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    data TEXT,
    priority TEXT NOT NULL DEFAULT 'normal',
    status TEXT NOT NULL DEFAULT 'unread',
    action_required INTEGER NOT NULL DEFAULT 0,
    action_url TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_mobile_notifications_tenant_status ON mobile_notifications(tenant_id, status);
  CREATE INDEX IF NOT EXISTS idx_mobile_notifications_tenant_created ON mobile_notifications(tenant_id, created_at);

  CREATE TABLE IF NOT EXISTS push_tokens (
    tenant_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    token TEXT NOT NULL,
    platform TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (tenant_id, user_id, platform)
  );
  CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON push_tokens(user_id, platform);

  CREATE TABLE IF NOT EXISTS user_devices (
    user_id TEXT NOT NULL,
    tenant_id TEXT NOT NULL,
    device_id TEXT PRIMARY KEY,
    platform TEXT NOT NULL,
    app_version TEXT,
    push_token TEXT,
    last_active TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_user_devices_user ON user_devices(user_id, last_active);

  CREATE TABLE IF NOT EXISTS notification_settings (
    tenant_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    types TEXT NOT NULL DEFAULT '{}',
    quiet_hours_enabled INTEGER NOT NULL DEFAULT 0,
    quiet_hours_start TEXT NOT NULL DEFAULT '22:00',
    quiet_hours_end TEXT NOT NULL DEFAULT '08:00',
    sound_enabled INTEGER NOT NULL DEFAULT 1,
    vibration_enabled INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (tenant_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS user_settings (
    user_id TEXT NOT NULL,
    tenant_id TEXT NOT NULL,
    theme TEXT NOT NULL DEFAULT 'system',
    language TEXT NOT NULL DEFAULT 'en',
    currency TEXT NOT NULL DEFAULT 'USD',
    auto_refresh INTEGER NOT NULL DEFAULT 1,
    refresh_interval INTEGER NOT NULL DEFAULT 5,
    data_saver INTEGER NOT NULL DEFAULT 0,
    analytics INTEGER NOT NULL DEFAULT 1,
    crash_reporting INTEGER NOT NULL DEFAULT 1,
    biometric_enabled INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, tenant_id)
  );
`;

// SQLite-compatible variant of SCHEMA for the local `node:sqlite` fallback.
// node:sqlite does not understand PostgreSQL's BIGSERIAL type, so the
// autoincrement primary keys are rewritten to SQLite's INTEGER PRIMARY KEY
// AUTOINCREMENT (otherwise CREATE TABLE fails and downstream indexes throw
// "no such table"). All other DDL is already cross-compatible.
export const SQLITE_SCHEMA = SCHEMA.replace(
  /BIGSERIAL PRIMARY KEY/g,
  "INTEGER PRIMARY KEY AUTOINCREMENT"
);

// SQLite's INTEGER is 64-bit, so the millisecond-epoch timestamps (Date.now())
// fit. PostgreSQL's INTEGER is 32-bit and overflows (~1.7e12 > 2^31), so the
// DDL must use BIGINT there. Only applied on the PostgreSQL path.
export const PG_SCHEMA = SCHEMA.replace(/\bINTEGER\b/g, "BIGINT");

// SQLite's datetime() helper, emulated in PostgreSQL. Handles 'now', modifiers
// like '-7 days' / '+10 minutes', and 'start of day' / 'start of month'.
export const DATETIME_FN = `
CREATE OR REPLACE FUNCTION datetime(timestr text, mod text DEFAULT NULL)
RETURNS timestamptz AS $$
DECLARE
  ts timestamptz := CASE WHEN timestr IS NULL OR lower(timestr) = 'now' THEN NOW() ELSE timestr::timestamptz END;
  sign int := 1;
  num int;
  unit text;
BEGIN
  IF mod IS NOT NULL THEN
    IF lower(mod) = 'start of day' THEN ts := date_trunc('day', ts);
    ELSIF lower(mod) = 'start of month' THEN ts := date_trunc('month', ts);
    ELSIF lower(mod) = 'start of year' THEN ts := date_trunc('year', ts);
    ELSIF mod ~ '^[+-]?[0-9]+[ ]*(day|days|hour|hours|minute|minutes|second|seconds|week|weeks|month|months|year|years)' THEN
      IF left(mod,1) = '-' THEN sign := -1; ELSIF left(mod,1) = '+' THEN sign := 1; ELSE sign := 1; END IF;
      num := abs(regexp_replace(mod, '[^0-9]', '', 'g')::int);
      unit := (regexp_match(lower(mod), '(day|days|hour|hours|minute|minutes|second|seconds|week|weeks|month|months|year|years)'))[1];
      ts := ts + (sign * num || ' ' || unit)::interval;
    END IF;
  END IF;
  RETURN ts;
END;
$$ LANGUAGE plpgsql STABLE;
`;

// Allow TEXT timestamp columns to be compared against timestamptz
// (e.g. `created_at < datetime('now', '-7 days')`), mirroring SQLite semantics.
export const PG_CASTS = `
DROP CAST IF EXISTS (text AS timestamptz);
CREATE CAST (text AS timestamptz) WITH INOUT AS IMPLICIT;
`;

// SQLite's strftime(), emulated in PostgreSQL via to_char(). Supports the
// specifiers used in this codebase: %Y %m %d %H %M %S %W (week) %j %w.
export const STRFTIME_FN = `
CREATE OR REPLACE FUNCTION strftime(fmt text, ts text)
RETURNS text AS $$
DECLARE
  pf text;
  t timestamptz;
BEGIN
  IF ts IS NULL OR trim(ts) = '' THEN t := NOW(); ELSE t := ts::timestamptz; END IF;
  pf := fmt;
  pf := replace(pf, '%Y', 'YYYY');
  pf := replace(pf, '%m', 'MM');
  pf := replace(pf, '%d', 'DD');
  pf := replace(pf, '%H', 'HH24');
  pf := replace(pf, '%M', 'MI');
  pf := replace(pf, '%S', 'SS');
  pf := replace(pf, '%j', 'DDD');
  pf := replace(pf, '%W', 'IW');
  pf := replace(pf, '%w', 'D');
  RETURN to_char(t, pf);
END;
$$ LANGUAGE plpgsql STABLE;
`;

// SQLite's json_extract(text, '$.path'), emulated in PostgreSQL using jsonb.
// Handles the simple dotted paths used in this codebase ('$.campaignId').
export const JSON_EXTRACT_FN = `
CREATE OR REPLACE FUNCTION json_extract(data text, path text)
RETURNS text AS $$
DECLARE
  p text;
BEGIN
  IF data IS NULL OR data = '' THEN RETURN NULL; END IF;
  p := regexp_replace(path, '^\\$\\.?', '');
  IF p = '' THEN RETURN NULL; END IF;
  RETURN jsonb_extract_path_text(data::jsonb, VARIADIC string_to_array(p, '.'));
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;
`;
