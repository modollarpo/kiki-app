import { recordLatency, dbKind } from "../metrics";

export function recordDbTiming(sql: string, ms: number, ok: boolean): void {
  recordLatency("db." + dbKind(sql), ms, ok);
}

export type SqlParam = string | number | bigint | boolean | null | Uint8Array;
export type SqlValue = SqlParam;
export type SqlRow = Record<string, SqlValue>;

export interface DbStatement {
  run(...params: SqlParam[]): Promise<{ lastInsertRowid: string | number; changes: number }> | { lastInsertRowid: number; changes: number };
  get<T = Record<string, unknown>>(...params: SqlParam[]): Promise<T | undefined> | T | undefined;
  all<T = Record<string, unknown>>(...params: SqlParam[]): Promise<T[]> | T[];
}

export interface DbLike {
  lastRowCount: number;
  lastInsertRowid: string | number;
  prepare(sql: string): DbStatement;
  exec(sql: string): Promise<void> | void;
  pragma(name: string): Promise<unknown>;
}
