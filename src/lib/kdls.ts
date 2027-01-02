// ============================================================
// Keekii Design Language System (KDLS) — Theme-Aware Token Library
// All tokens resolve to CSS variables, enabling light/dark toggle.
// ============================================================

export const K = {
  // Substrate (surface colors)
  void: "var(--void)", g950: "var(--g950)", g900: "var(--g900)", g850: "var(--g850)",
  g800: "var(--g800)", g750: "var(--g750)", g700: "var(--g700)", g600: "var(--g600)",
  // Control boundary (WCAG 2.1 SC 1.4.11 non-text contrast, >=3:1 on all surfaces)
  control: "var(--control)", controlMuted: "var(--control-muted)",
  // Text (WCAG AA compliant in both themes)
  t1: "var(--t1)", t2: "var(--t2)", t3: "var(--t3)", t4: "var(--t4)",
  // Brand
  blue: "var(--blue)", blue4: "var(--blue4)", blueD: "var(--blue-d)", blueT: "var(--blueT)",
  mint: "var(--mint)", mint4: "var(--mint4)", mintD: "var(--mint-d)", mintT: "var(--mintT)",
  gold: "var(--gold)", goldD: "var(--gold-d)", goldT: "var(--goldT)",
  oaas: "var(--oaas)", oaasD: "var(--oaas-d)", oaasT: "var(--oaasT)",
  indigo: "var(--indigo)", indigoD: "var(--indigo-d)",
  crm: "var(--crm)", crmD: "var(--crm-d)", crmT: "var(--crmT)",
  teal: "var(--teal)", tealD: "var(--teal-d)", tealT: "var(--tealT)",
  green: "var(--green)", greenD: "var(--green-d)", greenT: "var(--greenT)",
  pos: "var(--pos)", posD: "var(--posD)",
  warn: "var(--warn)", warnD: "var(--warn-d)", warnT: "var(--warnT)",
  danger: "var(--danger)", dangerD: "var(--danger-d)", dangerT: "var(--dangerT)",
  pink: "var(--pink)", pinkD: "var(--pink-d)", pinkT: "var(--pinkT)",
  // Accent-as-TEXT (contrast-safe >= 4.5:1 on every surface, both themes).
  // Use these for accent-coloured TEXT; use the plain tokens above for fills.
  tBlue: "var(--t-blue)", tMint: "var(--t-mint)", tGold: "var(--t-gold)",
  tOaas: "var(--t-oaas)", tTeal: "var(--t-teal)", tGreen: "var(--t-green)",
  tDanger: "var(--t-danger)", tWarn: "var(--t-warn)", tPink: "var(--t-pink)",
  tCrm: "var(--t-crm)", tIndigo: "var(--t-indigo)", tPos: "var(--t-pos)",
  // Fixed text for always-dark surfaces (do not flip with theme)
  tDark1: "var(--t-dark-1)", tDark2: "var(--t-dark-2)", tDark3: "var(--t-dark-3)", tDark4: "var(--t-dark-4)",
  // Card / surface tokens
  cardBg: "var(--card-bg)", cardBorder: "var(--card-border)", cardHover: "var(--card-hover)",
  inputBg: "var(--input-bg)", inputBorder: "var(--input-border)",
  tooltipBg: "var(--tooltip-bg)", tooltipBorder: "var(--tooltip-border)",
  // Typography — single enterprise sans (Inter). `mono` alias kept for compatibility.
  mono: "var(--font-sans)",
  sans: "var(--font-sans)",
  // Radii
  rSm: "var(--r-sm)", rMd: "var(--r-md)", rLg: "var(--r-lg)", rXl: "var(--r-xl)",
} as const;

// Maps a brand accent token to its contrast-safe TEXT counterpart.
// Use when the same accent value drives both a fill and a foreground:
// keep the original for `background`/`border`, wrap the text colour in
// `textSafe(...)`. Unknown values pass through untouched.
const TEXT_SAFE_MAP: Record<string, string> = {
  [K.blue]: K.tBlue, [K.blue4]: K.tBlue, [K.mint]: K.tMint, [K.mint4]: K.tMint,
  [K.gold]: K.tGold, [K.oaas]: K.tOaas, [K.teal]: K.tTeal, [K.green]: K.tGreen,
  [K.danger]: K.tDanger, [K.warn]: K.tWarn, [K.pink]: K.tPink, [K.crm]: K.tCrm,
  [K.indigo]: K.tIndigo, [K.pos]: K.tPos,
  // Legacy raw-hex brand values stored in seed/demo data.
  "#005CFF": K.tBlue, "#00D4AA": K.tTeal, "#31F3C3": K.tMint,
  "#8B5CF6": K.tOaas, "#EF4444": K.tDanger, "#F59E0B": K.tGold,
};
export const textSafe = (c: string): string =>
  TEXT_SAFE_MAP[c] ?? TEXT_SAFE_MAP[c.toUpperCase()] ?? c;

// Static brand colors (don't change with theme — used for badges, charts)
export const BRAND_COLORS = {
  blue: "#2563EB", blue4: "#3B82F6", mint: "#10B981", mint4: "#34D399",
  gold: "#F59E0B", oaas: "#8B5CF6", teal: "#14B8A6", green: "#22C55E",
  danger: "#EF4444", warn: "#F59E0B", pos: "#22C55E", pink: "#EC4899",
  crm: "#F97316", indigo: "#6366F1",
} as const;

// Service accent colors map
export const SERVICE_COLORS: Record<string, string> = {
  agent: K.blue, campaign: K.mint, wallet: K.gold, oaas: K.oaas,
  cards: K.indigo, crm: K.crm, signals: K.teal, syncbrain: K.green,
  fraud: K.danger, analytics: K.oaas, billing: K.gold, aiops: K.green,
};

// Platform colors
export const PLATFORM_COLORS: Record<string, string> = {
  meta: "#1877F2", google: "#4285F4", tiktok: "#FF0050", linkedin: "#0A66C2",
  youtube: "#FF0000", snapchat: "#FFFC00", pinterest: "#E60023", twitter: "#1DA1F2",
  amazon: "#FF9900", dv360: "#4285F4", reddit: "#FF4500",
};

// Glow shadows (theme-aware)
export const GLOWS = {
  blue:   "0 8px 24px rgba(0,0,0,0.35)",
  mint:   "0 8px 24px rgba(0,0,0,0.35)",
  gold:   "0 8px 24px rgba(0,0,0,0.35)",
  oaas:   "0 8px 24px rgba(0,0,0,0.35)",
  danger: "0 8px 24px rgba(0,0,0,0.35)",
} as const;

// cn utility (className merger)
export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

// Format utilities
export const fmt = {
  currency: (n: number, currency = "USD") =>
    new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n),
  percent: (n: number, decimals = 1) => `${n >= 0 ? "+" : ""}${n.toFixed(decimals)}%`,
  compact: (n: number) =>
    n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` :
    n >= 1_000     ? `${(n / 1_000).toFixed(1)}K` :
    n.toLocaleString(),
  roas: (n: number) => `${n.toFixed(2)}×`,
  timestamp: (d: Date) => d.toLocaleString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
};
