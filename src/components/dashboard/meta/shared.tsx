"use client";

// ============================================================
// Meta Ads Manager — shared primitives
// Design-system-only styling: every color comes from K tokens,
// every font size from the semantic type scale (no px sizes).
// ============================================================

import type {
  CSSProperties,
  ReactNode,
  SelectHTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from "react";
import { AIThinking, Button, EmptyState } from "@/components/ui";
import { K } from "@/lib/kdls";

// ── Tab button ─────────────────────────────────────────────

export function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      style={{
        minHeight: 44,
        padding: "0 16px",
        borderRadius: "var(--r-md)",
        background: active ? K.blue : "transparent",
        color: active ? "white" : K.t2,
        border: `1px solid ${active ? K.blue : K.control}`,
        fontFamily: K.sans,
        fontSize: "var(--fs-small)",
        fontWeight: 600,
        letterSpacing: "-0.005em",
        lineHeight: 1.2,
        cursor: "pointer",
        whiteSpace: "nowrap",
        transition: "background 0.15s, color 0.15s, border-color 0.15s",
      }}
    >
      {children}
    </button>
  );
}

// ── Error banner ───────────────────────────────────────────

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 justify-between"
      style={{
        padding: "12px 14px",
        borderRadius: "var(--r-md)",
        background: K.dangerT,
        border: `1px solid ${K.danger}`,
      }}
    >
      <div className="flex items-start gap-2 min-w-0" style={{ flex: "1 1 220px" }}>
        <span
          aria-hidden="true"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 18,
            height: 18,
            borderRadius: "50%",
            background: K.danger,
            color: "white",
            fontFamily: K.sans,
            fontSize: "var(--fs-caption)",
            fontWeight: 700,
            flexShrink: 0,
            marginTop: 1,
          }}
        >
          !
        </span>
        <p
          className="text-small m-0"
          style={{ color: K.tDanger, overflowWrap: "anywhere", lineHeight: 1.5 }}
        >
          {message}
        </p>
      </div>
      {onRetry && (
        <Button size="xs" variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

// ── Loading block ──────────────────────────────────────────

export function LoadingBlock({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center" style={{ padding: "40px 16px" }}>
      <div style={{ width: "100%", maxWidth: 380 }}>
        <AIThinking text={label} />
      </div>
    </div>
  );
}

// ── Empty hint ─────────────────────────────────────────────

export function EmptyHint({ title, body }: { title: string; body?: string }) {
  return (
    <div className="flex flex-col items-center text-center" style={{ padding: "40px 20px" }}>
      <p className="text-small font-semibold m-0" style={{ color: K.t3 }}>
        {title}
      </p>
      {body && (
        <p
          className="text-caption m-0"
          style={{ color: K.t4, marginTop: 6, maxWidth: 380, lineHeight: 1.6 }}
        >
          {body}
        </p>
      )}
    </div>
  );
}

// Re-export so tabs can use the richer CTA empty state from one import surface.
export { EmptyState };

// ── Dark select ────────────────────────────────────────────

export function DarkSelect({
  className = "",
  style,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...rest}
      className={className}
      style={{
        width: "100%",
        minHeight: 44,
        padding: "0 12px",
        background: K.g850,
        color: K.t1,
        border: `1px solid ${K.control}`,
        borderRadius: "var(--r-md)",
        fontFamily: K.sans,
        fontSize: "var(--fs-small)",
        outline: "none",
        cursor: "pointer",
        ...style,
      }}
    >
      {children}
    </select>
  );
}

// ── Form field label (matches ui Input label) ──────────────

export function FieldLabel({
  children,
  htmlFor,
}: {
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="block"
      style={{
        fontFamily: K.sans,
        fontSize: "var(--fs-caption)",
        fontWeight: 500,
        color: K.t2,
        marginBottom: 6,
      }}
    >
      {children}
    </label>
  );
}

// ── Table primitives ───────────────────────────────────────

export const thStyle: CSSProperties = {
  fontFamily: K.sans,
  fontSize: "var(--fs-caption)",
  fontWeight: 600,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: K.t4,
  textAlign: "left",
  padding: "10px 12px",
  whiteSpace: "nowrap",
  borderBottom: `1px solid ${K.cardBorder}`,
};

export const tdStyle: CSSProperties = {
  fontFamily: K.sans,
  fontSize: "var(--fs-small)",
  color: K.t2,
  padding: "10px 12px",
  verticalAlign: "middle",
  borderBottom: `1px solid ${K.g800}`,
};

export function Th({ children, style, ...rest }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th {...rest} style={{ ...thStyle, ...style }}>
      {children}
    </th>
  );
}

export function Td({ children, style, ...rest }: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td {...rest} style={{ ...tdStyle, ...style }}>
      {children}
    </td>
  );
}

/** Primary cell label + truncated mono identifier. */
export function NameIdCell({ name, id }: { name: string; id: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div
        className="text-small font-semibold"
        style={{
          color: K.t1,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          maxWidth: 260,
        }}
        title={name}
      >
        {name}
      </div>
      <div
        className="font-mono text-micro"
        style={{
          color: K.t3,
          marginTop: 2,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          maxWidth: 260,
        }}
        title={id}
      >
        {id}
      </div>
    </div>
  );
}

// ── Formatting helpers ─────────────────────────────────────

export function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatMoney(value: number | string | undefined | null): string {
  const n = typeof value === "string" ? Number(value) : value;
  if (n === undefined || n === null || !Number.isFinite(n)) return "—";
  return `$${n.toFixed(2)}`;
}

/** Maps any Meta/platform status string to a KDLS token color. */
export function statusColor(status: string | undefined | null): string {
  const s = (status ?? "").toLowerCase();
  if (s === "active") return K.mint;
  if (s === "paused") return K.gold;
  if (s === "archived" || s === "deleted") return K.t3;
  return K.blue;
}

/** OUTCOME_SALES → Sales, LINK_CLICKS → Link Clicks. */
export function humanizeEnum(value: string | undefined | null): string {
  if (!value) return "—";
  return value
    .replace(/^OUTCOME_/, "")
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

/** Narrows an unknown thrown value to a display message. */
export function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err.trim()) return err;
  return fallback;
}

/** Promise-based delay used by the async report poller. */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
