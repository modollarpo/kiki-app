"use client";

import { useEffect, useRef, useState } from "react";
import {
  Button,
  Card,
  EmptyState,
  Input,
  ProgressBar,
  ScrollableTable,
} from "@/components/ui";
import { K } from "@/lib/kdls";
import { metaMarketing } from "@/lib/api";
import type { MetaInsightsResult } from "@/lib/connectors/types";
import { useKikiStore } from "@/store";
import {
  DarkSelect,
  ErrorBanner,
  FieldLabel,
  Td,
  Th,
  errorMessage,
  sleep,
} from "./shared";

type InsightsLevel = "adaccount" | "campaign" | "adset" | "ad";

interface InsightsQuery {
  objectType?: string;
  objectId?: string;
  datePreset?: string;
  since?: string;
  until?: string;
  fields?: string;
  breakdowns?: string;
  timeIncrement?: number;
  level?: string;
}

const LEVEL_OPTIONS: Array<{ value: InsightsLevel; label: string }> = [
  { value: "adaccount", label: "Account (adaccount)" },
  { value: "campaign", label: "Campaign" },
  { value: "adset", label: "Ad set" },
  { value: "ad", label: "Ad" },
];

const PRESET_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "No date preset" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last_7d", label: "Last 7 days" },
  { value: "last_30d", label: "Last 30 days" },
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
];

const DEFAULT_FIELDS = "impressions,clicks,spend,cpc,ctr,reach";
const MAX_POLL_ATTEMPTS = 20;
const POLL_INTERVAL_MS = 3000;

interface InsightsTabProps {
  token: string;
}

function stringifyCell(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function InsightsResultTable({ result }: { result: MetaInsightsResult }) {
  const rows = Array.isArray(result.data) ? result.data : [];
  const columns: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!columns.includes(key)) columns.push(key);
    }
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon="📊"
        title="No insights rows for this query"
        body="Try a wider date range, a different object level, or verify the object ID belongs to this ad account."
      />
    );
  }

  return (
    <div>
      <p className="font-mono text-caption m-0 mb-2" style={{ color: K.t3 }}>
        {rows.length} row{rows.length === 1 ? "" : "s"} · {columns.length} column
        {columns.length === 1 ? "" : "s"}
      </p>
      <ScrollableTable ariaLabel="Meta insights results table">
        <table
          className="w-full"
          style={{ borderCollapse: "collapse", minWidth: Math.max(560, columns.length * 150) }}
        >
          <thead>
            <tr>
              {columns.map((col) => (
                <Th key={col}>{col}</Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={`row-${rowIndex}`}>
                {columns.map((col) => (
                  <Td key={col} className="font-mono" style={{ whiteSpace: "nowrap" }}>
                    {stringifyCell(row[col])}
                  </Td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollableTable>
    </div>
  );
}

export function InsightsTab({ token }: InsightsTabProps) {
  const addToast = useKikiStore((s) => s.addToast);

  const [level, setLevel] = useState<InsightsLevel>("adaccount");
  const [objectId, setObjectId] = useState("");
  const [preset, setPreset] = useState("last_7d");
  const [since, setSince] = useState("");
  const [until, setUntil] = useState("");
  const [fields, setFields] = useState(DEFAULT_FIELDS);
  const [breakdowns, setBreakdowns] = useState("");
  const [timeIncrement, setTimeIncrement] = useState("");

  const [queryError, setQueryError] = useState<string | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [asyncRunning, setAsyncRunning] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; status: string } | null>(null);
  const [reportRunId, setReportRunId] = useState<string | null>(null);
  const [result, setResult] = useState<MetaInsightsResult | null>(null);
  const [resultKind, setResultKind] = useState<"sync" | "async" | null>(null);

  // Bumped to invalidate an in-flight poller when a new run starts / unmount.
  const pollTokenRef = useRef(0);

  // Invalidate any in-flight poller when the tab unmounts.
  useEffect(() => {
    return () => {
      pollTokenRef.current += 1;
    };
  }, []);

  const resolveQuery = (): { query: InsightsQuery } | { error: string } => {
    if (level !== "adaccount" && !objectId.trim()) {
      return { error: `An object ID is required for ${level}-level insights.` };
    }
    if ((since && !until) || (!since && until)) {
      return { error: "Set both Since and Until dates, or clear them to use a date preset." };
    }
    if (timeIncrement.trim()) {
      const increment = Number(timeIncrement);
      if (!Number.isInteger(increment) || increment <= 0) {
        return { error: "Time increment must be a positive whole number of days." };
      }
    }

    const query: InsightsQuery = { objectType: level };
    if (level !== "adaccount") query.objectId = objectId.trim();

    if (since && until) {
      query.since = since;
      query.until = until;
    } else if (preset) {
      query.datePreset = preset;
    }

    if (fields.trim()) query.fields = fields.trim();
    if (breakdowns.trim()) query.breakdowns = breakdowns.trim();
    if (timeIncrement.trim()) query.timeIncrement = Number(timeIncrement);

    return { query };
  };

  const buildAsyncRequest = (query: InsightsQuery): Record<string, unknown> => {
    const request: Record<string, unknown> = { objectType: query.objectType };
    if (query.objectId) request.objectId = query.objectId;
    if (query.datePreset) request.datePreset = query.datePreset;
    if (query.since) request.since = query.since;
    if (query.until) request.until = query.until;
    if (query.fields) {
      request.fields = query.fields
        .split(",")
        .map((f) => f.trim())
        .filter(Boolean);
    }
    if (query.breakdowns) {
      request.breakdowns = query.breakdowns
        .split(",")
        .map((b) => b.trim())
        .filter(Boolean);
    }
    if (query.timeIncrement) request.timeIncrement = query.timeIncrement;
    return request;
  };

  const handleRunSync = async () => {
    const resolved = resolveQuery();
    if ("error" in resolved) {
      setQueryError(resolved.error);
      return;
    }
    setQueryError(null);
    setSyncLoading(true);
    setResult(null);
    setResultKind(null);
    try {
      const response = await metaMarketing.insights(token, resolved.query);
      setResult(response);
      setResultKind("sync");
    } catch (err) {
      setQueryError(errorMessage(err, "Insights query failed."));
    } finally {
      setSyncLoading(false);
    }
  };

  const handleRunAsync = async () => {
    const resolved = resolveQuery();
    if ("error" in resolved) {
      setQueryError(resolved.error);
      return;
    }
    setQueryError(null);
    setAsyncRunning(true);
    setResult(null);
    setResultKind(null);
    setReportRunId(null);
    setProgress({ percent: 0, status: "Submitting report…" });

    const runToken = pollTokenRef.current + 1;
    pollTokenRef.current = runToken;

    try {
      const task = await metaMarketing.createInsightsReport(
        token,
        buildAsyncRequest(resolved.query)
      );
      if (pollTokenRef.current !== runToken) return;

      const reportId = task.task_id;
      setReportRunId(reportId);
      setProgress({ percent: 0, status: "Queued" });

      let finalResult: MetaInsightsResult | null = null;
      for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt += 1) {
        await sleep(POLL_INTERVAL_MS);
        if (pollTokenRef.current !== runToken) return;

        const status = await metaMarketing.insightsReportStatus(token, reportId);
        if (pollTokenRef.current !== runToken) return;

        setProgress({ percent: status.percentComplete, status: status.status });

        if (!status.isRunning) {
          if (/fail|error|cancel/i.test(status.status)) {
            throw new Error(`Async report ended with status: ${status.status}`);
          }
          finalResult = await metaMarketing.fetchInsightsReport(token, reportId);
          break;
        }
      }

      if (pollTokenRef.current !== runToken) return;
      if (!finalResult) {
        throw new Error(
          "Async report did not finish within the polling window. Run the sync report or retry later."
        );
      }
      setResult(finalResult);
      setResultKind("async");
      addToast("success", "Async insights report completed.");
    } catch (err) {
      if (pollTokenRef.current === runToken) {
        setQueryError(errorMessage(err, "Async insights report failed."));
      }
    } finally {
      if (pollTokenRef.current === runToken) setAsyncRunning(false);
    }
  };

  const controlsBusy = syncLoading || asyncRunning;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="min-w-0">
            <FieldLabel htmlFor="insights-level">Object level</FieldLabel>
            <DarkSelect
              id="insights-level"
              value={level}
              disabled={controlsBusy}
              onChange={(e) => setLevel(e.target.value as InsightsLevel)}
            >
              {LEVEL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </DarkSelect>
          </div>

          {level !== "adaccount" && (
            <div className="min-w-0">
              <Input
                label="Object ID"
                placeholder={`${level} ID`}
                mono
                value={objectId}
                onChange={setObjectId}
              />
            </div>
          )}

          <div className="min-w-0">
            <FieldLabel htmlFor="insights-preset">Date preset</FieldLabel>
            <DarkSelect
              id="insights-preset"
              value={preset}
              disabled={controlsBusy || Boolean(since && until)}
              onChange={(e) => setPreset(e.target.value)}
            >
              {PRESET_OPTIONS.map((option) => (
                <option key={option.value || "none"} value={option.value}>
                  {option.label}
                </option>
              ))}
            </DarkSelect>
          </div>

          <Input
            label="Since (YYYY-MM-DD)"
            type="date"
            value={since}
            onChange={setSince}
          />
          <Input
            label="Until (YYYY-MM-DD)"
            type="date"
            value={until}
            onChange={setUntil}
          />

          <div className="min-w-0 sm:col-span-2 lg:col-span-2">
            <Input
              label="Metrics fields (comma-separated)"
              mono
              value={fields}
              onChange={setFields}
            />
          </div>
          <Input
            label="Breakdowns (optional)"
            placeholder="age,gender,country"
            mono
            value={breakdowns}
            onChange={setBreakdowns}
          />
          <Input
            label="Time increment in days (optional)"
            type="number"
            placeholder="1"
            value={timeIncrement}
            onChange={setTimeIncrement}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 mt-4">
          <Button
            variant="primary"
            size="md"
            loading={syncLoading}
            disabled={asyncRunning}
            onClick={() => void handleRunSync()}
          >
            Run report
          </Button>
          <Button
            variant="violet"
            size="md"
            loading={asyncRunning}
            disabled={syncLoading}
            onClick={() => void handleRunAsync()}
          >
            Run async report
          </Button>
          <span className="text-caption" style={{ color: K.t3 }}>
            Sync returns immediately; async polls a Meta report run (up to{" "}
            {MAX_POLL_ATTEMPTS * (POLL_INTERVAL_MS / 1000)}s).
          </span>
        </div>

        {(asyncRunning || progress) && (
          <div
            className="mt-4"
            style={{
              padding: 14,
              background: K.oaasT,
              border: `1px solid ${K.oaas}`,
              borderRadius: "var(--r-md)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-caption font-semibold" style={{ color: K.t1 }}>
                Async report
                {reportRunId && (
                  <span className="font-mono font-normal ml-2" style={{ color: K.t3 }}>
                    run {reportRunId}
                  </span>
                )}
              </span>
              <span className="font-mono text-caption" style={{ color: K.tOaas }}>
                {progress ? `${progress.percent}% · ${progress.status}` : "Starting…"}
              </span>
            </div>
            <ProgressBar
              value={progress?.percent ?? 0}
              color={K.oaas}
              label="Async report completion"
            />
          </div>
        )}

        {queryError && (
          <div className="mt-4">
            <ErrorBanner message={queryError} />
          </div>
        )}
      </Card>

      {result && (
        <Card
          accent={resultKind === "async" ? K.oaas : K.blue}
          padding={16}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-small font-bold m-0" style={{ color: K.t1 }}>
              Report results
            </h3>
            {resultKind && (
              <span
                className="font-mono text-micro uppercase"
                style={{
                  color: resultKind === "async" ? K.tOaas : K.tBlue,
                  letterSpacing: "0.12em",
                }}
              >
                {resultKind === "async" ? "Asynchronous run" : "Synchronous query"}
              </span>
            )}
          </div>
          <InsightsResultTable result={result} />
        </Card>
      )}
    </div>
  );
}
