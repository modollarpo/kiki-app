"use client";
import { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { K } from "@/lib/kdls";
import { Button } from "@/components/ui";
import Image from "next/image";

const NAV_LINKS = [
  { href: "/features", label: "Product" },
  { href: "/pricing", label: "Pricing" },
  { href: "/enterprise", label: "Enterprise" },
  { href: "/docs", label: "Docs" },
  { href: "/blog", label: "Blog" },
];

const FOOTER_COLS = [
  {
    title: "Platform",
    links: [
      { label: "Features", href: "/features" },
      { label: "Pricing", href: "/pricing" },
      { label: "Enterprise", href: "/enterprise" },
      { label: "Security", href: "/security" },
      { label: "Changelog", href: "/changelog" },
      { label: "System Status", href: "/status" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Documentation", href: "/docs" },
      { label: "API Reference", href: "/docs" },
      { label: "Download App", href: "/app-download" },
      { label: "Blog", href: "/blog" },
      { label: "Case Studies", href: "/blog" },
      { label: "About", href: "/about" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About Us", href: "/about" },
      { label: "Careers", href: "/contact" },
      { label: "Contact", href: "/contact" },
      { label: "Partners", href: "/contact" },
      { label: "Digital Handshake", href: "/digital-handshake" },
      { label: "Contracts & Downloads", href: "/contracts" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Cookie Settings", href: "/privacy/consent" },
      { label: "Terms of Service", href: "/terms" },
      { label: "Security", href: "/security" },
      { label: "GDPR / DPA", href: "/digital-handshake" },
      { label: "NDA", href: "/nda" },
      { label: "Sub-Processors", href: "/contracts" },
    ],
  },
];

export function MarketingLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileMenuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mobileMenuOpen]);

  return (
    <div style={{ background: K.void, minHeight: "100dvh", color: K.t1 }}>
      {/* ── NAV ──────────────────────────────────────── */}
      <nav
        style={{
          position: "sticky",
          top: 0,
          zIndex: 100,
          height: 64,
          background: "color-mix(in srgb, var(--void) 82%, transparent)",
          backdropFilter: "blur(14px)",
          WebkitBackdropFilter: "blur(14px)",
          borderBottom: `1px solid ${K.g800}`,
          display: "flex",
          alignItems: "center",
          padding: "0 clamp(16px, 4vw, 48px)",
          justifyContent: "space-between",
        }}
      >
        {/* Logo */}
        <button
          type="button"
          onClick={() => router.push("/")}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            cursor: "pointer",
            flexShrink: 0,
            background: "none",
            border: "none",
            padding: 0,
          }}
          aria-label="KIKI Agent home"
        >
          <Image src="/images/kiki.png" alt="KIKI" width={28} height={28} style={{ borderRadius: 7 }} />
          <span style={{ fontWeight: 600, fontSize: "var(--fs-body)", letterSpacing: "-0.01em", color: K.t1 }}>
            KIKI<span style={{ color: K.tBlue }}>.</span>Agent
          </span>
        </button>

        {/* Desktop links */}
        <div className="nav-links" style={{ display: "flex", gap: 6 }}>
          {NAV_LINKS.map((l) => {
            const active = pathname === l.href || (l.href !== "/" && pathname?.startsWith(l.href + "/"));
            return (
              <a
                key={l.href}
                href={l.href}
                style={{
                  fontSize: "var(--fs-small)",
                  fontWeight: 500,
                  color: active ? K.t1 : K.t3,
                  textDecoration: "none",
                  padding: "8px 12px",
                  borderRadius: "var(--r-md)",
                  background: active ? K.g850 : "transparent",
                  boxShadow: active ? "inset 0 -2px 0 0 var(--blue)" : undefined,
                  transition: "color 0.15s, background 0.15s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.color = K.t1;
                  if (!active) e.currentTarget.style.background = K.g850;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.color = active ? K.t1 : K.t3;
                  if (!active) e.currentTarget.style.background = "transparent";
                }}
              >
                {l.label}
              </a>
            );
          })}
        </div>

        {/* Desktop CTAs */}
        <div className="nav-links" style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <a
            href="/auth/login"
            style={{
              fontSize: "var(--fs-small)",
              fontWeight: 500,
              color: K.t2,
              textDecoration: "none",
              padding: "8px 12px",
              borderRadius: "var(--r-md)",
              transition: "color 0.15s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = K.t1)}
            onMouseLeave={(e) => (e.currentTarget.style.color = K.t2)}
          >
            Sign in
          </a>
          <Button size="sm" onClick={() => router.push("/auth/login")}>Start free</Button>
        </div>

        {/* Mobile hamburger */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileMenuOpen}
          style={{ display: "none", flexDirection: "column", gap: 5, background: "none", border: "none", padding: 10, cursor: "pointer", minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
          className="md-show-flex"
        >
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                width: 20,
                height: 2,
                background: K.t2,
                borderRadius: 1,
                transition: "all 0.25s",
                transform: mobileMenuOpen
                  ? i === 0
                    ? "rotate(45deg) translate(5px,5px)"
                    : i === 2
                      ? "rotate(-45deg) translate(5px,-5px)"
                      : "none"
                  : "none",
                opacity: mobileMenuOpen && i === 1 ? 0 : 1,
              }}
            />
          ))}
        </button>
      </nav>

      {/* Mobile menu drawer */}
      {mobileMenuOpen && (
        <div
          style={{
            position: "fixed",
            top: 64,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 99,
            background: K.void,
            display: "flex",
            flexDirection: "column",
            padding: "24px clamp(16px, 4vw, 48px)",
            overflowY: "auto",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", marginBottom: 24 }}>
            {NAV_LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                style={{
                  fontSize: "var(--fs-lead)",
                  fontWeight: 500,
                  color: K.t1,
                  textDecoration: "none",
                  padding: "16px 0",
                  borderBottom: `1px solid ${K.g800}`,
                }}
              >
                {l.label}
              </a>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 32 }}>
            <Button full size="lg" onClick={() => router.push("/auth/login")}>Start free trial</Button>
            <Button variant="secondary" full size="lg" onClick={() => router.push("/auth/login")}>Sign in</Button>
          </div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            {["Privacy", "Terms", "Security", "Status", "Docs", "Contracts"].map((l) => (
              <a key={l} href={`/${l.toLowerCase()}`} style={{ fontSize: "var(--fs-caption)", color: K.t3, textDecoration: "none" }}>{l}</a>
            ))}
          </div>
        </div>
      )}

      {/* Page content */}
      <main>{children}</main>

      {/* ── FOOTER ───────────────────────────────────── */}
      <footer style={{ borderTop: `1px solid ${K.g800}`, padding: "clamp(48px, 6vw, 72px) clamp(16px, 4vw, 48px) clamp(28px, 4vw, 40px)", background: K.void }}>
        <div style={{ maxWidth: 1120, margin: "0 auto" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "clamp(28px, 4vw, 48px)", marginBottom: "clamp(36px, 5vw, 56px)" }}>
            {/* Brand */}
            <div style={{ minWidth: 200 }}>
              <button
                type="button"
                onClick={() => router.push("/")}
                style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, cursor: "pointer", background: "none", border: "none", padding: 0 }}
              >
                <Image src="/images/kiki.png" alt="KIKI" width={28} height={28} style={{ borderRadius: 7 }} />
                <span style={{ fontWeight: 600, fontSize: "var(--fs-body)", letterSpacing: "-0.01em", color: K.t1 }}>
                  KIKI<span style={{ color: K.tBlue }}>.</span>Agent
                </span>
              </button>
              <p style={{ fontSize: "var(--fs-small)", color: K.t3, lineHeight: 1.65, marginBottom: 16, maxWidth: 280 }}>
                Autonomous LTV campaign execution. Your ad platforms learn from real customer value.
              </p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {["SOC 2 in progress", "GDPR", "CCPA"].map((b) => (
                  <span key={b} style={{ fontSize: "var(--fs-micro)", color: K.t3, background: K.g900, border: `1px solid ${K.g800}`, borderRadius: "var(--r-sm)", padding: "3px 8px" }}>{b}</span>
                ))}
              </div>
            </div>

            {/* Link columns */}
            {FOOTER_COLS.map((col) => (
              <div key={col.title}>
                <p style={{ fontSize: "var(--fs-caption)", fontWeight: 600, color: K.t1, marginBottom: 16 }}>{col.title}</p>
                {col.links.map((l) => (
                  <a
                    key={l.label}
                    href={l.href}
                    style={{ display: "block", fontSize: "var(--fs-small)", color: K.t3, textDecoration: "none", marginBottom: 10, transition: "color 0.15s" }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = K.t1)}
                    onMouseLeave={(e) => (e.currentTarget.style.color = K.t3)}
                  >
                    {l.label}
                  </a>
                ))}
              </div>
            ))}
          </div>

          {/* Download CTAs */}
          <div style={{ borderTop: `1px solid ${K.g800}`, paddingTop: 24, marginBottom: 24, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={{ fontSize: "var(--fs-caption)", color: K.t3, marginRight: 4 }}>Download the app</span>
              {[{ l: "iOS", h: "/app-download" }, { l: "Android", h: "/app-download" }, { l: "Install PWA", h: "/app-download" }].map((a) => (
                <a
                  key={a.l}
                  href={a.h}
                  style={{ fontSize: "var(--fs-caption)", color: K.t2, textDecoration: "none", background: K.g900, border: `1px solid ${K.control}`, padding: "6px 12px", borderRadius: "var(--r-sm)", transition: "border-color 0.15s, color 0.15s" }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = K.blue4; e.currentTarget.style.color = K.t1; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = K.control; e.currentTarget.style.color = K.t2; }}
                >
                  {a.l}
                </a>
              ))}
            </div>
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
              {[{ l: "System Status", h: "/status", c: K.tMint }, { l: "Developer Docs", h: "/docs", c: K.tBlue }, { l: "Contact Sales", h: "/contact", c: K.t3 }].map((l) => (
                <a
                  key={l.l}
                  href={l.h}
                  style={{ fontSize: "var(--fs-small)", color: l.c, textDecoration: "none" }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = K.t1)}
                  onMouseLeave={(e) => (e.currentTarget.style.color = l.c)}
                >
                  {l.l}
                </a>
              ))}
            </div>
          </div>

          {/* Bottom bar */}
          <div style={{ borderTop: `1px solid ${K.g800}`, paddingTop: 24, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <span style={{ fontSize: "var(--fs-caption)", color: K.t3, lineHeight: 1.7 }}>
              KIKI Agent™ · STOREGRILL INC LTD<br />Registered in England &amp; Wales · © 2026 All Rights Reserved
            </span>
            <span style={{ fontSize: "var(--fs-caption)", color: K.t4 }}>v2.4.0</span>
          </div>
        </div>
      </footer>

      {/* Mobile hamburger show helper */}
      <style>{`
        @media(max-width:768px){
          .nav-links{display:none!important}
          .md-show-flex{display:flex!important}
        }
        @media(min-width:769px){.md-show-flex{display:none!important}}
      `}</style>
    </div>
  );
}
