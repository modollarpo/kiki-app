// ============================================================
// KIKI Agent Platform — Database Layer Entrypoint
// Re-exports modularized PostgreSQL, SQLite, and in-memory adapters.
// ============================================================

import { Pool, PoolClient, types } from "pg";
import { logger } from "./logger";
import { shouldSeedDemoData } from "./env";
import { nowMs } from "./metrics";
import { recordDbTiming, type SqlParam, type SqlValue, type SqlRow, type DbLike } from "./db/types";
import { translate } from "./db/sql-translator";
import { createSqliteDb, SqliteDb } from "./db/sqlite-fallback";
import { createMemoryDb, type MemoryDb } from "./db/memory-fallback";
import { PG_SCHEMA, SQLITE_SCHEMA, PG_CASTS, DATETIME_FN, STRFTIME_FN, JSON_EXTRACT_FN } from "./db/schema";
import { runMigrations, seedIfEmpty, seedFeatureDemoIfEmpty, ensureAdNetworkPlacements, ensureAdNetworkCreatives, seedBillingIfEmpty } from "./db/seed";

export type { SqlParam, SqlValue, SqlRow };
export { createMemoryDb };

types.setTypeParser(20, (val: string) => Number(val));

interface QueryResultRow {
  [key: string]: unknown;
}

interface QueryResultShape {
  rows: QueryResultRow[];
  rowCount: number | null;
}

const connectionString =
  process.env.DATABASE_URL ||
  "postgresql://kiki@localhost:5432/kiki?uselibpqcompat=true&sslmode=prefer";

const pool = new Pool({
  connectionString,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

// Log idle-client errors (e.g. server closed the connection) instead of
// letting an unhandled 'error' event crash the process.
pool.on("error", (err) => {
  logger.error("[DB] Pool client error", { message: err instanceof Error ? err.message : String(err) });
});

export class PgStatement {
  constructor(private db: PgDb, private sql: string) {}

  // SQLite-only functions that we emulate via a tracked session value.
  private interceptSynthetic(): Record<string, unknown> | null {
    const norm = this.sql.toLowerCase().replace(/\s+/g, " ");
    if (norm.includes("select changes()") || norm.includes("select changes ()")) {
      const m = this.sql.match(/changes\(\)\s+as\s+([a-z0-9_]+)/i);
      const alias = m ? m[1] : "changes";
      return { [alias]: this.db.lastRowCount ?? 0 };
    }
    if (norm.includes("last_insert_rowid()")) {
      const m = this.sql.match(/last_insert_rowid\(\)\s+as\s+([a-z0-9_]+)/i);
      const alias = m ? m[1] : "last_insert_rowid";
      return { [alias]: this.db.lastInsertRowid ?? 0 };
    }
    return null;
  }

  async run(...params: SqlParam[]): Promise<{ lastInsertRowid: string | number; changes: number }> {
    const t0 = nowMs();
    try {
      const r = await this.runInner(params);
      recordDbTiming(this.sql, nowMs() - t0, true);
      return r;
    } catch (e) {
      recordDbTiming(this.sql, nowMs() - t0, false);
      throw e;
    }
  }

  private async runInner(params: SqlParam[]): Promise<{ lastInsertRowid: string | number; changes: number }> {
    const trimmed = this.sql.trim();
    const q = translate(this.sql);
    let lastInsertRowid: string | number = 0;
    let changes = 0;
    if (/^insert\s+/i.test(trimmed)) {
      let res;
      try {
        res = await this.db.query(/\breturning\b/i.test(q) ? q : `${q} RETURNING id`, params);
      } catch (e) {
        // Tables without an `id` column (oauth_states, push_tokens, user_devices…)
        // reject the synthetic RETURNING — retry the statement unchanged.
        const err = e as { code?: string };
        if (err.code === "42703") {
          res = await this.db.query(q, params);
        } else {
          throw e;
        }
      }
      if (res.rows[0] && res.rows[0].id !== undefined) lastInsertRowid = res.rows[0].id as string | number;
      changes = res.rowCount ?? 0;
    } else {
      const res = await this.db.query(q, params);
      changes = res.rowCount ?? 0;
    }
    this.db.lastRowCount = changes;
    this.db.lastInsertRowid = lastInsertRowid;
    return { lastInsertRowid, changes };
  }

  async get<T = Record<string, unknown>>(...params: SqlParam[]): Promise<T | undefined> {
    const t0 = nowMs();
    try {
      const r = await this.getInner<T>(params);
      recordDbTiming(this.sql, nowMs() - t0, true);
      return r;
    } catch (e) {
      recordDbTiming(this.sql, nowMs() - t0, false);
      throw e;
    }
  }

  private async getInner<T>(params: SqlParam[]): Promise<T | undefined> {
    const synthetic = this.interceptSynthetic();
    if (synthetic !== null) return synthetic as T;
    const res = await this.db.query(translate(this.sql), params);
    return (res.rows[0] ?? undefined) as T | undefined;
  }

  async all<T = Record<string, unknown>>(...params: SqlParam[]): Promise<T[]> {
    const t0 = nowMs();
    try {
      const r = await this.allInner<T>(params);
      recordDbTiming(this.sql, nowMs() - t0, true);
      return r;
    } catch (e) {
      recordDbTiming(this.sql, nowMs() - t0, false);
      throw e;
    }
  }

  private async allInner<T>(params: SqlParam[]): Promise<T[]> {
    const synthetic = this.interceptSynthetic();
    if (synthetic !== null) return [synthetic as T];
    const res = await this.db.query(translate(this.sql), params);
    return res.rows as T[];
  }
}

export class PgDb {
  lastRowCount = 0;
  lastInsertRowid: string | number = 0;

  prepare(sql: string): PgStatement {
    return new PgStatement(this, sql);
  }

  async query(sql: string, params: SqlParam[] = []): Promise<QueryResultShape> {
    return pool.query(sql, params) as Promise<QueryResultShape>;
  }

  async exec(sql: string): Promise<void> {
    const statements = sql
      .split(";")
      // Strip whole-line `--` comments instead of dropping the entire chunk:
      // a comment immediately before a statement (e.g. the impression_log
      // table) must not cause the following CREATE TABLE to be skipped.
      .map((s) => s.replace(/^[ \t]*--.*$/gm, "").trim())
      .filter((s) => s.length > 0);
    for (const s of statements) {
      await this.query(s);
    }
  }

  async pragma(_name: string): Promise<unknown> {
    return undefined;
  }
}

class PgDbWithClient extends PgDb {
  constructor(private client: PoolClient) {
    super();
  }

  override async query(sql: string, params: SqlParam[] = []): Promise<QueryResultShape> {
    return this.client.query(sql, params) as Promise<QueryResultShape>;
  }
}

const globalForDb = globalThis as unknown as {
  __kikiDb?: PgDb | SqliteDb | MemoryDb;
  __kikiDbPromise?: Promise<PgDb | SqliteDb | MemoryDb>;
};

async function initDb(): Promise<PgDb | SqliteDb | MemoryDb> {
  // Dev/diagnostic escape hatch: run entirely against the in-memory backend,
  // even when PostgreSQL is reachable. Used to measure/verify fallback parity.
  if (process.env.FORCE_MEMORY_DB === "true") {
    const mem = createMemoryDb();
    mem.exec(SQLITE_SCHEMA);
    await ensureAdNetworkPlacements(mem as unknown as PgDb);
    await ensureAdNetworkCreatives(mem as unknown as PgDb);
    if (shouldSeedDemoData()) {
      await seedIfEmpty(mem as unknown as PgDb);
      await seedBillingIfEmpty(mem as unknown as PgDb);
      await seedFeatureDemoIfEmpty(mem as unknown as PgDb);
    }
    logger.warn("[DB] FORCE_MEMORY_DB=true — using in-memory DB (no persistence).");
    globalForDb.__kikiDb = mem as unknown as PgDb;
    return globalForDb.__kikiDb;
  }

  let useSqlite = false;
  try {
    // Probe PostgreSQL connectivity before committing to it.
    await pool.query("SELECT 1");
  } catch (e) {
    useSqlite = true;
    logger.warn(
      "[DB] PostgreSQL unavailable (" + (e as Error).message.split("\n")[0] +
      ") — falling back to local SQLite (node:sqlite)."
    );
  }

  if (useSqlite) {
    try {
      const db = await createSqliteDb();
      db.exec(SQLITE_SCHEMA);
      await runMigrations(db as unknown as DbLike, pool);
      await ensureAdNetworkPlacements(db as unknown as PgDb);
      await ensureAdNetworkCreatives(db as unknown as PgDb);
      if (shouldSeedDemoData()) {
        await seedIfEmpty(db as unknown as PgDb);
        await seedBillingIfEmpty(db as unknown as PgDb);
        await seedFeatureDemoIfEmpty(db as unknown as PgDb);
      }
      logger.info("[DB] Using local SQLite fallback at " + (process.env.DATABASE_PATH || "./data/kiki-local.sqlite"));
      globalForDb.__kikiDb = db as unknown as PgDb;
      return globalForDb.__kikiDb;
    } catch (e) {
      // File-backed SQLite fails on network filesystems (Azure Files / SMB)
      // with "database is locked". Fall back to memory so the app stays
      // functional. Set DATABASE_URL for durable persistence.
      logger.warn(
        "[DB] SQLite file backend failed (" + (e as Error).message.split("\n")[0] +
        ") — using in-memory DB. Set DATABASE_URL for durable persistence."
      );
      const mem = createMemoryDb();
      mem.exec(SQLITE_SCHEMA);
      await ensureAdNetworkPlacements(mem as unknown as PgDb);
      await ensureAdNetworkCreatives(mem as unknown as PgDb);
      if (shouldSeedDemoData()) {
        await seedIfEmpty(mem as unknown as PgDb);
        await seedBillingIfEmpty(mem as unknown as PgDb);
        await seedFeatureDemoIfEmpty(mem as unknown as PgDb);
      }
      globalForDb.__kikiDb = mem as unknown as PgDb;
      return globalForDb.__kikiDb;
    }
  }

  const db = new PgDb();
  await db.exec(PG_SCHEMA);
  await pool.query(DATETIME_FN);
  await pool.query(STRFTIME_FN);
  await pool.query(JSON_EXTRACT_FN);
  try {
    await pool.query(PG_CASTS);
  } catch (e) {
    logger.warn("[DB] timestamp cast setup skipped:", { error: (e as Error).message });
  }
  await runMigrations(db, pool);
  await ensureAdNetworkPlacements(db);
  await ensureAdNetworkCreatives(db);
  if (shouldSeedDemoData()) {
    await seedIfEmpty(db);
    await seedBillingIfEmpty(db);
    await seedFeatureDemoIfEmpty(db);
  }
  globalForDb.__kikiDb = db;
  return globalForDb.__kikiDb;
}

export async function getDb(): Promise<PgDb | SqliteDb | MemoryDb> {
  if (globalForDb.__kikiDb) return globalForDb.__kikiDb;
  if (!globalForDb.__kikiDbPromise) {
    globalForDb.__kikiDbPromise = initDb().catch((err) => {
      globalForDb.__kikiDbPromise = undefined;
      throw err;
    });
  }
  return globalForDb.__kikiDbPromise;
}

// ── Transaction helper ────────────────────────────────────
// Runs `fn` inside a database transaction. For PostgreSQL, a dedicated
// client is used so the transaction is isolated from the pool. For SQLite,
// the same underlying connection is used (SQLite transactions are per
// connection). For the in-memory fallback there is nothing to isolate.
export async function withTransaction<T>(fn: (txDb: DbLike) => Promise<T>): Promise<T> {
  const db = await getDb();
  if (db instanceof PgDb) {
    const client = await pool.connect();
    const txDb = new PgDbWithClient(client);
    await client.query("BEGIN");
    try {
      const result = await fn(txDb);
      await client.query("COMMIT");
      return result;
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }
  if (db instanceof SqliteDb) {
    const txDb = new SqliteDb(db.raw);
    await db.raw.exec("BEGIN IMMEDIATE");
    try {
      const result = await fn(txDb);
      await db.raw.exec("COMMIT");
      return result;
    } catch (e) {
      await db.raw.exec("ROLLBACK");
      throw e;
    }
  }
  return fn(db);
}

// ── Helper: generate unique ID ────────────────────────────
export function genId(prefix: string = ""): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return prefix ? `${prefix}_${ts}${rand}` : `${ts}${rand}`;
}
