import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const css = fs.readFileSync(path.resolve(__dirname, "../src/app/globals.css"), "utf8");

function vars(blockSelector: string): Record<string, string> {
  const start = css.indexOf(blockSelector);
  if (start === -1) throw new Error(`Selector not found: ${blockSelector}`);
  const open = css.indexOf("{", start);
  const close = css.indexOf("}", open);
  const body = css.slice(open + 1, close);
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

const dark = vars(":root");
const light = { ...dark, ...vars('[data-theme="light"]') };

function hex(varsMap: Record<string, string>, name: string, depth = 0): string {
  if (depth > 5) throw new Error(`Unresolved variable: --${name}`);
  const raw = varsMap[name];
  if (!raw) throw new Error(`Unknown token: --${name}`);
  const ref = raw.match(/^var\(--([\w-]+)\)$/);
  if (ref) return hex(varsMap, ref[1], depth + 1);
  if (!/^#[0-9a-fA-F]{6}$/.test(raw)) throw new Error(`Not a hex token: --${name}=${raw}`);
  return raw;
}

function luminance(h: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = channels.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function ratio(varsMap: Record<string, string>, fg: string, bg: string): number {
  return contrast(hex(varsMap, fg), hex(varsMap, bg));
}

describe("WCAG 2.1 SC 1.4.11 — non-text contrast tokens", () => {
  it("dark control boundary is >= 3:1 on all dark surfaces", () => {
    for (const bg of ["void", "g950", "g900", "g850", "g800"]) {
      expect(ratio(dark, "control", bg)).toBeGreaterThanOrEqual(3);
    }
  });

  it("light control boundary is >= 3:1 on all light surfaces", () => {
    for (const bg of ["void", "g900", "g850", "g800"]) {
      expect(ratio(light, "control", bg)).toBeGreaterThanOrEqual(3);
    }
  });

  it("focus ring (blue) is >= 3:1 on both themes", () => {
    for (const bg of ["void", "g900", "g850"]) {
      expect(ratio(dark, "blue", bg)).toBeGreaterThanOrEqual(3);
      expect(ratio(light, "blue", bg)).toBeGreaterThanOrEqual(3);
    }
  });

  it("dark accent fills are >= 3:1 on g850", () => {
    for (const fill of [
      "blue", "blue4", "mint", "mint4", "gold", "warn", "teal", "green",
      "pos", "danger", "pink", "oaas", "crm", "indigo",
    ]) {
      expect(ratio(dark, fill, "g850")).toBeGreaterThanOrEqual(3);
    }
  });

  it("light accent fills are >= 3:1 on white and g850", () => {
    for (const fill of [
      "blue", "blue4", "mint", "mint4", "gold", "warn", "teal", "green",
      "pos", "danger", "pink", "oaas", "crm", "indigo",
    ]) {
      expect(ratio(light, fill, "g900")).toBeGreaterThanOrEqual(3);
      expect(ratio(light, fill, "g850")).toBeGreaterThanOrEqual(3);
    }
  });

  it("filled button label tokens meet text contrast in both themes", () => {
    expect(ratio(dark, "on-mint", "mint")).toBeGreaterThanOrEqual(4.5);
    expect(ratio(light, "on-mint", "mint")).toBeGreaterThanOrEqual(4.5);
    expect(ratio(dark, "on-mint", "mint4")).toBeGreaterThanOrEqual(4.5);
    expect(ratio(light, "on-mint", "mint4")).toBeGreaterThanOrEqual(4.5);
  });
});
