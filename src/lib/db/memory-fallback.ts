import { nowMs } from "../metrics";
import { recordDbTiming, type SqlParam, type SqlValue, type SqlRow } from "./types";

// ─── In-memory fallback (no native module required) ──────
// Used when neither PostgreSQL nor node:sqlite is available. Data is lost on
// restart, but the app remains functional (auth, campaigns, etc. work in-session).
export class MemoryStatement {
  constructor(private db: MemoryDb, private sql: string) {}
  private match(rows: Record<string, SqlValue>[]): Record<string, SqlValue>[] {
    return rows;
  }
  run(...params: SqlParam[]): { lastInsertRowid: number; changes: number } {
    const t0 = nowMs();
    try {
      const r = this.db.execStatement(this.sql, params, "run") as { lastInsertRowid: number; changes: number };
      recordDbTiming(this.sql, nowMs() - t0, true);
      return r;
    } catch (e) {
      recordDbTiming(this.sql, nowMs() - t0, false);
      throw e;
    }
  }
  get<T = SqlRow>(...params: SqlParam[]): T | undefined {
    const t0 = nowMs();
    try {
      const r = this.db.execStatement(this.sql, params, "get");
      recordDbTiming(this.sql, nowMs() - t0, true);
      return (Array.isArray(r) ? r[0] : r) as T | undefined;
    } catch (e) {
      recordDbTiming(this.sql, nowMs() - t0, false);
      throw e;
    }
  }
  all<T = SqlRow>(...params: SqlParam[]): T[] {
    const t0 = nowMs();
    try {
      const r = this.db.execStatement(this.sql, params, "all");
      recordDbTiming(this.sql, nowMs() - t0, true);
      return (Array.isArray(r) ? r : [r]) as T[];
    } catch (e) {
      recordDbTiming(this.sql, nowMs() - t0, false);
      throw e;
    }
  }
}

export class MemoryDb {
  lastRowCount = 0;
  lastInsertRowid: number = 0;
  tables: Record<string, Record<string, SqlValue>[]> = {};
  private seq = 0;

  prepare(sql: string): MemoryStatement {
    return new MemoryStatement(this, sql);
  }

  // Minimal SQL engine: understands CREATE TABLE, INSERT, SELECT, UPDATE,
  // DELETE, and CREATE INDEX. Enough for seeding + dashboard reads.
  exec(sql: string): void {
    const statements = sql
      .split(";")
      .map((s) => s.replace(/^(\s*--[^\n]*\n)+/, "").trim())
      .filter((s) => s.length > 0);
    for (const s of statements) this.execRaw(s);
  }

  private execRaw(s: string): void {
    const m = s.match(/^create\s+table\s+if\s+not\s+exists\s+([a-z0-9_"]+)/i);
    if (m) {
      const t = m[1].replace(/"/g, "");
      if (!this.tables[t]) this.tables[t] = [];
      return;
    }
    if (/^create\s+index/i.test(s)) return;
    if (/^insert\s+into/i.test(s)) {
      const mm = s.match(/^insert\s+into\s+([a-z0-9_"]+)\s*\((.*?)\)\s*values\s*\(([\s\S]*)\)/i);
      if (mm) {
        const t = mm[1].replace(/"/g, "");
        const cols = mm[2].split(",").map((c) => c.trim().replace(/"/g, ""));
        const vals = this.splitValues(mm[3]);
        const row: Record<string, SqlValue> = {};
        cols.forEach((c, i) => (row[c] = this.coerce(vals[i])));
        if (row.id === undefined) row.id = "mem_" + ++this.seq;
        (this.tables[t] ||= []).push(row);
      }
      return;
    }
    // Non-DDL statements are no-ops for the in-memory fallback (safe).
  }

  execStatement(sql: string, params: SqlParam[], mode: "run" | "get" | "all"): SqlRow | SqlRow[] | { lastInsertRowid: number; changes: number } | undefined {
    const trimmed = sql.trim().replace(/\s+/g, " ");
    const lower = trimmed.toLowerCase();

    // Strip COALESCE(expr, default) -> expr for MemoryDb simplicity
    const noCoalesce = trimmed.replace(/coalesce\s*\(([^,]+),[^)]*\)/gi, "$1");

    // Handle ORDER BY, LIMIT — ignore for in-memory (multi-pass to handle both orders)
    let noTail = noCoalesce;
    for (let i = 0; i < 3; i++) {
      noTail = noTail.replace(/\bgroup\s+by\s+[a-z0-9_"`.,\s]+(\bhaving\s+[\s\S]*)?$/i, "");
      noTail = noTail.replace(/\border\s+by\s+[a-z0-9_"`.,\s]+(\s+(asc|desc))?\s*$/i, "");
      noTail = noTail.replace(/\blimit\s+\d+(\s*(offset\s+\d+)?)?\s*$/i, "");
    }

    if (lower.startsWith("select")) {
      const tm = noTail.match(/from\s+([a-z0-9_"]+)/i);
      const t = tm ? tm[1].replace(/"/g, "") : "";
      let rows = (this.tables[t] || []).slice();

      // Parse WHERE clause (parameterized or literal operands).
      const whereClause = noTail.match(/where\s+(.+)$/i);
      if (whereClause) {
        rows = this.filterRows(rows, whereClause[1], params);
      }

      // Extract aggregate expressions (AVG, SUM, COUNT, MIN, MAX)
      interface AggExpr { alias: string; fn: string; field: string; caseWhen?: { col: string; op: string; val: string; thenVal: number; elseVal: number } }
      const aggExprs: AggExpr[] = [];
      const selectList = noTail.match(/select\s+(.+?)\s+from/i);
      if (selectList) {
        const parts = selectList[1].split(",");
        for (const part of parts) {
          const caseMatch = part.match(/(avg|sum|count|min|max)\s*\(\s*case\s+when\s+([a-z0-9_"]+)\s*(=)\s*(?:'([^']+)'|(\d+(?:\.\d+)?))\s+then\s+(\d+(?:\.\d+)?)\s+else\s+(\d+(?:\.\d+)?)\s+end\s*\)(?:\s+(?:as\s+)?([a-z0-9_]+))?/i);
          if (caseMatch) {
            const fn = caseMatch[1].toLowerCase();
            const alias = caseMatch[8] || fn;
            const caseVal = caseMatch[4] !== undefined ? caseMatch[4] : String(caseMatch[5]);
            aggExprs.push({
              alias, fn, field: caseMatch[2],
              caseWhen: { col: caseMatch[2], op: caseMatch[3], val: caseVal, thenVal: Number(caseMatch[6]), elseVal: Number(caseMatch[7]) },
            });
            continue;
          }
          const aggMatch = part.match(/(avg|sum|count|min|max)\s*\(\s*(\*|([a-z0-9_".]+))\s*\)(?:\s+(?:as\s+)?([a-z0-9_]+))?/i);
          if (aggMatch) {
            const fn = aggMatch[1].toLowerCase();
            const field = aggMatch[2] === "*" ? "*" : (aggMatch[3] || "*");
            const alias = aggMatch[4] || fn;
            aggExprs.push({ alias, fn, field });
          }
        }
      }

      // If there are aggregate functions, compute them
      if (aggExprs.length > 0) {
        const result: Record<string, SqlValue> = {};
        for (const agg of aggExprs) {
          let values: number[];
          if (agg.caseWhen) {
            values = rows.map((r: SqlRow) => {
              const rv = String(r[agg.caseWhen!.col] ?? "");
              return rv === agg.caseWhen!.val ? agg.caseWhen!.thenVal : agg.caseWhen!.elseVal;
            });
          } else if (agg.field === "*") {
            values = rows.map(() => 1);
          } else {
            values = rows.map((r: SqlRow) => Number(r[agg.field]) || 0);
          }
          if (agg.fn === "count") {
            result[agg.alias] = values.length;
          } else if (agg.fn === "sum") {
            result[agg.alias] = values.reduce((s: number, v: number) => s + v, 0);
          } else if (agg.fn === "avg") {
            result[agg.alias] = values.length > 0 ? values.reduce((s: number, v: number) => s + v, 0) / values.length : 0;
          } else if (agg.fn === "min") {
            result[agg.alias] = values.length > 0 ? Math.min(...values) : 0;
          } else if (agg.fn === "max") {
            result[agg.alias] = values.length > 0 ? Math.max(...values) : 0;
          }
        }
        if (mode === "get") return result;
        if (mode === "all") return [result];
        return result;
      }

      // Plain SELECT without aggregates — return matching rows
      if (mode === "get") return rows[0] ?? undefined;
      return rows;
    }
    if (lower.startsWith("insert")) {
      const mm = trimmed.match(/into\s+([a-z0-9_"]+)\s*\((.*?)\)\s*values\s*\(([\s\S]*)\)/i);
      if (mm) {
        const t = mm[1].replace(/"/g, "");
        const cols = mm[2].split(",").map((c) => c.trim().replace(/"/g, ""));
        const vals = this.splitValues(mm[3]);
        const row: Record<string, SqlValue> = {};
        let pIdx = 0;
        cols.forEach((c, i) => {
          const raw = vals[i];
          if (raw === "?") {
            row[c] = pIdx < params.length ? this.coerceParam(params[pIdx++]) : null;
          } else {
            row[c] = this.coerce(raw);
          }
        });
        const idIdx = cols.indexOf("id");
        if (idIdx >= 0) {
          row.id = idIdx < params.length && vals[idIdx] === "?" ? this.coerceParam(params[idIdx]) : this.coerce(vals[idIdx]);
        } else row.id = "mem_" + ++this.seq;
        (this.tables[t] ||= []).push(row);
        this.lastInsertRowid = this.seq;
        this.lastRowCount = 1;
        return { lastInsertRowid: row.id, changes: 1 };
      }
      return { lastInsertRowid: 0, changes: 0 };
    }
    if (lower.startsWith("update")) {
      const um = trimmed.match(/^update\s+([a-z0-9_"`]+)\s+set\s+([\s\S]+?)(?:\s+where\s+([\s\S]+))?$/i);
      const t = um ? um[1].replace(/["`]/g, "") : "";
      const setClause = um ? um[2] : "";
      const whereClause = um && um[3] ? um[3] : "";
      const rest = params.slice();
      const assignments = this.parseAssignments(setClause, rest);
      const table = this.tables[t] || [];
      const matched = whereClause ? this.filterRows(table, whereClause, rest) : table.slice();
      for (const row of matched) {
        for (const apply of assignments) apply(row);
      }
      this.lastRowCount = matched.length;
      return { lastInsertRowid: 0, changes: matched.length };
    }
    if (lower.startsWith("delete")) {
      const dm = trimmed.match(/^delete\s+from\s+([a-z0-9_"`]+)(?:\s+where\s+([\s\S]+))?$/i);
      const t = dm ? dm[1].replace(/["`]/g, "") : "";
      if (dm && dm[2]) {
        const rest = params.slice();
        const matched = new Set(this.filterRows(this.tables[t] || [], dm[2], rest));
        const before = (this.tables[t] || []).length;
        this.tables[t] = (this.tables[t] || []).filter((r: SqlRow) => !matched.has(r));
        this.lastRowCount = before - (this.tables[t] || []).length;
        return { lastInsertRowid: 0, changes: this.lastRowCount };
      }
      const before = (this.tables[t] || []).length;
      delete this.tables[t];
      this.lastRowCount = before;
      return { lastInsertRowid: 0, changes: before };
    }
    return mode === "all" ? [] : mode === "get" ? undefined : { lastInsertRowid: 0, changes: 0 };
  }

  async pragma(_name: string): Promise<unknown> {
    return undefined;
  }

  // Expand an AND-separated WHERE clause into a row filter. Supports both
  // parameterized (`col = ?`) and literal (`col = 'active'`, `col > 5`,
  // `col = date('now')`, `col IS [NOT] NULL`) operands.
  private filterRows(rows: Record<string, SqlValue>[], whereStr: string, params: SqlParam[]): Record<string, SqlValue>[] {
    let out = rows;
    for (const raw of whereStr.split(/\s+and\s+/i)) {
      const cond = raw.trim();
      if (!cond) continue;
      const isNull = cond.match(/^([a-z0-9_"`]+)\s+is\s+(not\s+)?null$/i);
      if (isNull) {
        const col = isNull[1].replace(/["`]/g, "");
        const negate = Boolean(isNull[2]);
        out = out.filter((r) => {
          const empty = r[col] === null || r[col] === undefined;
          return negate ? !empty : empty;
        });
        continue;
      }
      const m = cond.match(/^([a-z0-9_"`]+)\s*(>=|<=|!=|<>|=|>|<)\s*([\s\S]+)$/i);
      if (!m) continue;
      const col = m[1].replace(/["`]/g, "");
      const op = m[2];
      const expected = this.resolveOperand(m[3], params);
      out = out.filter((r) => {
        const cmp = this.compare(r[col] ?? null, expected);
        switch (op) {
          case "=": return cmp === 0;
          case "!=": case "<>": return cmp !== 0;
          case ">": return cmp > 0;
          case "<": return cmp < 0;
          case ">=": return cmp >= 0;
          case "<=": return cmp <= 0;
          default: return true;
        }
      });
    }
    return out;
  }

  // Resolve the right-hand side of a comparison/SET: `?`, a quoted string,
  // a number, NULL, or date()/datetime('now').
  private resolveOperand(raw: string, params: SqlParam[]): SqlValue {
    const r = raw.trim();
    if (r === "?") return this.coerceParam(params.length ? params.shift()! : null);
    const now = r.match(/^(datetime|date)\s*\(\s*'now'\s*\)$/i);
    if (now) {
      const iso = new Date().toISOString();
      return now[1].toLowerCase() === "date" ? iso.slice(0, 10) : iso.slice(0, 19).replace("T", " ");
    }
    return this.coerce(r);
  }

  // Parse `a = b, c = 'x', n = n + ?` into row mutators. Handles literal
  // assignments and arithmetic on an existing column; unlike the previous
  // implementation, literals are no longer silently ignored.
  private parseAssignments(clause: string, params: SqlParam[]): ((row: Record<string, SqlValue>) => void)[] {
    const out: ((row: Record<string, SqlValue>) => void)[] = [];
    for (const raw of this.splitTop(clause, ",")) {
      const m = raw.trim().match(/^([a-z0-9_"`]+)\s*=\s*([\s\S]+)$/i);
      if (!m) continue;
      const col = m[1].replace(/["`]/g, "");
      const rhs = m[2].trim();
      const am = rhs.match(/^([a-z0-9_"`]+)\s*([+\-*/])\s*([\s\S]+)$/i);
      if (am && !/^['"]/.test(am[1]) && !/^\d/.test(am[1])) {
        const src = am[1].replace(/["`]/g, "");
        const op = am[2];
        const operand = Number(this.resolveOperand(am[3], params));
        out.push((row) => {
          const base = Number(row[src] ?? 0) || 0;
          if (op === "+") row[col] = base + operand;
          else if (op === "-") row[col] = base - operand;
          else if (op === "*") row[col] = base * operand;
          else row[col] = operand === 0 ? 0 : base / operand;
        });
        continue;
      }
      const value = this.resolveOperand(rhs, params);
      out.push((row) => { row[col] = value; });
    }
    return out;
  }

  // Split on a separator at the top level (outside quotes and parentheses).
  private splitTop(s: string, sep: string): string[] {
    const out: string[] = [];
    let cur = "";
    let q = false;
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "'") {
        if (q && s[i + 1] === "'") { cur += "''"; i++; continue; }
        q = !q;
        cur += ch;
        continue;
      }
      if (!q) {
        if (ch === "(") depth++;
        else if (ch === ")") depth = Math.max(0, depth - 1);
        else if (ch === sep && depth === 0) { out.push(cur); cur = ""; continue; }
      }
      cur += ch;
    }
    if (cur.trim().length) out.push(cur);
    return out;
  }

  // SQL-ish comparison: numeric when both sides are numeric, else string.
  private compare(a: SqlValue, b: SqlValue): number {
    const na = a === null ? NaN : Number(a);
    const nb = b === null ? NaN : Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && String(a).trim() !== "" && String(b).trim() !== "") {
      return na < nb ? -1 : na > nb ? 1 : 0;
    }
    const sa = a === null ? "" : String(a);
    const sb = b === null ? "" : String(b);
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  }

  private splitValues(s: string): string[] {
    const out: string[] = [];
    let cur = "";
    let q = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "'") {
        if (q && s[i + 1] === "'") { cur += "'"; i++; continue; }
        q = !q;
      } else if (ch === "," && !q) {
        out.push(cur.trim()); cur = "";
      } else cur += ch;
    }
    if (cur.trim().length) out.push(cur.trim());
    return out;
  }

  private coerce(v: string): SqlValue {
    if (v === undefined) return null;
    const t = v.trim();
    if (t === "NULL" || t === "") return t === "" ? "" : null;
    if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
    return t.replace(/^'|'$/g, "").replace(/''/g, "'");
  }

  // Preserve SQL NULL for null/undefined params (the string form would become
  // the literal "null").
  private coerceParam(v: SqlParam): SqlValue {
    if (v === null || v === undefined) return null;
    return this.coerce(String(v));
  }
}

export function createMemoryDb(): MemoryDb {
  return new MemoryDb();
}
