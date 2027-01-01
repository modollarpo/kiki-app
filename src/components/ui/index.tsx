"use client";

import React, { useState } from "react";
import { K, PLATFORM_COLORS, textSafe } from "@/lib/kdls";

// ─── Button ───────────────────────────────────────────────
type BtnVariant = "primary"|"secondary"|"ghost"|"danger"|"mint"|"violet"|"gold"|"teal";
type BtnSize    = "xs"|"sm"|"md"|"lg"|"xl";

export function Button({
  children, variant = "primary", size = "md", onClick, icon, disabled, full, loading, className = "", style,
  type = "button", ariaLabel,
}: {
  children?: React.ReactNode; variant?: BtnVariant; size?: BtnSize;
  onClick?: (e: React.MouseEvent) => void; icon?: React.ReactNode; disabled?: boolean;
  full?: boolean; loading?: boolean; className?: string; style?: React.CSSProperties;
  type?: "button" | "submit" | "reset"; ariaLabel?: string;
}) {
  const [hov, setHov] = useState(false);
  const bgMap: Record<BtnVariant, string> = {
    primary:   hov ? K.blue4 : K.blue,
    secondary: hov ? K.g800 : K.g850,
    ghost:     hov ? K.g800 : "transparent",
    danger:    hov ? "#DC2626" : K.danger,
    mint:      hov ? K.mint4 : K.mint,
    violet:    hov ? K.oaas : K.oaas,
    gold:      hov ? `${K.gold}22` : `${K.gold}14`,
    teal:      hov ? `${K.teal}22` : `${K.teal}14`,
  };
  const colorMap: Record<BtnVariant, string> = {
    primary: "white", secondary: K.t1, ghost: K.t2,
    danger: "white", mint: "var(--on-mint)", violet: "white", gold: K.tGold, teal: K.tTeal,
  };
  const borderMap: Record<BtnVariant, string> = {
    primary: "transparent", secondary: K.control, ghost: "transparent",
    danger: "transparent", mint: "transparent", violet: "transparent",
    gold: K.gold, teal: K.teal,
  };
  const padMap: Record<BtnSize, string> = {
    xs: "6px 10px", sm: "8px 14px", md: "9px 16px", lg: "10px 20px", xl: "11px 24px",
  };
  const fsMap: Record<BtnSize, string> = {
    xs: "var(--fs-caption)", sm: "var(--fs-caption)", md: "var(--fs-small)",
    lg: "var(--fs-body)", xl: "var(--fs-body)",
  };

  return (
    <button
      type={type}
      onClick={disabled || loading ? undefined : (e) => onClick?.(e)}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      className={className}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
      aria-disabled={disabled || loading || undefined}
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 44,
        padding: padMap[size], background: bgMap[variant], color: colorMap[variant],
        border: `1px solid ${borderMap[variant]}`, borderRadius: "var(--r-md)",
        fontFamily: K.sans, fontSize: fsMap[size], fontWeight: 600,
        letterSpacing: "-0.005em", lineHeight: 1.2, transition: "background 0.15s, border-color 0.15s, color 0.15s",
        opacity: disabled || loading ? 0.45 : 1,
        width: full ? "100%" : undefined,
        cursor: disabled || loading ? "not-allowed" : "pointer",
        whiteSpace: "nowrap", ...style,
      }}
    >
      {loading ? (
        <span style={{ width: 12, height: 12, border: `2px solid ${colorMap[variant]}30`, borderTopColor: colorMap[variant], borderRadius: "50%", display: "inline-block", animation: "kdls-spin 1s linear infinite" }} />
      ) : icon}
      {children}
    </button>
  );
}

// ─── Badge ────────────────────────────────────────────────
export function Badge({ children, color = K.blue, dot, pulse, style, className = "", ...rest }: {
  children: React.ReactNode; color?: string; dot?: boolean; pulse?: boolean; style?: React.CSSProperties; className?: string;
} & React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={className} {...rest} style={{
      display: "inline-flex", alignItems: "center", gap: 5,
      padding: "2px 8px", background: `${color}18`, color: textSafe(color),
      border: `1px solid ${color}2E`,
      fontFamily: K.sans, fontSize: "var(--fs-micro)", fontWeight: 600,
      letterSpacing: "0.02em", borderRadius: "var(--r-sm)", flexShrink: 0,
      lineHeight: 1.5,
      ...style,
    }}>
      {dot && <span className={pulse ? "animate-kdls-pulse" : ""} style={{ width: 5, height: 5, borderRadius: "50%", background: color, display: "inline-block" }} />}
      {children}
    </span>
  );
}

// ─── StatusBadge ──────────────────────────────────────────
export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; color: string }> = {
    active:    { label: "ACTIVE",    color: K.mint },
    live:      { label: "LIVE",      color: K.mint },
    running:   { label: "RUNNING",   color: K.blue },
    paused:    { label: "PAUSED",    color: K.warn },
    error:     { label: "ERROR",     color: K.danger },
    pending:   { label: "PENDING",   color: K.t3 },
    completed: { label: "DONE",      color: K.pos },
    draft:     { label: "DRAFT",     color: K.t3 },
    degraded:  { label: "DEGRADED",  color: K.warn },
    suspended: { label: "SUSPENDED", color: K.danger },
    healthy:   { label: "HEALTHY",   color: K.mint },
    connected: { label: "CONNECTED", color: K.mint },
    settled:   { label: "SETTLED",   color: K.pos },
  };
  const cfg = map[status] || { label: status.toUpperCase(), color: K.t3 };
  const liveStatuses = ["active", "live", "running", "healthy", "connected"];
  return <Badge color={cfg.color} dot pulse={liveStatuses.includes(status)}>{cfg.label}</Badge>;
}

// ─── Card ─────────────────────────────────────────────────
export function Card({ children, accent, glow, padding = 20, hover, onClick, style, className = "" }: {
  children: React.ReactNode; accent?: string; glow?: string;
  padding?: number; hover?: boolean; onClick?: (e: React.MouseEvent) => void;
  style?: React.CSSProperties; className?: string;
}) {
  const [h, setH] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => hover && setH(true)}
      onMouseLeave={() => setH(false)}
      className={className}
      style={{
        background: h ? K.g850 : K.g900,
        border: `1px solid ${onClick ? (h ? K.blue : K.control) : (h ? K.g700 : K.g800)}`,
        borderRadius: "var(--r-lg)", padding,
        position: "relative", overflow: "hidden",
        transition: "background 0.15s, border-color 0.15s",
        cursor: onClick ? "pointer" : undefined,
        boxShadow: glow ? "0 8px 24px rgba(0,0,0,0.25)" : undefined,
        ...style,
      }}
    >
      {accent && <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 1, background: `linear-gradient(90deg,transparent,${accent}66,transparent)` }} />}
      {children}
    </div>
  );
}

// ─── Input ────────────────────────────────────────────────
export function Input({ placeholder, prefix, suffix, value, onChange, type = "text", mono, error, label, hint, style, className = "", id, ...rest }: {
  placeholder?: string; prefix?: string; suffix?: string;
  value?: string; onChange?: (v: string) => void; type?: string;
  mono?: boolean; error?: string; label?: string; hint?: string;
  style?: React.CSSProperties; className?: string; id?: string;
} & Omit<React.HTMLAttributes<HTMLDivElement>, "onChange">) {
  const [focused, setFocused] = useState(false);
  const autoId = React.useId();
  const inputId = id ?? autoId;
  const errorId = error ? `${inputId}-error` : undefined;
  const hintId = hint && !error ? `${inputId}-hint` : undefined;
  return (
    <div className={className} {...rest} style={style}>
      {label && <label htmlFor={inputId} style={{ display: "block", fontFamily: K.sans, fontSize: "var(--fs-caption)", fontWeight: 500, color: K.t2, marginBottom: 6 }}>{label}</label>}
      <div style={{
        display: "flex", alignItems: "center",
        background: K.g850, borderRadius: "var(--r-md)",
        border: `1px solid ${error ? K.danger : focused ? K.blue : K.control}`,
        boxShadow: focused && !error ? `0 0 0 1px ${K.blue}` : undefined,
        transition: "border-color 0.15s, box-shadow 0.15s",
      }}>
        {prefix && <span style={{ paddingLeft: 12, fontFamily: K.sans, fontSize: "var(--fs-small)", color: K.t3, flexShrink: 0 }}>{prefix}</span>}
        <input
          id={inputId}
          type={type} placeholder={placeholder} value={value}
          onChange={(e) => onChange?.(e.target.value)}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId ?? hintId}
          style={{
            flex: 1, padding: "10px 12px", background: "transparent", border: "none", outline: "none",
            fontFamily: mono ? K.mono : K.sans, fontSize: "var(--fs-small)", color: K.t1,
            letterSpacing: mono ? "-0.01em" : undefined,
          }}
        />
        {suffix && <span style={{ paddingRight: 12, fontFamily: K.sans, fontSize: "var(--fs-small)", color: error ? K.danger : focused ? K.blue4 : K.t3, flexShrink: 0 }}>{suffix}</span>}
      </div>
      {error && <p id={errorId} role="alert" style={{ fontFamily: K.sans, fontSize: "var(--fs-caption)", color: K.tDanger, marginTop: 5 }}>{error}</p>}
      {hint && !error && <p id={hintId} style={{ fontFamily: K.sans, fontSize: "var(--fs-caption)", color: K.t3, marginTop: 5 }}>{hint}</p>}
    </div>
  );
}

// ─── Toggle ───────────────────────────────────────────────
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
      aria-label={label ?? "Progress"}
        onClick={() => onChange(!on)}
        style={{
          width: 38, height: 20, borderRadius: 10,
          background: on ? K.blue : K.control,
          position: "relative", border: "none", cursor: "pointer",
          transition: "background 0.2s",
          flexShrink: 0,
        }}
      >
        <span style={{
          position: "absolute", top: 2, width: 16, height: 16,
          left: on ? 20 : 2, borderRadius: "50%", background: "white",
          transition: "left 0.2s", boxShadow: "0 1px 4px rgba(0,0,0,0.4)",
        }} />
      </button>
      {label && <span style={{ fontFamily: K.sans, fontSize: "var(--fs-small)", color: K.t2 }}>{label}</span>}
    </div>
  );
}

// ─── Divider ──────────────────────────────────────────────
export function Divider({ my = 14 }: { my?: number }) {
  return (
    <div style={{
      height: 1, margin: `${my}px 0`,
      background: `linear-gradient(90deg, transparent, ${K.g700}, transparent)`,
    }} />
  );
}

// ─── ProgressBar ──────────────────────────────────────────
export function ProgressBar({ value, max = 100, color = K.blue, height = 4, glow, label }: {
  value: number; max?: number; color?: string; height?: number; glow?: boolean; label?: string;
}) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
      style={{ background: K.g850, borderRadius: height, overflow: "hidden", height }}
    >
      <div style={{
        width: `${pct}%`, height: "100%", background: textSafe(color),
        borderRadius: height, transition: "width 0.5s",
      }} />
    </div>
  );
}

// ─── Sparkline ────────────────────────────────────────────
export function Sparkline({ data, color = K.blue, width = 80, height = 28 }: {
  data: number[]; color?: string; width?: number; height?: number;
}) {
  if (data.length < 2) return null;
  const mn = Math.min(...data), mx = Math.max(...data), range = mx - mn || 1;
  const pts = data.map((v, i) =>
    `${(i / (data.length - 1)) * width},${height - ((v - mn) / range) * (height - 4) - 2}`
  ).join(" ");
  return (
    <svg width={width} height={height} style={{ flexShrink: 0, overflow: "visible" }}>
      <polyline points={pts} fill="none" stroke={textSafe(color)} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

// ─── PlatformChip ─────────────────────────────────────────
export function PlatformChip({ platform, size = 18 }: { platform: string; size?: number }) {
  const color = PLATFORM_COLORS[platform.toLowerCase()] || K.t3;
  const letter = platform?.[0]?.toUpperCase() || "?";
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      width: size, height: size, borderRadius: 2,
      background: `${color}18`, color,
      fontFamily: K.mono, fontSize: size * 0.45, fontWeight: 700, flexShrink: 0,
    }}>
      {letter}
    </span>
  );
}

// ─── Skeleton ─────────────────────────────────────────────
export function Skeleton({ width = "100%", height = 14 }: { width?: string | number; height?: number }) {
  return (
    <div className="animate-kdls-shimmer" style={{
      width, height, borderRadius: 2,
      background: `linear-gradient(90deg, ${K.g850}, ${K.g800}, ${K.g850})`,
      backgroundSize: "200% 100%",
    }} />
  );
}

// ─── StatCard ─────────────────────────────────────────────
export function StatCard({ label, value, delta, period, accent = K.blue, sparkline, sub, loading }: {
  label: string; value: string; delta?: number; period?: string;
  accent?: string; sparkline?: number[]; sub?: string; loading?: boolean;
}) {
  return (
    <Card accent={accent}>
      <div style={{ marginBottom: 10 }}>
        <p style={{ fontFamily: K.mono, fontSize: "var(--fs-micro)", letterSpacing: "0.18em", color: K.t4, textTransform: "uppercase" }}>{label}</p>
      </div>
      {loading ? (
        <><Skeleton width="45%" height={28} /><div style={{ marginTop: 8 }}><Skeleton width="35%" height={10} /></div></>
      ) : (
        <>
          <span className="mono-value" style={{ fontSize: "var(--fs-h2)", fontWeight: 700, color: K.t1, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</span>
          {sub && <p style={{ fontFamily: K.mono, fontSize: "var(--fs-micro)", color: K.t3, marginTop: 4 }}>{sub}</p>}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 10 }}>
            {delta !== undefined && (
              <span style={{ fontFamily: K.mono, fontSize: "var(--fs-micro)", fontWeight: 700, color: delta >= 0 ? K.mint : K.danger }}>
                {delta >= 0 ? "↑" : "↓"}{Math.abs(delta).toFixed(1)}%
                {period && <span style={{ fontWeight: 400, color: K.t4, fontSize: "var(--fs-micro)" }}> vs {period}</span>}
              </span>
            )}
            {sparkline && <Sparkline data={sparkline} color={accent} />}
          </div>
        </>
      )}
    </Card>
  );
}

// ─── StatRow ──────────────────────────────────────────────
// Compact metric row for sidebars and dense panels. The label/helper text
// stay on the left and the value is always right-aligned so it never stacks
// below the label or gets clipped when the sidebar scrolls.
export function StatRow({ label, value, sub, accent = K.blue, icon, loading, className = "" }: {
  label: string; value: string; sub?: string; accent?: string;
  icon?: React.ReactNode; loading?: boolean; className?: string;
}) {
  return (
    <div
      className={className}
      style={{
        position: "relative", display: "flex", alignItems: "center",
        justifyContent: "space-between", gap: 12, minWidth: 0, flexShrink: 0,
        padding: "12px 14px 12px 16px", background: K.g900,
        border: `1px solid ${K.g800}`, borderRadius: "var(--r-lg)",
        overflow: "hidden", transition: "border-color 0.15s",
      }}
    >
      <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, background: accent }} />
      {icon && (
        <span
          aria-hidden="true"
          style={{
            width: 32, height: 32, flexShrink: 0, borderRadius: "var(--r-md)",
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            background: K.g850, color: textSafe(accent),
            fontSize: "var(--fs-body)", fontWeight: 700,
          }}
        >
          {icon}
        </span>
      )}
      <div style={{ minWidth: 0, flex: 1 }}>
        <p
          style={{
            fontFamily: K.sans, fontSize: "var(--fs-micro)", fontWeight: 600,
            letterSpacing: "0.12em", textTransform: "uppercase", color: K.t3,
            lineHeight: 1.35, overflow: "hidden", textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {label}
        </p>
        {sub && (
          <p
            style={{
              fontFamily: K.sans, fontSize: "var(--fs-micro)", color: K.t4,
              lineHeight: 1.35, marginTop: 2, overflow: "hidden",
              textOverflow: "ellipsis", whiteSpace: "nowrap",
            }}
          >
            {sub}
          </p>
        )}
      </div>
      {loading ? (
        <Skeleton width={56} height={22} />
      ) : (
        <span
          className="mono-value"
          style={{
            fontFamily: K.mono, fontSize: "var(--fs-h3)", fontWeight: 700,
            color: K.t1, fontVariantNumeric: "tabular-nums",
            letterSpacing: "-0.01em", whiteSpace: "nowrap", flexShrink: 0,
          }}
        >
          {value}
        </span>
      )}
    </div>
  );
}

// ─── SectionLabel ─────────────────────────────────────────
export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p style={{ fontFamily: K.mono, fontSize: "var(--fs-micro)", letterSpacing: "0.18em", color: K.t4, textTransform: "uppercase", marginBottom: 10 }}>
      {children}
    </p>
  );
}

// ─── AIThinking ───────────────────────────────────────────
export function AIThinking({ label = "SyncBrain is analyzing...", text }: { label?: string; text?: string }) {
  const message = text ?? label;
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 10,
      padding: "10px 14px", background: `${K.blue}08`,
      border: `1px solid ${K.blue}25`, borderRadius: 2,
    }}>
      <span style={{
        width: 12, height: 12,
        border: `2px solid ${K.blue}30`, borderTopColor: K.blue,
        borderRadius: "50%", display: "inline-block", flexShrink: 0,
        animation: "kdls-spin 1s linear infinite",
      }} />
      <span style={{ fontFamily: K.mono, fontSize: "var(--fs-micro)", color: K.tBlue, fontStyle: "italic" }}>{message}</span>
      <div style={{ display: "flex", gap: 3, marginLeft: "auto" }}>
        {[0, 1, 2].map((i) => (
          <span key={i} className="animate-kdls-pulse" style={{ width: 4, height: 4, borderRadius: "50%", background: K.blue, animationDelay: `${i * 0.2}s` }} />
        ))}
      </div>
    </div>
  );
}

// ─── EmptyState ───────────────────────────────────────────
export function EmptyState({ icon, title, body, cta, onCta, accent = K.t3 }: {
  icon?: string; title: string; body?: string; cta?: string; onCta?: () => void; accent?: string;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "64px 24px", textAlign: "center" }}>
      {icon && (
        <div className="animate-float" style={{ width: 56, height: 56, borderRadius: 2, background: `${accent}14`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-h2)", color: accent, marginBottom: 14 }}>
          {icon}
        </div>
      )}
      <p style={{ fontFamily: K.mono, fontSize: "var(--fs-small)", fontWeight: 700, color: K.t3, marginBottom: body ? 8 : 0 }}>{title}</p>
      {body && <p style={{ fontFamily: K.sans, fontSize: "var(--fs-caption)", color: K.t4, lineHeight: 1.6, maxWidth: 320 }}>{body}</p>}
      {cta && onCta && (
        <div style={{ marginTop: 16 }}>
          <Button variant="secondary" size="sm" onClick={onCta}>{cta}</Button>
        </div>
      )}
    </div>
  );
}

// ─── NotConfigured — backing microservice not deployed ─────
export function NotConfigured({ service, envVar, note, className = "" }: {
  service: string; envVar?: string; note?: string; className?: string;
}) {
  return (
    <Card accent={K.warn} className={className}>
      <div className="flex flex-col items-center text-center py-10 px-4">
        <div className="text-h1 mb-3" style={{ color: K.tWarn }}>⬡</div>
        <h3 className="font-mono font-bold text-lead text-t1 mb-2">{service} service not configured</h3>
        <p className="font-mono text-small text-t3 max-w-md leading-[1.6]">
          {note ?? "This page is connected, but its backing microservice is not deployed in this environment, so no live data is available."}
        </p>
        {envVar && (
          <p className="font-mono text-caption text-t4 mt-4">
            Configure <span style={{ color: K.tWarn }}>{envVar}</span> to enable this feature.
          </p>
        )}
      </div>
    </Card>
  );
}

// ─── ScrollableTable — horizontal scroll with fade indicator ─
export function ScrollableTable({ children, className = "", ariaLabel = "Scrollable table" }: { children: React.ReactNode; className?: string; ariaLabel?: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [canScrollRight, setCanScrollRight] = React.useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setCanScrollRight(el.scrollWidth > el.clientWidth && el.scrollLeft < el.scrollWidth - el.clientWidth - 10);
    check();
    el.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => { el.removeEventListener("scroll", check); window.removeEventListener("resize", check); };
  }, []);

  return (
    <div className={`relative ${className}`}>
      <div
        ref={ref}
        role="region"
        aria-label={ariaLabel}
        tabIndex={0}
        className="overflow-x-auto"
        style={{ scrollbarWidth: "thin", scrollbarColor: `${K.control} transparent` }}
      >
        {children}
      </div>
      {canScrollRight && (
        <div className="absolute top-0 right-0 bottom-0 w-10 pointer-events-none" style={{ background: `linear-gradient(to right, transparent, ${K.g900})` }} />
      )}
    </div>
  );
}

export function UpgradePrompt({
  title = "Upgrade Required",
  description = "This feature is available on Growth plan and above.",
  plan = "growth",
  accent = K.gold,
  className = "",
}: {
  title?: string;
  description?: string;
  plan?: string;
  accent?: string;
  className?: string;
}) {
  return (
    <Card accent={accent} className={className}>
      <div className="flex flex-col items-center text-center py-8 px-4">
        <div className="text-display mb-3">⬡</div>
        <h3 className="font-mono font-bold text-base text-t1 mb-2">{title}</h3>
        <p className="font-mono text-small text-t3 mb-6 max-w-md">{description}</p>
        <a
          href={plan === "enterprise" ? "/contact" : "/dashboard/billing"}
          className="font-mono text-small font-semibold text-white rounded-lg px-6 py-3 transition-colors no-underline inline-block"
          style={{ background: K.blue }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.background = K.blue4; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.background = K.blue; }}
        >
          {plan === "enterprise" ? "Contact Sales" : `Upgrade to ${plan.charAt(0).toUpperCase() + plan.slice(1)}`}
        </a>
      </div>
    </Card>
  );
}
