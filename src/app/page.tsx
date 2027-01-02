"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { MarketingLayout } from "@/components/layout/MarketingLayout";
import { K, textSafe as asText } from "@/lib/kdls";
import { Button, Badge } from "@/components/ui";

const TERMINAL = [
  { ts: "09:41:07.001", svc: "capi-gateway", lvl: "INFO", color: K.tBlue, txt: "POST /v1/events event=purchase platform=meta ip=157.240.x.x" },
  { ts: "09:41:07.019", svc: "fraud-detect", lvl: "PASS", color: K.tMint, txt: "score=0.04 verdict=CLEAN signals=[ip,fingerprint,velocity]" },
  { ts: "09:41:07.022", svc: "consent-svc", lvl: "INFO", color: K.t3, txt: "advertising=true jurisdiction=GDPR lawful_basis=consent" },
  { ts: "09:41:07.038", svc: "ltv-model-v5", lvl: "PRED", color: K.tGold, txt: "order=$149.00 -> ltv_90d=$639.20 confidence=0.94" },
  { ts: "09:41:07.041", svc: "enrichment-svc", lvl: "ENRICH", color: K.tMint, special: true },
  { ts: "09:41:07.382", svc: "capi-router", lvl: "SEND", color: K.tMint, txt: "meta=ok(41ms) google=ok(38ms) tiktok=ok(52ms) linkedin=ok(44ms)" },
  { ts: "09:41:07.390", svc: "attribution", lvl: "ATTR", color: K.tOaas, txt: "campaign=Q4-Fitness revenue=$639.20 signal_id=sig_a3x9" },
  { ts: "09:41:07.391", svc: "syncbrain", lvl: "ROUTE", color: K.tGreen, txt: "bid_adjust: model=gpt-4o confidence=0.94 latency=12ms" },
];

const PLATFORMS = ["Meta", "Google", "TikTok", "LinkedIn", "Snapchat", "Pinterest", "Amazon", "CTV"];
const PLATFORM_COLORS: Record<string, string> = {
  Meta: "#1877F2", Google: "#4285F4", TikTok: "#FF0050", LinkedIn: "#0A66C2",
  Snapchat: "#FFFC00", Pinterest: "#E60023", Amazon: "#FF9900", CTV: "#007AFF",
};

const FEATURES = [
  {
    n: "01", tag: "ENRICHMENT ENGINE", icon: "◎", accent: K.mint,
    title: "Your $149 order\nbecomes a $640 signal.",
    body: "Every conversion intercepted server-side. ML predicts 90-day LTV in under 50ms. All connected platforms receive the enriched value — not the raw order.",
    proof: [{ v: "28", l: "signal features" }, { v: "<50ms", l: "prediction" }, { v: "<100ms", l: "delivery P99" }],
    href: "/features/ltv-enrichment",
  },
  {
    n: "02", tag: "SYNCBRAIN™", icon: "⬡", accent: K.green,
    title: "Four AI models.\nOne routing brain.",
    body: "GPT-4o for decisions. GPT-4o-mini for classification. Llama 3.1 via Groq for speed. SyncBrain picks the cheapest model that meets the quality bar, in 12ms.",
    proof: [{ v: "4", l: "AI models" }, { v: "12ms", l: "routing latency" }, { v: "cost-aware", l: "model selection" }],
    href: "/features/syncbrain",
  },
  {
    n: "03", tag: "AUTONOMOUS AGENTS", icon: "⚡", accent: K.blue,
    title: "Bidding decisions.\nAll day. Every day.",
    body: "Six specialized agents — Bidding, Creative, Smart Pacing, Signals, OaaS, SyncBrain — execute within your guardrails and log every action.",
    proof: [{ v: "6", l: "AI agents" }, { v: "24/7", l: "autonomous" }, { v: "0h", l: "manual bidding" }],
    href: "/features/ai-agents",
  },
  {
    n: "04", tag: "FRAUD & IVT", icon: "⬗", accent: K.danger,
    title: "Bot traffic poisons\nyour LTV model.",
    body: "IVT contaminates your training data — your model learns to find bots. Keekii blocks fraud before enrichment using IP reputation, fingerprint, and velocity rules.",
    proof: [{ v: "3", l: "detection layers" }, { v: "IPQS", l: "reputation feed" }, { v: "pre-ingest", l: "blocking" }],
    href: "/features/fraud-ivt",
  },
];

const HOW = [
  { s: "01", t: "Connect", c: K.teal, b: "15-minute CAPI or pixel integration with any stack." },
  { s: "02", t: "Intercept", c: K.blue, b: "Every conversion caught server-side before platform delivery." },
  { s: "03", t: "Enrich", c: K.gold, b: "ML model predicts 90-day LTV in under 50ms. Fraud checked. Consent validated." },
  { s: "04", t: "Deliver", c: K.mint, b: "Enriched signal sent to all connected platforms simultaneously." },
  { s: "05", t: "Optimize", c: K.oaas, b: "AI agents adjust bids, budgets, and creatives — autonomously." },
];

const PROOF = [
  { co: "LTV PREDICTION", stat: "90d", sub: "Predicted customer lifetime value horizon", accent: K.mint },
  { co: "CROSS-PLATFORM", stat: "8", sub: "Ad platforms with native OAuth + CAPI", accent: K.blue },
  { co: "SIGNAL FEATURES", stat: "28", sub: "Feature vector per conversion event", accent: K.gold },
  { co: "AI AGENTS", stat: "6", sub: "Autonomous agents optimizing 24/7", accent: K.oaas },
];

const COMPARE = [
  { f: "LTV signal enrichment before platform delivery", k: true, m: false, b: false },
  { f: "Autonomous 24/7 bid management", k: true, m: false, b: false },
  { f: "Real-time fraud & IVT blocking", k: true, m: false, b: "partial" },
  { f: "Multi-model AI routing (SyncBrain)", k: true, m: false, b: false },
  { f: "Data-driven attribution modeling", k: true, m: true, b: "partial" },
  { f: "Marketing Mix Modelling (MMM)", k: true, m: false, b: false },
  { f: "Virtual card per-campaign spend control", k: true, m: false, b: false },
  { f: "Immutable tamper-evident audit log", k: true, m: false, b: false },
];

const PLANS = [
  { name: "Starter", price: 690, desc: "Individuals & lean teams", cta: "Start free", hot: false },
  { name: "Growth", price: 2000, desc: "Scaling media teams", cta: "Start free", hot: true },
  { name: "Enterprise", price: null, desc: "Custom infrastructure", cta: "Talk to sales", hot: false },
];

const SECTION = "px-[clamp(16px,4vw,48px)]";

export default function HomePage() {
  const router = useRouter();
  const [termIdx, setTermIdx] = useState(0);
  const [annual, setAnnual] = useState(true);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 60);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const iv = setInterval(() => setTermIdx((i) => (i < TERMINAL.length ? i + 1 : i)), 430);
    return () => clearInterval(iv);
  }, []);

  const Check = ({ v }: { v: boolean | string }) => (
    <div className="text-center">
      {v === true ? (
        <span className="text-kmint text-small font-semibold">✓</span>
      ) : v === "partial" ? (
        <span className="text-micro text-kwarn font-medium">Partial</span>
      ) : (
        <span className="text-t4 text-small">—</span>
      )}
    </div>
  );

  return (
    <MarketingLayout>
      {/* ── HERO ─────────────────────────────────────── */}
      <section
        className={`relative overflow-hidden ${SECTION}`}
        style={{
          background: K.void,
          paddingTop: "clamp(64px,10vw,112px)",
          paddingBottom: "clamp(48px,7vw,88px)",
        }}
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.022) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.022) 1px,transparent 1px)",
            backgroundSize: "64px 64px",
            WebkitMaskImage: "radial-gradient(ellipse 80% 60% at 50% 0%, black 0%, transparent 80%)",
            maskImage: "radial-gradient(ellipse 80% 60% at 50% 0%, black 0%, transparent 80%)",
          }}
        />
        <div
          className="absolute pointer-events-none"
          style={{
            width: 900, height: 480, top: -160, left: "50%", transform: "translateX(-50%)",
            background: "radial-gradient(ellipse, rgba(37,99,235,0.12) 0%, transparent 65%)",
            filter: "blur(70px)",
          }}
        />

        <div
          className="relative z-[1] text-center max-w-[900px] mx-auto"
          style={{
            opacity: visible ? 1 : 0,
            transform: visible ? "translateY(0)" : "translateY(16px)",
            transition: "opacity 0.7s ease, transform 0.7s cubic-bezier(0.16,1,0.3,1)",
          }}
        >
          <div
            className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full px-4 py-[7px] mb-8 max-w-full"
            style={{ background: K.g900, border: `1px solid ${K.g800}` }}
          >
            <span className="shrink-0" style={{ width: 6, height: 6, borderRadius: "50%", background: K.mint, display: "inline-block" }} />
            <span className="text-caption text-t2 font-medium">
              Autonomous LTV campaign execution
            </span>
            <span className="text-caption hidden sm:inline" style={{ color: K.g600 }}>·</span>
            <span className="text-caption text-t4 hidden sm:inline">GDPR &amp; CCPA</span>
          </div>

          <h1 className="font-semibold text-[clamp(34px,6.2vw,68px)] leading-[1.05] tracking-[-0.04em] text-t1 mb-6 break-words">
            Your ad platforms are learning
            <br className="hidden sm:block" />{" "}
            <span style={{ color: K.t3 }}>from the</span> <span style={{ color: K.tBlue }}>wrong signal.</span>
          </h1>

          <p className="max-w-[620px] mx-auto mb-9 text-t3 leading-[1.75] text-[clamp(15px,1.6vw,17px)]">
            Keekii intercepts every conversion, predicts 90-day customer LTV with ML, and feeds enriched signals to Meta, Google, TikTok, and 5 other ad platforms —{" "}
            <span className="text-t2">before they see the raw order value.</span>
          </p>

          <div className="flex flex-wrap justify-center gap-3 mb-5">
            <Button size="lg" onClick={() => router.push("/auth/login")}>Start free trial</Button>
            <Button variant="secondary" size="lg" onClick={() => router.push("/demo")}>Watch 3-min demo</Button>
          </div>
          <p className="text-caption text-t4">
            No credit card &nbsp;·&nbsp; 14-day trial &nbsp;·&nbsp; SOC 2 in progress &nbsp;·&nbsp; GDPR &amp; CCPA
          </p>
        </div>

        {/* ── TERMINAL ─────────────────────────────────── */}
        <div
          className="relative z-[1] mt-[clamp(40px,6vw,64px)] w-full max-w-[940px] mx-auto rounded-xl overflow-hidden"
          style={{
            background: K.g950,
            border: `1px solid ${K.g800}`,
            boxShadow: "0 24px 64px rgba(0,0,0,0.45)",
          }}
        >
          <div className="flex items-center gap-3 px-4 py-3" style={{ background: K.g900, borderBottom: `1px solid ${K.g800}` }}>
            <div className="flex gap-1.5">
              {[K.g600, K.g600, K.g600].map((c, i) => (
                <div key={i} style={{ width: 10, height: 10, borderRadius: "50%", background: c, opacity: 0.7 }} />
              ))}
            </div>
            <span className="flex-1 text-center text-caption text-t4 truncate">
              kiki-capi-gateway<span className="hidden sm:inline"> · sample event stream</span>
            </span>
            <div className="flex items-center gap-[6px]">
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: K.mint, display: "inline-block" }} />
              <span className="text-caption text-t4">illustrative</span>
            </div>
          </div>
          <div className="grid grid-cols-[64px_92px_56px_1fr] md:grid-cols-[104px_132px_68px_1fr] px-4 pt-2 pb-1.5" style={{ background: K.g950, borderBottom: `1px solid ${K.g800}` }}>
            {["TIMESTAMP", "SERVICE", "LEVEL", "OUTPUT"].map((h) => (
              <span key={h} className="text-micro tracking-[0.08em] text-t4">{h}</span>
            ))}
          </div>
          <div
            role="region"
            aria-label="Live signal terminal output"
            tabIndex={0}
            className="px-4 pt-4 pb-5 min-h-[196px] overflow-x-auto"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {TERMINAL.slice(0, termIdx).map((line, i) => (
              <div key={i} className="grid grid-cols-[64px_92px_56px_1fr] md:grid-cols-[104px_132px_68px_1fr] items-baseline" style={{ lineHeight: 1.95 }}>
                <span className="text-caption text-t4">{line.ts}</span>
                <span className="text-caption text-t3 truncate">{line.svc}</span>
                <span className="text-micro font-semibold" style={{ color: line.color }}>{line.lvl}</span>
                {line.special ? (
                  <span className="text-caption">
                    <span className="text-t3">order=149.00</span>
                    <span className="text-t4"> → </span>
                    <span className="font-semibold" style={{ color: K.tMint }}>ltv_signal=639.20</span>
                    <span className="text-t4">{"  "}</span>
                    <span style={{ color: K.tGold }}>confidence=0.94</span>
                  </span>
                ) : (
                  <span className="text-caption" style={{ color: i === 3 ? K.tGold : K.t3 }}>{line.txt}</span>
                )}
              </div>
            ))}
            {termIdx >= TERMINAL.length && (
              <span className="animate-kdls-pulse font-semibold" style={{ color: K.tBlue }}>▋</span>
            )}
          </div>
        </div>

        {/* Stats bar */}
        <div className="relative z-[1] w-full max-w-[940px] mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px overflow-hidden rounded-xl mt-4" style={{ background: K.g800, border: `1px solid ${K.g800}` }}>
          {[["8", "PLATFORMS"], ["28", "SIGNAL FEATURES"], ["6", "AI AGENTS"], ["4", "LTV TIERS"], ["<100ms", "ENRICHMENT P99"]].map(([v, l]) => (
            <div key={l} className="py-5 px-4 text-center" style={{ background: K.g900 }}>
              <div className="text-h2 font-semibold text-t1 tracking-[-0.02em]">{v}</div>
              <div className="text-micro tracking-[0.08em] text-t4 mt-1.5">{l}</div>
            </div>
          ))}
        </div>

        {/* Platform chips */}
        <div className="relative z-[1] mt-[clamp(32px,5vw,48px)] w-full max-w-[940px] mx-auto text-center">
          <p className="text-caption text-t4 mb-4">Enriches signals across 8 ad platforms</p>
          <div className="flex gap-2 flex-wrap justify-center">
            {PLATFORMS.map((p) => {
              const c = PLATFORM_COLORS[p] || K.t3;
              return (
                <div
                  key={p}
                  className="flex items-center gap-2 py-[7px] px-3.5 rounded-lg transition-colors duration-150"
                  style={{ background: K.g900, border: `1px solid ${K.g800}` }}
                >
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: c, display: "inline-block" }} />
                  <span className="text-caption text-t2">{p}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ───────────────────────────────── */}
      <section className={`marketing-section ${SECTION}`} style={{ borderTop: `1px solid ${K.g800}`, background: K.void, paddingTop: "clamp(64px,8vw,96px)", paddingBottom: "clamp(64px,8vw,96px)" }}>
        <div className="max-w-[1060px] mx-auto">
          <div className="text-center mb-12">
            <p className="text-caption tracking-[0.08em] text-t4 mb-3">HOW IT WORKS</p>
            <h2 className="font-semibold text-[clamp(26px,3.6vw,40px)] text-t1 tracking-[-0.03em] leading-[1.15]">
              From conversion to enriched signal in under 100ms.
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {HOW.map((step) => (
              <div key={step.s} className="rounded-xl p-5" style={{ background: K.g900, border: `1px solid ${K.g800}` }}>
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center mb-4 text-caption font-semibold"
                  style={{ background: `${step.c}14`, color: asText(step.c), border: `1px solid ${step.c}26` }}
                >
                  {step.s}
                </div>
                <p className="text-body font-semibold text-t1 mb-2">{step.t}</p>
                <p className="text-caption text-t3 leading-[1.65]">{step.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FEATURES GRID ──────────────────────────────── */}
      <section className={`marketing-section ${SECTION}`} style={{ borderTop: `1px solid ${K.g800}`, background: K.void, paddingTop: "clamp(64px,8vw,96px)", paddingBottom: "clamp(64px,8vw,96px)" }}>
        <div className="max-w-[1060px] mx-auto">
          <div className="text-center mb-12">
            <p className="text-caption tracking-[0.08em] text-t4 mb-3">THE PLATFORM</p>
            <h2 className="font-semibold text-[clamp(26px,3.6vw,40px)] text-t1 tracking-[-0.03em] mb-3 leading-[1.15]">
              Every tool your media team needs.
            </h2>
            <p className="text-small text-t3">
              <a href="/features" className="no-underline hover:underline" style={{ color: K.tBlue }}>View all 25 features →</a>
            </p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {FEATURES.map((f) => (
              <div key={f.n} className="p-7 sm:p-8 rounded-xl transition-colors duration-150" style={{ background: K.g900, border: `1px solid ${K.g800}` }}>
                <div className="flex items-center gap-3 mb-5">
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-base shrink-0"
                    style={{ background: `${f.accent}14`, color: asText(f.accent), border: `1px solid ${f.accent}26` }}
                  >
                    {f.icon}
                  </div>
                  <p className="text-caption text-t4">
                    {f.n} <span className="mx-1">·</span> <span style={{ color: asText(f.accent) }}>{f.tag}</span>
                  </p>
                </div>
                <h3 className="font-semibold text-h3 text-t1 mb-3 leading-[1.3] tracking-[-0.015em] whitespace-pre-line">{f.title}</h3>
                <p className="text-small text-t3 leading-[1.7] mb-6">{f.body}</p>
                <div className="grid grid-cols-3 gap-px rounded-lg overflow-hidden mb-6" style={{ background: K.g800, border: `1px solid ${K.g800}` }}>
                  {f.proof.map((p) => (
                    <div key={p.l} className="py-3 px-2 text-center" style={{ background: K.g950 }}>
                      <p className="text-small font-semibold" style={{ color: asText(f.accent) }}>{p.v}</p>
                      <p className="text-micro text-t4 mt-0.5">{p.l}</p>
                    </div>
                  ))}
                </div>
                <Button variant="secondary" size="sm" onClick={() => router.push(f.href)}>
                  Learn more →
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── SOCIAL PROOF ───────────────────────────────── */}
      <section className={`marketing-section ${SECTION}`} style={{ borderTop: `1px solid ${K.g800}`, background: K.void, paddingTop: "clamp(64px,8vw,96px)", paddingBottom: "clamp(64px,8vw,96px)" }}>
        <div className="max-w-[1060px] mx-auto">
          <div className="text-center mb-12">
            <p className="text-caption tracking-[0.08em] text-t4 mb-3">RESULTS</p>
            <h2 className="font-semibold text-[clamp(26px,3.6vw,40px)] text-t1 tracking-[-0.03em] leading-[1.15]">
              Measured in revenue. Not vanity metrics.
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PROOF.map((p) => (
              <div key={p.co} className="p-6 rounded-xl text-center" style={{ background: K.g900, border: `1px solid ${K.g800}` }}>
                <p className="text-micro tracking-[0.08em] text-t4 mb-4">{p.co}</p>
                <p className="text-[clamp(30px,4vw,40px)] font-semibold tracking-[-0.03em] leading-none mb-3" style={{ color: asText(p.accent) }}>{p.stat}</p>
                <p className="text-caption text-t3 leading-[1.55]">{p.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── VS COMPARISON ──────────────────────────────── */}
      <section className={`marketing-section ${SECTION}`} style={{ borderTop: `1px solid ${K.g800}`, background: K.void, paddingTop: "clamp(56px,7vw,88px)", paddingBottom: "clamp(56px,7vw,88px)" }}>
        <div className="max-w-[900px] mx-auto">
          <div className="text-center mb-10">
            <p className="text-caption tracking-[0.08em] text-t4 mb-3">WHY KEEKII</p>
            <h2 className="font-semibold text-[clamp(24px,3.4vw,36px)] text-t1 tracking-[-0.03em] leading-[1.15]">
              What you get vs. the alternatives.
            </h2>
          </div>
          <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${K.g800}` }}>
            <div role="region" aria-label="Keekii vs alternatives comparison" tabIndex={0} className="overflow-x-auto">
              <div className="min-w-[600px]">
                <div className="grid grid-cols-[1fr_96px_112px_96px]" style={{ background: K.g950 }}>
                  <div className="py-3.5 px-5"><span className="text-caption text-t4">Capability</span></div>
                  {[{ l: "Keekii", c: K.tBlue }, { l: "Manual", c: K.t4 }, { l: "Basic tools", c: K.t4 }].map((h) => (
                    <div key={h.l} className="py-3.5 px-3 text-center" style={{ borderLeft: `1px solid ${K.g800}` }}>
                      <span className="text-caption font-medium" style={{ color: h.c }}>{h.l}</span>
                    </div>
                  ))}
                </div>
                {COMPARE.map((row, i) => (
                  <div key={i} className="grid grid-cols-[1fr_96px_112px_96px]" style={{ background: K.g900, borderTop: `1px solid ${K.g800}` }}>
                    <div className="py-3.5 px-5 flex items-center gap-2.5">
                      <span className="text-kmint text-caption shrink-0">✓</span>
                      <span className="text-caption text-t2">{row.f}</span>
                    </div>
                    {[row.k, row.m, row.b].map((v, j) => (
                      <div key={j} className="py-3.5 px-3 flex items-center justify-center" style={{ borderLeft: `1px solid ${K.g800}` }}>
                        <Check v={v} />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── PRICING PREVIEW ────────────────────────────── */}
      <section className={`marketing-section ${SECTION}`} style={{ borderTop: `1px solid ${K.g800}`, background: K.void, paddingTop: "clamp(56px,7vw,88px)", paddingBottom: "clamp(56px,7vw,88px)" }}>
        <div className="max-w-[1000px] mx-auto">
          <div className="text-center mb-10">
            <p className="text-caption tracking-[0.08em] text-t4 mb-3">PRICING</p>
            <h2 className="font-semibold text-[clamp(24px,3.4vw,36px)] text-t1 tracking-[-0.03em] mb-6 leading-[1.15]">
              Simple, transparent pricing.
            </h2>
            <div className="inline-flex gap-1 rounded-lg p-1" style={{ background: K.g900, border: `1px solid ${K.control}` }}>
              {["Annual (save 20%)", "Monthly"].map((l, i) => {
                const active = annual === (i === 0);
                return (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setAnnual(i === 0)}
                    className="rounded-md text-caption font-medium transition-colors"
                    style={{
                      padding: "8px 14px",
                      minHeight: 36,
                      background: active ? K.blue : "transparent",
                      color: active ? "#FFFFFF" : K.t3,
                      border: "none",
                      cursor: "pointer",
                    }}
                  >
                    {l}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            {PLANS.map((p) => (
              <div
                key={p.name}
                className="rounded-xl p-7 relative flex flex-col"
                style={{
                  background: K.g900,
                  border: `1px solid ${p.hot ? K.blue : K.g800}`,
                  boxShadow: p.hot ? `0 0 0 1px ${K.blue}40` : undefined,
                }}
              >
                {p.hot && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge color={K.blue}>MOST POPULAR</Badge>
                  </div>
                )}
                <p className="font-semibold text-lead text-t1 mb-1">{p.name}</p>
                <p className="text-caption text-t3 mb-6">{p.desc}</p>
                {p.price !== null ? (
                  <div className="mb-6">
                    <span className="font-semibold text-[clamp(28px,3.4vw,36px)] tracking-[-0.02em] text-t1">
                      ${annual ? Math.round(p.price * 0.8).toLocaleString() : p.price.toLocaleString()}
                    </span>
                    <span className="text-small text-t3">/mo</span>
                    {annual && (
                      <p className="text-caption text-kmint mt-1">
                        Billed annually · save ${(p.price * 0.2 * 12).toLocaleString()}/yr
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="font-semibold text-h1 text-kgold mb-6">Custom</p>
                )}
                <Button variant={p.hot ? "primary" : "secondary"} size="md" full className="mt-auto" onClick={() => router.push(p.price === null ? "/contact" : "/auth/login")}>
                  {p.cta} →
                </Button>
              </div>
            ))}
          </div>
          <p className="text-center text-caption text-t4">
            All plans include signal enrichment, fraud protection, and a 14-day free trial.{" "}
            <a href="/pricing" className="underline" style={{ color: K.tBlue }}>See full comparison →</a>
          </p>
        </div>
      </section>

      {/* ── FINAL CTA ──────────────────────────────────── */}
      <section className={`marketing-hero ${SECTION} text-center relative overflow-hidden`} style={{ borderTop: `1px solid ${K.g800}`, background: K.void, paddingTop: "clamp(72px,10vw,112px)", paddingBottom: "clamp(72px,10vw,112px)" }}>
        <div className="relative z-[1] max-w-[680px] mx-auto">
          <p className="text-caption tracking-[0.08em] text-t4 mb-4">GET STARTED IN UNDER 10 MINUTES</p>
          <h2 className="font-semibold text-[clamp(28px,5vw,50px)] text-t1 mb-5 tracking-[-0.035em] leading-[1.08] break-words">
            Your campaigns are teaching platforms the <span style={{ color: K.tBlue }}>wrong lesson.</span>
          </h2>
          <p className="text-body text-t3 leading-[1.7] max-w-[500px] mx-auto mb-9">
            Connect your first ad account in 15 minutes. Keekii starts enriching every conversion immediately.
          </p>
          <div className="flex gap-3 justify-center flex-wrap mb-8">
            <Button size="lg" onClick={() => router.push("/auth/login")}>Start free — no credit card</Button>
            <Button variant="secondary" size="lg" onClick={() => router.push("/contact")}>Book enterprise demo</Button>
          </div>
          <div className="flex gap-x-6 gap-y-2 justify-center flex-wrap">
            {["SOC 2 in progress", "GDPR & CCPA", "14-day free trial", "No credit card"].map((t) => (
              <div key={t} className="flex items-center gap-1.5">
                <span className="text-kmint text-caption">✓</span>
                <span className="text-caption text-t3">{t}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </MarketingLayout>
  );
}
