/**
 * KIKI Agent — Enterprise 16:9 Pitch Deck HTML & PDF Generator
 * Renders c:\kiki-app\docs\output\05-pitch-deck.html and 05-pitch-deck.pdf
 * in true 16:9 widescreen presentation format using Microsoft Edge headless.
 *
 * Usage:
 *   cd docs
 *   node generate-pitch-deck.js
 */

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const DOCS_DIR = __dirname;
const OUTPUT_DIR = path.join(DOCS_DIR, "output");
const HTML_PATH = path.join(OUTPUT_DIR, "05-pitch-deck.html");
const PDF_PATH = path.join(OUTPUT_DIR, "05-pitch-deck.pdf");

function findEdge() {
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  try {
    return execSync("where msedge", { stdio: "pipe" }).toString().trim().split("\n")[0].trim();
  } catch {
    return null;
  }
}

const SLIDES = [
  {
    type: "cover",
    eyebrow: "PRE-SEED & VENTURE STUDIO EDITION · Q4 2026",
    title: "KIKI Agent™",
    subtitle: "Autonomous LTV Campaign Execution Platform",
    tagline: "Your £149 order becomes a £639 signal.",
    meta: [
      { label: "Legal Entity", value: "STOREGRILL INC LTD (England & Wales)" },
      { label: "Live Platform", value: "https://keekii.net" },
      { label: "Founder", value: "Ariyo Dolapo — Product & Engineering" },
      { label: "Raise", value: "£350K Pre-Seed (SEIS-Eligible)" },
    ],
  },
  {
    kicker: "02 · THE PROBLEM",
    title: "Ad Platforms Are Optimising Blind",
    lead: "Every advertiser sends raw checkout values to ad platforms. Algorithms optimise toward a £149 order, unaware that customer is worth £639 over 90 days.",
    cards: [
      {
        accent: "danger",
        badge: "SIGNAL BLINDNESS",
        heading: "Best Customers Undervalued 3–4×",
        body: "Meta and Google treat a one-time discount buyer identically to a 4× repeat VIP customer, capping bids on your highest-margin cohorts.",
      },
      {
        accent: "warn",
        badge: "MODEL POISONING",
        heading: "Bot & IVT Clicks Corrupt CAPI",
        body: "Passing unverified or fraudulent conversions into server-side Conversion APIs trains ad algorithms to buy more low-quality, non-converting traffic.",
      },
      {
        accent: "blue",
        badge: "FRAGMENTED STACK",
        heading: "Siloed Tools Slow Execution",
        body: "Growth teams stitch together spreadsheets, attribution dashboards, creative tools, and manual bid rules—reacting days after budget is wasted.",
      },
    ],
    footerNote: "Ad platforms optimise toward what you send them. Send raw checkout values, get race-to-the-bottom CPA.",
  },
  {
    kicker: "03 · THE SOLUTION",
    title: "Fraud-First, LTV-Enriched Execution",
    lead: "KIKI Agent™ intercepts conversion events server-side, screens invalid traffic first, predicts 90-day LTV, and streams enriched value signals back to ad platforms.",
    table: {
      headers: ["Capability", "Legacy Ad Stack", "KIKI Agent™"],
      rows: [
        ["Signal Sent to Ad Platforms", "Raw order value (£149)", "Predicted 90-day LTV (£639)"],
        ["Fraud & IVT Screening", "Post-hoc reporting or none", "Pre-enrichment gate (blocks bots/Tor/cloud IVT)"],
        ["Bidding & Budget Arbitrage", "Manual or siloed per channel", "Autonomous cross-platform cycle (Groq + Azure AI)"],
        ["Attribution & Media Mix", "Last-click / static spreadsheets", "Bayesian MMM (PyMC) + Creative Attribution"],
        ["Commercial Alignment", "Fixed SaaS fee only", "Hybrid SaaS + Outcome-as-a-Service (OaaS)"],
      ],
    },
    footerNote: "It is not a dashboard or a single-channel bidder. It is a closed-loop execution platform.",
  },
  {
    kicker: "04 · HOW IT WORKS",
    title: "Closed-Loop Autonomous Execution",
    lead: "From verified commerce webhook to autonomous ad-platform optimisation and creative refresh.",
    flow: [
      { step: "01", title: "Commerce & CRM Ingest", detail: "HMAC-verified webhooks from Shopify, WooCommerce, HubSpot, Salesforce & Stripe." },
      { step: "02", title: "Fraud & IVT Gate", detail: "IP intelligence, Tor/cloud filtering & anomaly checks run BEFORE enrichment." },
      { step: "03", title: "LTV Prediction Engine", detail: "Python FastAPI XGBoost model predicts 90-day LTV (with JS heuristic fallback)." },
      { step: "04", title: "CAPI Signal Delivery", detail: "Enriched LTV value signals dispatched to Meta, Google, TikTok, LinkedIn, Snap, Pinterest." },
      { step: "05", title: "Event-Driven Arbitrage", detail: "competitor.price_drop triggers bidding arbitrage; creative.fatigue triggers OaaS refresh." },
    ],
    footerNote: "Key Moat: Screening fraud BEFORE signal enrichment prevents ad platform models from optimising toward bots.",
  },
  {
    kicker: "05 · THE PRODUCT",
    title: "42 Production Dashboard Surfaces Live at keekii.net",
    lead: "A complete multi-tenant command centre built for D2C brands, SaaS teams, and agencies — responsive from 320px to 1920px.",
    grid: [
      {
        title: "Overview & Execution",
        accent: "mint",
        items: ["Command Centre", "Campaign Manager", "Signal Stream", "6 AI Agents Monitor", "Onboarding Guides"],
      },
      {
        title: "Intelligence & ML",
        accent: "blue",
        items: ["SyncBrain™ AI Chat", "Performance Analytics", "Competitive & Competitor Intel", "Scenario Planner", "Bayesian MMM & B2B Attribution"],
      },
      {
        title: "Finance & OaaS",
        accent: "gold",
        items: ["Wallet & Virtual Cards", "Stripe Subscriptions", "Profit & Margin P&L", "Finance Ops", "Influencer & Dark-Social"],
      },
      {
        title: "Ops, CRM & Governance",
        accent: "teal",
        items: ["OaaS & Workflow Automation", "Fraud & Anomaly Alerts", "CRM & Creative AI/Library", "UK GDPR, Consent & KYC", "Multi-Tenant Agency View"],
      },
    ],
  },
  {
    kicker: "06 · TECHNOLOGY ARCHITECTURE",
    title: "Enterprise Stack with Zero-Downtime Fallbacks",
    lead: "Engineered with a 'Native Primary + API Fallback + Heuristic Final' pattern so critical pipelines never stall.",
    table: {
      headers: ["Layer", "Production Stack", "Resilience & Scope"],
      rows: [
        ["Web & API Platform", "Next.js 15, TypeScript (strict), React 18", "42 pages, 101+ authenticated API routes, SSE stream"],
        ["Multi-Tier AI Routing", "Groq (Llama 3.1 8B) + Azure OpenAI (GPT-4o / mini)", "Fast tier for real-time bidding; standard tier for deep reasoning"],
        ["ML Microservice", "Python FastAPI (XGBoost LTV + PyMC Bayesian MMM)", "Containerised in Docker/ACR with JS heuristic fallback"],
        ["Event & Data Layer", "Apache Kafka (14 topics, 82 events) + PostgreSQL", "In-memory EventBus + local SQLite fallback"],
        ["Security & Compliance", "JWT + Google SSO + TOTP MFA + HMAC Webhooks", "UK GDPR / Consent endpoints, KYC & full Audit Log"],
        ["Cloud & CI/CD", "Azure Container Apps (Sweden Central) + Bicep IaC", "GitHub Actions: type-check → lint → test → ACR deploy"],
      ],
    },
  },
  {
    kicker: "07 · VERIFIED TRACTION",
    title: "Built, Tested & Live in Production",
    lead: "KIKI Agent™ v2.0.0 is past the prototype stage — the full platform is engineered, verified, and deployed at https://keekii.net.",
    kpis: [
      { value: "42", label: "Dashboard Pages Live", accent: "blue" },
      { value: "101+", label: "API & Webhook Routes", accent: "mint" },
      { value: "343 / 34", label: "Passing Tests / Suites", accent: "teal" },
      { value: "0", label: "TS & ESLint Errors", accent: "gold" },
    ],
    bullets: [
      "6 Ad Platform Connectors implemented (Meta, Google Ads, TikTok, LinkedIn, Snap, Pinterest) + 4 Commerce/CRM connectors (Shopify, WooCommerce, HubSpot, Salesforce).",
      "6 Autonomous AI Agents wired into an event-driven loop (Bidding, Creative, Pacing, Signals, SyncBrain, OaaS).",
      "Automated CI/CD pipeline deploying immutable container builds to Azure Container Apps.",
      "Next Milestone: Transition from engineering readiness to a 5–10 brand UK Design Partner Cohort (with live OAuth credentials).",
    ],
  },
  {
    kicker: "08 · MARKET OPPORTUNITY",
    title: "Structural Tailwinds in Ad-Tech & First-Party Data",
    lead: "Privacy regulation and rising CPMs are forcing mid-market brands to shift from raw CPA to first-party LTV optimisation.",
    cards: [
      {
        accent: "blue",
        badge: "MACRO SHIFT",
        heading: "$745B+ Global Digital Ad Spend",
        body: "Automated campaigns (Meta Advantage+, Google PMax) increasingly rely on advertiser-supplied conversion value signals to allocate budget.",
      },
      {
        accent: "mint",
        badge: "CORE SAM",
        heading: "Mid-Market D2C, SaaS & Agencies",
        body: "Tens of thousands of UK, EU, and North American brands spending £10k–£500k/mo need enterprise-grade LTV bidding without enterprise fees.",
      },
      {
        accent: "gold",
        badge: "URGENCY",
        heading: "Cookie Loss & CAC Compression",
        body: "Server-side CAPI enrichment and margin-aware bidding are no longer optional—they are survival infrastructure for profitable growth.",
      },
    ],
  },
  {
    kicker: "09 · COMPETITIVE LANDSCAPE",
    title: "Why KIKI Wins Against Legacy & Point Solutions",
    lead: "Ad platforms are single-channel black boxes; legacy suites cost £5K+/mo; analytics tools don't execute bids.",
    table: {
      headers: ["Platform", "Cross-Channel LTV Signal", "Fraud-Before-CAPI", "Bayesian MMM", "Autonomous Execution", "Starting Price"],
      rows: [
        ["KIKI Agent™", "Yes (XGBoost + CAPI)", "Yes (Pre-enrichment)", "Yes (PyMC)", "6 Coordinated Agents", "£599/mo + OaaS"],
        ["Meta / Google Native", "No (single channel)", "No", "No", "Siloed black-box", "Free (ad spend lock-in)"],
        ["Adobe / Smartly.io", "Partial (batch)", "No", "Add-on", "Rules / workflow", "~£2,000–£5,000+/mo"],
        ["Triple Whale / Madgicx", "Analytics / partial", "No", "Limited", "Point automation", "~£400–£1,000/mo"],
      ],
    },
  },
  {
    kicker: "10 · BUSINESS MODEL",
    title: "Dual-Engine Revenue: Predictable SaaS + OaaS Upside",
    lead: "Base SaaS subscriptions cover infrastructure and platform access; Outcome-as-a-Service (OaaS) aligns KIKI with verified customer profit lift.",
    cards: [
      {
        accent: "teal",
        badge: "GROWTH · £599/MO",
        heading: "Single-Channel D2C & Seed SaaS",
        body: "Core Meta/Google + Shopify/CRM sync, Fraud & IVT gate, and real-time LTV signal enrichment.",
      },
      {
        accent: "blue",
        badge: "SCALE · £1,799/MO",
        heading: "Multi-Channel Growth Brands",
        body: "All 6 ad connectors, Python Bayesian MMM, Creative AI fatigue replacement, and cross-channel arbitrage.",
      },
      {
        accent: "mint",
        badge: "ENTERPRISE / AGENCY · £4,999+/MO",
        heading: "Agencies & Venture Studios",
        body: "Multi-tenant Agency View, custom SLAs, dedicated ML calibration, plus metered overages & OaaS performance fees.",
      },
    ],
    footerNote: "Additional revenue from metered AI decision / enriched signal overages and OaaS performance share.",
  },
  {
    kicker: "11 · FINANCIAL PROJECTIONS",
    title: "5-Year Commercial Trajectory (Illustrative Model)",
    lead: "Capital-efficient SaaS economics scaling from 15 pilot/early customers in Year 1 to 800 customers by Year 5.",
    table: {
      headers: ["Metric (Target)", "Year 1", "Year 2", "Year 3", "Year 4", "Year 5"],
      rows: [
        ["Customers (EOP)", "15", "50", "150", "400", "800"],
        ["Exit ARR", "£205K", "£780K", "£2.7M", "£8.2M", "£18.2M"],
        ["Recognised Revenue", "£113K", "£525K", "£1.9M", "£5.8M", "£14.0M"],
        ["Gross Margin", "64%", "80%", "85%", "88%", "90%"],
        ["EBITDA", "£24K", "£250K", "£969K", "£3.9M", "£10.8M"],
        ["EBITDA Margin", "21%", "48%", "52%", "68%", "77%"],
      ],
    },
    footerNote: "Projections are modeled targets contingent on Pre-Seed funding, live customer onboarding, and blended ARPU growth (£950 → £1,900/mo).",
  },
  {
    kicker: "12 · GO-TO-MARKET STRATEGY",
    title: "B2B Distribution via Studios, Agencies & Design Partners",
    lead: "Instead of high-CAC cold outbound, KIKI leverages multi-tenant channel partners that already control active ad spend.",
    cards: [
      {
        accent: "mint",
        badge: "PHASE 1 · MONTHS 1–3",
        heading: "Design Partner Cohort (5–10 Brands)",
        body: "60-day structured pilots with UK Shopify + Meta/Google brands to lock in verified CAC reduction and LTV-ROAS case studies.",
      },
      {
        accent: "blue",
        badge: "PHASE 2 · MONTHS 2–6",
        heading: "Venture Studios & Agency Channel",
        body: "Deploy KIKI's built-in Agency View across UK venture studio portfolios and performance agencies—1 partner unlocks 10–30 active brands.",
      },
      {
        accent: "gold",
        badge: "PHASE 3 · MONTHS 6–12",
        heading: "Ecosystem Marketplaces",
        body: "Shopify App Store, HubSpot Marketplace, and 15%–20% agency referral rev-share driving compounding inbound pipeline.",
      },
    ],
  },
  {
    kicker: "13 · FOUNDERS FACTORY PARTNERSHIP",
    title: "Built Solo. Ready to Commercialise Together.",
    lead: "The engineering risk is already retired. We are seeking a UK Venture Studio partner to accelerate GTM, enterprise pilots, and leadership.",
    split: {
      leftTitle: "What Ariyo & KIKI Bring Today",
      leftItems: [
        "10+ years digital industry experience; solo-engineered KIKI v2.0.0 from zero to production.",
        "Live platform at keekii.net: 42 pages, 101+ APIs, 343 passing tests, 6 AI agents, Python ML microservice.",
        "UK GDPR, Consent, KYC & Audit infrastructure already architected for enterprise compliance.",
      ],
      rightTitle: "What Founders Factory Unlocks",
      rightItems: [
        "Direct corporate & portfolio pilot introductions for immediate live ad-spend validation.",
        "Commercial GTM, enterprise sales execution, and UK operational/financial bench strength.",
        "Support recruiting a UK-based commercial/revenue co-founder or GTM lead ahead of Seed.",
      ],
    },
  },
  {
    kicker: "14 · PRE-SEED & USE OF FUNDS",
    title: "Raising £350K Pre-Seed (SEIS-Eligible)",
    lead: "12–15 months of focused commercialisation runway to convert engineering readiness into Seed-grade ARR.",
    table: {
      headers: ["Allocation Category", "Amount", "%", "Primary Objective"],
      rows: [
        ["Commercial & GTM Execution", "£95K", "27%", "Pilot onboarding, UK D2C/agency sales, studio & agency partnerships"],
        ["Engineering & ML Calibration", "£90K", "26%", "Live platform OAuth certification, XGBoost/PyMC tuning at scale"],
        ["Cloud, AI & Data Infra", "£60K", "17%", "Azure Container Apps, PostgreSQL, Kafka, Groq & Azure OpenAI"],
        ["UK Legal, GDPR & SEIS", "£30K", "9%", "SEIS advance assurance, ICO/GDPR audit, customer MSAs & SLAs"],
        ["Founder Runway & Buffer", "£75K", "21%", "12–15 months focused execution + operating reserve"],
      ],
    },
    footerNote: "12-Month Target: 5–10 published pilot case studies → 15+ paying customers → £200K+ ARR → £1.5M UK Seed Round.",
  },
  {
    type: "closing",
    title: "Let's Turn Raw Orders Into Compounding LTV.",
    subtitle: "KIKI Agent™ · A STOREGRILL INC LTD Company (England & Wales)",
    tagline: "Your £149 order becomes a £639 signal.",
    contact: [
      { label: "Founder", value: "Ariyo Dolapo" },
      { label: "Live Platform", value: "https://keekii.net" },
      { label: "Round", value: "£350K Pre-Seed (SEIS-Eligible)" },
      { label: "Focus", value: "Founders Factory UK Partnership & Pilot Cohort" },
    ],
  },
];

function accentHex(accent) {
  switch (accent) {
    case "mint": return "#10b981";
    case "blue": return "#3b82f6";
    case "gold": return "#f59e0b";
    case "teal": return "#14b8a6";
    case "danger": return "#ef4444";
    case "warn": return "#f59e0b";
    default: return "#3b82f6";
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderSlide(slide, idx, total) {
  if (slide.type === "cover") {
    return `
      <section class="slide slide-cover">
        <div class="cover-glow"></div>
        <div class="cover-top">
          <span class="pill">${escapeHtml(slide.eyebrow)}</span>
          <span class="brand-mark">STOREGRILL INC LTD</span>
        </div>
        <div class="cover-center">
          <h1>${escapeHtml(slide.title)}</h1>
          <h2>${escapeHtml(slide.subtitle)}</h2>
          <p class="hero-tagline">“${escapeHtml(slide.tagline)}”</p>
        </div>
        <div class="cover-meta">
          ${slide.meta
            .map(
              (m) => `
            <div class="meta-box">
              <div class="meta-label">${escapeHtml(m.label)}</div>
              <div class="meta-val">${escapeHtml(m.value)}</div>
            </div>`
            )
            .join("")}
        </div>
      </section>
    `;
  }

  if (slide.type === "closing") {
    return `
      <section class="slide slide-cover">
        <div class="cover-glow"></div>
        <div class="cover-top">
          <span class="pill">NEXT STEPS · PARTNERSHIP & PRE-SEED</span>
          <span class="brand-mark">Slide ${idx + 1} / ${total}</span>
        </div>
        <div class="cover-center">
          <h1 style="font-size: 38pt;">${escapeHtml(slide.title)}</h1>
          <h2>${escapeHtml(slide.subtitle)}</h2>
          <p class="hero-tagline">“${escapeHtml(slide.tagline)}”</p>
        </div>
        <div class="cover-meta">
          ${slide.contact
            .map(
              (m) => `
            <div class="meta-box">
              <div class="meta-label">${escapeHtml(m.label)}</div>
              <div class="meta-val">${escapeHtml(m.value)}</div>
            </div>`
            )
            .join("")}
        </div>
      </section>
    `;
  }

  let bodyHtml = "";

  if (slide.cards) {
    bodyHtml += `
      <div class="cards-row cols-${slide.cards.length}">
        ${slide.cards
          .map(
            (c) => `
          <div class="card" style="border-top: 3px solid ${accentHex(c.accent)};">
            <div class="card-badge" style="color: ${accentHex(c.accent)};">${escapeHtml(c.badge)}</div>
            <h3>${escapeHtml(c.heading)}</h3>
            <p>${escapeHtml(c.body)}</p>
          </div>`
          )
          .join("")}
      </div>
    `;
  }

  if (slide.table) {
    bodyHtml += `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              ${slide.table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${slide.table.rows
              .map(
                (row) => `
              <tr>
                ${row
                  .map((cell, ci) => `<td class="${ci === 0 ? "td-strong" : ""}">${escapeHtml(cell)}</td>`)
                  .join("")}
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  if (slide.flow) {
    bodyHtml += `
      <div class="flow-row">
        ${slide.flow
          .map(
            (f) => `
          <div class="flow-step">
            <div class="flow-num">${escapeHtml(f.step)}</div>
            <h4>${escapeHtml(f.title)}</h4>
            <p>${escapeHtml(f.detail)}</p>
          </div>`
          )
          .join("")}
      </div>
    `;
  }

  if (slide.grid) {
    bodyHtml += `
      <div class="grid-2x2">
        ${slide.grid
          .map(
            (g) => `
          <div class="grid-card" style="border-left: 4px solid ${accentHex(g.accent)};">
            <h4>${escapeHtml(g.title)}</h4>
            <ul>
              ${g.items.map((it) => `<li>${escapeHtml(it)}</li>`).join("")}
            </ul>
          </div>`
          )
          .join("")}
      </div>
    `;
  }

  if (slide.kpis) {
    bodyHtml += `
      <div class="kpi-row">
        ${slide.kpis
          .map(
            (k) => `
          <div class="kpi-card" style="border-top: 3px solid ${accentHex(k.accent)};">
            <div class="kpi-val" style="color: ${accentHex(k.accent)};">${escapeHtml(k.value)}</div>
            <div class="kpi-lbl">${escapeHtml(k.label)}</div>
          </div>`
          )
          .join("")}
      </div>
    `;
  }

  if (slide.bullets) {
    bodyHtml += `
      <ul class="clean-bullets">
        ${slide.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}
      </ul>
    `;
  }

  if (slide.split) {
    bodyHtml += `
      <div class="split-grid">
        <div class="split-box" style="border-top: 3px solid #10b981;">
          <h4 style="color: #10b981;">${escapeHtml(slide.split.leftTitle)}</h4>
          <ul>
            ${slide.split.leftItems.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}
          </ul>
        </div>
        <div class="split-box" style="border-top: 3px solid #3b82f6;">
          <h4 style="color: #3b82f6;">${escapeHtml(slide.split.rightTitle)}</h4>
          <ul>
            ${slide.split.rightItems.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}
          </ul>
        </div>
      </div>
    `;
  }

  return `
    <section class="slide">
      <div class="slide-header">
        <div class="kicker">${escapeHtml(slide.kicker)}</div>
        <h2>${escapeHtml(slide.title)}</h2>
        ${slide.lead ? `<p class="lead">${escapeHtml(slide.lead)}</p>` : ""}
      </div>
      <div class="slide-body">
        ${bodyHtml}
      </div>
      <div class="slide-footer">
        <span class="footer-note">${slide.footerNote ? escapeHtml(slide.footerNote) : "KIKI Agent™ — Autonomous LTV Campaign Execution Platform"}</span>
        <span class="footer-meta">keekii.net · Confidential · ${idx + 1} / ${total}</span>
      </div>
    </section>
  `;
}

function buildHtml() {
  const total = SLIDES.length;
  const slidesHtml = SLIDES.map((s, i) => renderSlide(s, i, total)).join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>KIKI Agent™ — Enterprise Pitch Deck (Q4 2026)</title>
<style>
  @page {
    size: 13.333in 7.5in;
    margin: 0;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  html, body {
    margin: 0;
    padding: 0;
    background: #030712;
    color: #f9fafb;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  }
  .slide {
    width: 13.333in;
    height: 7.5in;
    padding: 0.55in 0.65in 0.45in 0.65in;
    background: linear-gradient(145deg, #030712 0%, #0b1220 60%, #0f172a 100%);
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    page-break-after: always;
    break-after: page;
    overflow: hidden;
  }
  .slide:last-child {
    page-break-after: auto;
    break-after: auto;
  }

  /* Cover */
  .slide-cover {
    background: radial-gradient(circle at 80% 20%, rgba(59,130,246,0.16), transparent 45%),
                radial-gradient(circle at 15% 85%, rgba(16,185,129,0.12), transparent 40%),
                #030712;
  }
  .cover-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .pill {
    font-size: 9pt;
    font-weight: 700;
    letter-spacing: 0.12em;
    color: #10b981;
    background: rgba(16,185,129,0.12);
    border: 1px solid rgba(16,185,129,0.35);
    padding: 6px 14px;
    border-radius: 999px;
  }
  .brand-mark {
    font-size: 9.5pt;
    font-weight: 600;
    letter-spacing: 0.08em;
    color: #9ca3af;
  }
  .cover-center {
    margin: auto 0;
  }
  .cover-center h1 {
    font-size: 48pt;
    font-weight: 800;
    margin: 0 0 10px 0;
    letter-spacing: -0.02em;
    color: #ffffff;
  }
  .cover-center h2 {
    font-size: 20pt;
    font-weight: 500;
    margin: 0 0 18px 0;
    color: #93c5fd;
  }
  .hero-tagline {
    font-size: 15pt;
    font-weight: 600;
    color: #10b981;
    margin: 0;
  }
  .cover-meta {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 14px;
    border-top: 1px solid #1f2937;
    padding-top: 16px;
  }
  .meta-box {
    background: rgba(17,24,39,0.85);
    border: 1px solid #1f2937;
    border-radius: 8px;
    padding: 10px 14px;
  }
  .meta-label {
    font-size: 8pt;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #9ca3af;
    margin-bottom: 4px;
  }
  .meta-val {
    font-size: 10pt;
    font-weight: 600;
    color: #f9fafb;
  }

  /* Standard Slide Header */
  .slide-header .kicker {
    font-size: 9pt;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: #3b82f6;
    margin-bottom: 6px;
  }
  .slide-header h2 {
    font-size: 24pt;
    font-weight: 700;
    margin: 0 0 8px 0;
    color: #ffffff;
    letter-spacing: -0.01em;
  }
  .slide-header .lead {
    font-size: 11.5pt;
    color: #cbd5e1;
    margin: 0;
    max-width: 10.5in;
    line-height: 1.4;
  }

  .slide-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 16px;
    margin: 14px 0;
  }

  /* Cards */
  .cards-row {
    display: grid;
    gap: 18px;
  }
  .cols-3 { grid-template-columns: repeat(3, 1fr); }
  .card {
    background: #111827;
    border: 1px solid #1f2937;
    border-radius: 10px;
    padding: 20px;
  }
  .card-badge {
    font-size: 8pt;
    font-weight: 700;
    letter-spacing: 0.1em;
    margin-bottom: 10px;
  }
  .card h3 {
    font-size: 13.5pt;
    font-weight: 700;
    margin: 0 0 10px 0;
    color: #ffffff;
  }
  .card p {
    font-size: 10.5pt;
    line-height: 1.5;
    color: #cbd5e1;
    margin: 0;
  }

  /* Tables */
  .table-wrap {
    background: #111827;
    border: 1px solid #1f2937;
    border-radius: 10px;
    overflow: hidden;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 10pt;
  }
  th {
    background: #1e293b;
    color: #93c5fd;
    font-weight: 700;
    text-align: left;
    padding: 11px 14px;
    border-bottom: 1px solid #334155;
    font-size: 9.5pt;
    letter-spacing: 0.03em;
  }
  td {
    padding: 10px 14px;
    border-bottom: 1px solid #1f2937;
    color: #e5e7eb;
    line-height: 1.35;
  }
  tr:last-child td {
    border-bottom: none;
  }
  .td-strong {
    font-weight: 600;
    color: #ffffff;
  }

  /* Flow */
  .flow-row {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 12px;
  }
  .flow-step {
    background: #111827;
    border: 1px solid #1f2937;
    border-top: 3px solid #3b82f6;
    border-radius: 10px;
    padding: 16px;
  }
  .flow-num {
    font-size: 18pt;
    font-weight: 800;
    color: #10b981;
    margin-bottom: 8px;
  }
  .flow-step h4 {
    font-size: 11.5pt;
    font-weight: 700;
    margin: 0 0 8px 0;
    color: #ffffff;
  }
  .flow-step p {
    font-size: 9.5pt;
    line-height: 1.45;
    color: #cbd5e1;
    margin: 0;
  }

  /* 2x2 Grid */
  .grid-2x2 {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 16px;
  }
  .grid-card {
    background: #111827;
    border: 1px solid #1f2937;
    border-radius: 10px;
    padding: 16px 20px;
  }
  .grid-card h4 {
    font-size: 12pt;
    font-weight: 700;
    margin: 0 0 8px 0;
    color: #ffffff;
  }
  .grid-card ul {
    margin: 0;
    padding-left: 18px;
    color: #cbd5e1;
    font-size: 10pt;
    line-height: 1.5;
  }

  /* KPIs & Bullets */
  .kpi-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
  }
  .kpi-card {
    background: #111827;
    border: 1px solid #1f2937;
    border-radius: 10px;
    padding: 16px 18px;
  }
  .kpi-val {
    font-size: 26pt;
    font-weight: 800;
    margin-bottom: 4px;
  }
  .kpi-lbl {
    font-size: 9.5pt;
    color: #cbd5e1;
    font-weight: 500;
  }
  .clean-bullets {
    margin: 0;
    padding-left: 20px;
    font-size: 10.5pt;
    line-height: 1.55;
    color: #e5e7eb;
  }
  .clean-bullets li {
    margin-bottom: 6px;
  }

  /* Split */
  .split-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 20px;
  }
  .split-box {
    background: #111827;
    border: 1px solid #1f2937;
    border-radius: 10px;
    padding: 20px 24px;
  }
  .split-box h4 {
    font-size: 13pt;
    font-weight: 700;
    margin: 0 0 12px 0;
  }
  .split-box ul {
    margin: 0;
    padding-left: 18px;
    font-size: 10.5pt;
    line-height: 1.55;
    color: #e5e7eb;
  }
  .split-box li {
    margin-bottom: 8px;
  }

  /* Footer */
  .slide-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-top: 1px solid #1f2937;
    padding-top: 10px;
    font-size: 8.5pt;
    color: #9ca3af;
  }
  .footer-note {
    color: #cbd5e1;
    font-weight: 500;
  }
</style>
</head>
<body>
${slidesHtml}
</body>
</html>`;
}

function main() {
  if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const html = buildHtml();
  fs.writeFileSync(HTML_PATH, html, "utf-8");
  console.log(`Generated HTML: ${HTML_PATH}`);

  const edgePath = findEdge();
  if (!edgePath) {
    console.error("Microsoft Edge not found; cannot render PDF.");
    process.exit(1);
  }

  execSync(
    `"${edgePath}" --headless --disable-gpu --no-pdf-header-footer --print-to-pdf="${PDF_PATH}" "${HTML_PATH}"`,
    { stdio: "pipe", timeout: 30000 }
  );

  const sizeKb = (fs.statSync(PDF_PATH).size / 1024).toFixed(0);
  console.log(`Generated 16:9 Enterprise PDF: ${PDF_PATH} (${sizeKb} KB)`);
}

main();
