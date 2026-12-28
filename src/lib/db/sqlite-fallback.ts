import { logger } from "../logger";
import { nowMs } from "../metrics";
import { recordDbTiming, type SqlParam, type SqlRow } from "./types";
import { createMemoryDb, type MemoryDb } from "./memory-fallback";

export interface SqliteHandle {
  prepare(sql: string): {
    run(...params: SqlParam[]): { changes?: number; lastInsertRowid?: number | bigint };
    get(...params: SqlParam[]): unknown;
    all(...params: SqlParam[]): unknown[];
  };
  exec(sql: string): void;
}

// ─── SQLite fallback (node:sqlite) ───────────────────────
// Implements the same prepare/exec surface as PgDb so call sites are unaware
// which backend is active. Activated when PostgreSQL is unavailable.

export class SqliteStatement {
  constructor(private db: SqliteDb, private sql: string) {}

  run(...params: SqlParam[]): { lastInsertRowid: number; changes: number } {
    const t0 = nowMs();
    try {
      const info = this.db.raw.prepare(this.sql).run(...params);
      this.db.lastRowCount = info.changes ?? 0;
      this.db.lastInsertRowid = Number(info.lastInsertRowid ?? 0);
      recordDbTiming(this.sql, nowMs() - t0, true);
      return { lastInsertRowid: this.db.lastInsertRowid, changes: this.db.lastRowCount };
    } catch (e) {
      recordDbTiming(this.sql, nowMs() - t0, false);
      throw e;
    }
  }

  get<T = SqlRow>(...params: SqlParam[]): T | undefined {
    const t0 = nowMs();
    try {
      const r = this.db.raw.prepare(this.sql).get(...params) as T | undefined;
      recordDbTiming(this.sql, nowMs() - t0, true);
      return r;
    } catch (e) {
      recordDbTiming(this.sql, nowMs() - t0, false);
      throw e;
    }
  }

  all<T = SqlRow>(...params: SqlParam[]): T[] {
    const t0 = nowMs();
    try {
      const r = this.db.raw.prepare(this.sql).all(...params) as T[];
      recordDbTiming(this.sql, nowMs() - t0, true);
      return r;
    } catch (e) {
      recordDbTiming(this.sql, nowMs() - t0, false);
      throw e;
    }
  }
}

export class SqliteDb {
  raw: SqliteHandle;
  lastRowCount = 0;
  lastInsertRowid: number = 0;

  constructor(raw: SqliteHandle) {
    this.raw = raw;
  }

  prepare(sql: string): SqliteStatement {
    return new SqliteStatement(this, sql);
  }

  exec(sql: string): void {
    const statements = sql
      .split(";")
      .map((s) => s.trim())
      // Drop leading SQL comment lines (e.g. a "-- note" placed on the same
      // `;`-delimited segment as a CREATE TABLE) so the real statement that
      // follows the comment is not accidentally discarded.
      .map((s) => s.replace(/^(\s*--[^\n]*\n)+/, "").trim())
      .filter((s) => s.length > 0);
    for (const s of statements) {
      this.raw.exec(s);
    }
  }

  async pragma(_name: string): Promise<unknown> {
    return undefined;
  }
}

export async function createSqliteDb(): Promise<SqliteDb | MemoryDb> {
  const fs = require("fs") as typeof import("fs");
  const path = require("path") as typeof import("path");
  // Honor DATABASE_PATH when provided (e.g. tests use an isolated file so they
  // never touch the dev database); otherwise default to ./data/kiki-local.sqlite.
  const file = process.env.DATABASE_PATH
    ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
    : path.resolve(process.cwd(), "data", "kiki-local.sqlite");
  const dataDir = path.dirname(file);
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  // Resolve the built-in at runtime rather than via a static/dynamic import:
  // bundlers and test runners rewrite `import("node:sqlite")` (Vite resolves it
  // as a package named "sqlite" and fails), whereas process.getBuiltinModule is
  // an ordinary runtime call. Available on Node 20.16+/22.3+; returns undefined
  // when the module is not a built-in (e.g. Node 20), so we fall back to memory.
  const getBuiltin = (process as unknown as { getBuiltinModule?: (id: string) => unknown }).getBuiltinModule;
  const sqliteModule = (getBuiltin ? getBuiltin.call(process, "node:sqlite") : undefined) as
    | { DatabaseSync?: new (file: string, opts?: Record<string, unknown>) => SqliteHandle }
    | undefined;
  const DatabaseSync = sqliteModule?.DatabaseSync;
  if (!DatabaseSync) {
    logger.warn(
      "[DB] node:sqlite unavailable — using in-memory fallback. Set DATABASE_URL to enable persistent PostgreSQL."
    );
    return createMemoryDb();
  }
  // Azure Files (SMB) does not implement POSIX advisory locks correctly, so
  // SQLite's default per-transaction locking fails with "database is locked".
  // EXCLUSIVE locking mode acquires the lock once and holds it for the whole
  // connection lifetime, which works on SMB (requires a single replica/writer).
  const raw = new DatabaseSync(file, { timeout: 15000 } as never);
  for (const pragma of [
    "PRAGMA locking_mode = EXCLUSIVE;",
    "PRAGMA busy_timeout = 15000;",
    "PRAGMA journal_mode = DELETE;",
    "PRAGMA synchronous = NORMAL;",
    "PRAGMA foreign_keys = OFF;",
  ]) {
    try {
      raw.exec(pragma);
    } catch (e) {
      logger.warn("[DB] PRAGMA failed (" + pragma + "): " + (e as Error).message.split("\n")[0]);
    }
  }
  return new SqliteDb(raw);
}
