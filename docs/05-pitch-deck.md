# KIKI Agent™ — Enterprise Investor & Venture Studio Pitch Deck

**A STOREGRILL INC LTD Company** — Registered in England & Wales  
**Live Platform:** https://keekii.net  
**Stage:** Pre-Seed / Venture Studio Commercialisation (Q4 2026)  
**Founder:** Ariyo Dolapo (Product & Engineering)

---

## Slide 1 — Title

**KIKI Agent™**  
**Autonomous LTV Campaign Execution Platform**

> *"Your £149 order becomes a £639 signal."*

- **Company:** STOREGRILL INC LTD (Registered in England & Wales)
- **Live Product:** https://keekii.net
- **Round:** £350K Pre-Seed (SEIS-Eligible) | Founders Factory Partnership
- **Presenter:** Ariyo Dolapo, Founder

---

## Slide 2 — The Problem: Ad Platforms Are Optimising Blind

Modern performance marketing suffers from a structural signal gap:

1. **Raw conversion values distort bidding:** Advertisers pass a single checkout amount (£149) to Meta, Google, and TikTok — never knowing that customer's 90-day Lifetime Value (LTV) is £639.
2. **High-LTV customers are systematically underbid:** Ad algorithms treat a one-time discount buyer and a 4× repeat customer identically.
3. **Model poisoning from invalid traffic:** Sending unverified, bot-heavy, or fraudulent clicks/orders into server-side Conversion APIs (CAPI) trains ad algorithms to acquire more low-quality traffic.
4. **Fragmented execution:** Brands juggle separate tools for bidding, creative fatigue, attribution, CRM sync, and budget pacing.

**Result:** Rising CAC, compressed margins, and declining ROAS across D2C and B2B SaaS.

---

## Slide 3 — The Solution: Fraud-First, LTV-Enriched Execution

KIKI Agent™ intercepts conversion and commerce events server-side, filters invalid traffic **before** enrichment, predicts 90-day LTV, and feeds enriched value signals back to ad platforms in real time.

| Dimension | Legacy Ad Stack | KIKI Agent™ |
|---|---|---|
| **Conversion Signal** | Raw order value (£149) | Predicted 90-day LTV (£639) |
| **Fraud & IVT Filtering** | Post-hoc reporting or none | **Pre-enrichment scan** (blocks bot/Tor/cloud IVT before CAPI) |
| **Bidding Cadence** | Manual or siloed per channel | Cross-platform autonomous arbitrage (Groq + Azure AI) |
| **Attribution & MMM** | Last-click / spreadsheet | **Bayesian MMM (PyMC)** + Creative Attribution |
| **Pricing Alignment** | Fixed SaaS fee only | **Hybrid SaaS + OaaS** (Outcome-as-a-Service) |

---

## Slide 4 — How It Works: The Autonomous Execution Loop

```
  Shopify / WooCommerce / CRM / Webhooks (HMAC Verified)
                          │
                          ▼
        [1] Fraud & IVT Gate (IP/Tor/Cloud Screening)
                          │
                          ▼
        [2] LTV Engine (Python XGBoost + Heuristic Fallback)
                          │
                          ▼
        [3] Signal Enrichment & Server-Side CAPI Delivery
              (Meta · Google · TikTok · LinkedIn · Snap · Pinterest)
                          │
                          ▼
        [4] Event-Driven Bidding & Creative Loop
     (competitor.price_drop → Arbitrage | creative.fatigue → OaaS Refresh)
```

**Core Moat:** *Fraud-before-enrichment* ensures ad platform algorithms never train on synthetic or fraudulent conversions, while event-driven arbitrage reacts automatically to competitor price shifts and creative fatigue.

---

## Slide 5 — Product: Production Command Centre (42 Dashboard Surfaces)

KIKI is a complete, multi-tenant operating system — already built and live at **https://keekii.net**:

| Pillar | Live Modules |
|---|---|
| **Overview & Execution** | Command Centre, Campaign Manager, Signal Stream, 6 AI Agents, Onboarding Guides |
| **Intelligence & AI** | SyncBrain™ AI Chat, Performance Analytics, Competitive Intel, Competitor Monitoring, Scenario Planner, Bayesian MMM, B2B Attribution |
| **Finance & OaaS** | Wallet & Virtual Cards, Stripe Billing, Profit & Margin P&L, Finance Ops, Influencer & Dark-Social Attribution |
| **Operations & Content** | OaaS Task Queue, Automation Workflows, Reports, Warehouse Export, Fraud & IVT, Anomaly Alerts, Commerce, CRM, Creative Library, Creative AI, Creative Attribution |
| **Enterprise & Governance** | AI Ops, Admin Health, Developer API, Audit Log, Notifications, KYC Verification, UK GDPR Consent & Privacy, **Agency Multi-Tenant View**, Settings |

---

## Slide 6 — Enterprise Architecture & Resilience

Built with a **"Native Primary + API Fallback + Zero-Downtime"** architecture:

| Layer | Implementation |
|---|---|
| **Application & API** | Next.js 15, TypeScript (strict), React 18, **101+ authenticated REST & webhook routes**, SSE real-time stream |
| **Multi-Tier AI Routing** | **Groq (Llama 3.1 8B)** for ultra-fast bid scoring; **Azure OpenAI (GPT-4o / GPT-4o-mini)** for deep reasoning & creative strategy |
| **ML Microservice** | **Python FastAPI (`ml-service`)** running **XGBoost** (90-day LTV) and **PyMC** (Bayesian MMM), with automatic JS heuristic fallback |
| **Event & Data Layer** | **Apache Kafka** (14 topics, 82 event schemas) + in-memory EventBus; **PostgreSQL** with automatic local SQLite fallback |
| **Security & Compliance** | Custom JWT + Google SSO + **TOTP MFA**, HMAC-verified webhooks, **UK GDPR & Consent APIs**, KYC & Audit trails |
| **Cloud & CI/CD** | **Azure Container Apps** (Sweden Central), Azure Container Registry, Bicep IaC, GitHub Actions (`type-check → lint → test → deploy`) |

---

## Slide 7 — Verified Engineering Traction (Live Today)

Unlike concept-stage pitches, KIKI Agent™ v2.0.0 is **fully engineered, tested, and deployed**:

| Verification Metric | Verified Status |
|---|---|
| **Live Production Deployment** | Live at **https://keekii.net** via Azure Container Apps + GitHub Actions CI/CD |
| **Codebase Scale** | **42 dashboard pages** + **101+ API routes** + **6 autonomous AI agents** |
| **Automated Test Suite** | **343 passing tests across 34 test files** (`vitest`), **0 TypeScript errors**, **0 ESLint warnings** |
| **Ad Platform Connectors** | **6 ad platforms** (Meta, Google Ads, TikTok, LinkedIn, Snap, Pinterest) |
| **Commerce & CRM Connectors** | **4 commerce/CRM integrations** (Shopify, WooCommerce, HubSpot, Salesforce) + Stripe billing |
| **Resilience** | Full fallback chain across DB, ML service, AI tiers, and ad connectors |

*Next milestone: Transition from engineering validation to live commercial pilot cohort (5–10 UK D2C & SaaS brands).*

---

## Slide 8 — Market Opportunity

Targeting the convergence of server-side tracking, AI ad optimisation, and LTV-based bidding:

* **Global Digital Ad Spend (2026):** ~$745B+ shifting rapidly toward automated bidding (Meta Advantage+, Google PMax).
* **Serviceable Addressable Market (SAM):** Mid-market D2C e-commerce brands, performance agencies, and venture-backed B2B/PLG SaaS companies across the **UK, EU, and North America** spending £10k–£500k/month on paid acquisition.
* **Structural Tailwinds:**
  1. **Signal Loss & Cookie Deprecation:** First-party server-side CAPI enrichment is now mandatory to maintain Meta/Google ROAS.
  2. **CAC Inflation:** Rising CPMs force brands to optimise for **90-day LTV and contribution margin**, not gross first-order ROAS.
  3. **AI-Native Operations:** Lean growth teams want autonomous execution (bidding + creative fatigue + anomaly alerts) in one platform.

---

## Slide 9 — Competitive Landscape

| Capability | KIKI Agent™ | Platform Native (Meta/Google) | Legacy Enterprise (Adobe / Smartly) | Point Tools (Madgicx / Triple Whale) |
|---|---|---|---|---|
| **Cross-Platform LTV Signal Enrichment** | **Yes (XGBoost + CAPI)** | No (siloed single-channel) | Partial (batch / complex setup) | Analytics only (no autonomous bidding) |
| **Fraud-Before-Enrichment Gate** | **Yes (pre-CAPI)** | No | Limited | No |
| **Bayesian MMM + Creative Attribution** | **Yes (PyMC + Attribution)** | No | High cost add-on | Partial |
| **Multi-Agent Autonomous Execution** | **6 coordinated agents** | Black-box per platform | Rules-based | Rules-based |
| **Entry Pricing** | **£599/mo + OaaS** | Free (locked to ad spend) | £2,000–£5,000+/mo | £400–£1,000/mo |

---

## Slide 10 — Business Model: SaaS + Outcome-as-a-Service (OaaS)

KIKI aligns revenue with customer growth through a dual-engine model:

| Tier | Monthly Base | Target Customer | Included Scope |
|---|---|---|---|
| **Growth** | **£599 / mo** | Seed / Early D2C & SaaS | Core ad + Shopify/CRM connectors, LTV signal enrichment, Fraud gate |
| **Scale** | **£1,799 / mo** | Scaling Multi-Channel Brands | All 6 ad platforms, Bayesian MMM, Creative AI, automated arbitrage |
| **Enterprise / Agency** | **From £4,999 / mo** | Agencies & Venture Studios | Multi-tenant Agency View, custom SLAs, dedicated ML calibration |

**Usage & OaaS Upside:**
* Metered usage overages for high-volume AI bidding decisions and enriched CAPI signals.
* **OaaS (Outcome-as-a-Service) performance fee** on verified incremental LTV/contribution-margin lift above baseline.

---

## Slide 11 — Target Financial Trajectory (Illustrative 5-Year Model)

*Modeled commercial targets contingent on Pre-Seed funding & UK pilot conversion:*

| Metric | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 |
|---|---|---|---|---|---|
| **Active Customers (EOP)** | 15 | 50 | 150 | 400 | 800 |
| **Exit ARR** | £205K | £780K | £2.7M | £8.2M | £18.2M |
| **Recognised Revenue** | £113K | £525K | £1.9M | £5.8M | £14.0M |
| **Target Gross Margin** | 64% | 80% | 85% | 88% | 90% |
| **Target EBITDA** | £24K | £250K | £969K | £3.9M | £10.8M |

**Key Assumptions:** Average blended ARPU scaling from £950/mo (Year 1) to £1,900/mo (Year 5) via multi-platform expansion and OaaS adoption; target cash-flow positive by Month 15–18.

---

## Slide 12 — Go-To-Market & Distribution Strategy

Rather than burning capital on cold outbound alone, KIKI scales through **high-leverage B2B channels**:

1. **Design Partner Cohort (Months 1–3):** Onboard 5–10 UK Shopify + Meta/Google brands on a 60-day pilot to publish verified CAC reduction and LTV-ROAS case studies.
2. **Venture Studio & Portfolio Channel (Months 2–6):** Partner with UK venture studios (e.g., Founders Factory portfolio) and performance agencies using KIKI's **built-in multi-tenant Agency View** — one partnership unlocks 10–30 active ad-spending brands.
3. **Platform Co-Selling & Marketplace (Months 6–12):** Leverage Shopify App Store, HubSpot Marketplace, and UK agency referrals with a 15%–20% partner rev-share.

---

## Slide 13 — Why Founders Factory & Commercialisation Plan

**What is already solved:** Full-stack engineering, AI/ML architecture, UK GDPR compliance framework, and live cloud deployment (`keekii.net`).

**What Founders Factory unlocks:**
1. **Commercial & GTM Acceleration:** Access to enterprise corporate partners, UK D2C/fintech pilot brands, and seasoned GTM/growth operators.
2. **Operational & Leadership Bench:** Support recruiting a UK-based commercial/revenue leader or fractional GTM team while Ariyo leads product & technology.
3. **Institutional Credibility & Seed Readiness:** Structured path from Pre-Seed (£350K SEIS) to a £1.5M UK Seed round backed by verifiable pilot ARR.

---

## Slide 14 — Fundraising & Use of Pre-Seed Capital

**Raising: £350K Pre-Seed (SEIS-Eligible — 50% UK Angel Income Tax Relief)**

| Allocation | Amount | Purpose |
|---|---|---|
| **Commercial & Sales Execution** | £95K | Pilot onboarding, UK D2C/agency GTM, partner channel development |
| **Engineering & ML Calibration** | £90K | Live OAuth certification across platforms, Python ML scaling & tuning |
| **Cloud, AI & Data Infra** | £60K | Azure Container Apps, PostgreSQL, Kafka, Groq & Azure OpenAI capacity |
| **UK Legal, GDPR & Compliance** | £30K | SEIS advance assurance, ICO/GDPR audits, commercial customer contracts |
| **Founder Runway & Reserve** | £75K | 12–15 months focused execution runway + operating buffer |

**12-Month Milestones:** 5–10 live pilot case studies → 15+ paying customers → £200K+ ARR → Seed-ready metrics.

---

## Slide 15 — Contact & Next Steps

**KIKI Agent™ — Autonomous LTV Campaign Execution Platform**  
*Your £149 order becomes a £639 signal.*

| | |
|---|---|
| **Founder** | Ariyo Dolapo |
| **Legal Entity** | STOREGRILL INC LTD (England & Wales) |
| **Live Platform** | https://keekii.net |
| **Deck Status** | Investor & Venture Studio Edition — Q4 2026 |
| **Ask** | £350K Pre-Seed (SEIS) & Founders Factory Commercialisation Partnership |
