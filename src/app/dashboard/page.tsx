"use client";
import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatCard, Card, Badge, Button, AIThinking, ProgressBar, StatusBadge, ScrollableTable } from "@/components/ui";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { OnboardingChecklist } from "@/components/dashboard/OnboardingChecklist";
import { WelcomeOverlay } from "@/components/dashboard/WelcomeOverlay";
import { useKikiStore } from "@/store";
import { useAuth } from "@/hooks/useAuth";
import { useSSE } from "@/hooks/useSSE";
import { dashboard, type DashboardData } from "@/lib/api";
import { K, textSafe } from "@/lib/kdls";
import { EVENTS } from "@/lib/events";
import { useRouter } from "next/navigation";

interface SyncBrainStats {
  routingPerMin: number;
  totalTokens: number;
  agentTypes: Array<{ type: string; count: number }>;
}

interface SignalStats {
  totalSignals: number;
  todaySignals: number;
  processedSignals: number;
  avgPredictedLTV: number;
  processingRate: string;
}

function fmt(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

export default function DashboardPage() {
  const { agents: storeAgents, walletBalance, addToast } = useKikiStore();
  const { token } = useAuth();
  const router = useRouter();
  const { connected, subscribe } = useSSE("/api/events", token ?? undefined);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [syncbrainStats, setSyncbrainStats] = useState<SyncBrainStats | null>(null);
  const [signalStats, setSignalStats] = useState<SignalStats | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSeedDemo = async () => {
    if (!token) return;
    setSeeding(true);
    try {
      const res = await fetch("/api/seed", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ confirm: true }),
      });
      const d = await res.json();
      if (d.ok) {
        addToast("success", "Demo data loaded! Refreshing...");
        dashboard.get(token).then((next) => { setData(next); setSeeding(false); }).catch(() => setSeeding(false));
      } else {
        addToast("error", d.error || "Failed to seed demo data");
        setSeeding(false);
      }
    } catch {
      addToast("error", "Failed to seed demo data");
      setSeeding(false);
    }
  };

  useEffect(() => {
    if (!token) { router.push("/auth/login"); return; }
    dashboard.get(token)
      .then((d) => { setData(d); setLoading(false); setLastUpdate(new Date()); })
      .catch((err) => { setError(err?.message || "Failed to load dashboard data"); setLoading(false); });
  }, [token, router]);

  useEffect(() => {
    if (!token) return;
    const iv = setInterval(() => {
      dashboard.get(token).then((d) => { setData(d); setLastUpdate(new Date()); }).catch(() => {});
    }, 30000);
    return () => clearInterval(iv);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    fetch("/api/syncbrain", { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setSyncbrainStats(d); })
      .catch((err) => { setError(err?.message || "Failed to load SyncBrain stats"); });
  }, [token]);

  useEffect(() => {
    if (!token) return;
    fetch("/api/signals", { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setSignalStats(d); })
      .catch((err) => { setError(err?.message || "Failed to load signal stats"); });
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const refresh = () => dashboard.get(token).then((d) => { setData(d); setLastUpdate(new Date()); }).catch(() => {});
    const unsubs = [
      subscribe(EVENTS.AGENT_STARTED, (payload) => {
        const p = payload as { agentType?: string };
        addToast("info", `${p?.agentType || "Agent"} started`);
        refresh();
      }),
      subscribe(EVENTS.AGENT_COMPLETED, (payload) => {
        const p = payload as { agentType?: string };
        addToast("info", `${p?.agentType || "Agent"} cycle completed`);
        refresh();
      }),
      subscribe(EVENTS.AGENT_ERROR, (payload) => {
        const p = payload as { agentType?: string };
        addToast("error", `${p?.agentType || "Agent"} error`);
        refresh();
      }),
      subscribe(EVENTS.BID_PLACED, () => refresh()),
      subscribe(EVENTS.SIGNAL_ENRICHED, () => refresh()),
    ];
    return () => unsubs.forEach((u) => u?.());
  }, [token, subscribe, addToast]);

  const agents = data?.agents || storeAgents;
  const balance = data?.wallet?.balance || walletBalance;
  const cardCount = data?.wallet?.cards ?? 0;

  const handleToggleAgent = async (id: string, status: string) => {
    if (!token) return;
    const next = status === "running" ? "paused" : "running";
    try {
      const res = await fetch("/api/agents", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id, status: next }),
      });
      if (res.ok) {
        addToast("success", `Agent set to ${next}`);
        dashboard.get(token).then((d) => { setData(d); setLastUpdate(new Date()); }).catch(() => {});
      } else {
        addToast("error", "Failed to update agent");
      }
    } catch {
      addToast("error", "Failed to update agent");
    }
  };

  const enrichmentRate = signalStats && signalStats.totalSignals > 0
    ? Math.round(((signalStats.processedSignals ?? 0) / Math.max(signalStats.totalSignals, 1)) * 1000) / 10
    : null;
  const avgLtvSignal = signalStats && signalStats.totalSignals > 0 ? Math.round(signalStats.avgPredictedLTV || 0) : null;
  const fraudBlockedToday = data?.system?.fraudBlocked ?? null;

  return (
    <DashboardLayout>
      <WelcomeOverlay />
      <div className="mx-auto max-w-[1440px] space-y-6 p-4 sm:p-6 lg:p-8">
        {/* Header */}
        <div className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-end sm:justify-between" style={{ borderColor: K.g700 }}>
          <div className="min-w-0">
            <p className="mb-2 text-caption font-semibold uppercase tracking-[0.14em]" style={{ color: K.t3 }}>Operations overview</p>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl" style={{ color: K.t1 }}>Command Center</h1>
            <p className="mt-2 text-sm" style={{ color: K.t2 }}>
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-t-transparent" style={{ borderColor: `${K.blue}35`, borderTopColor: K.blue }} />
                  Loading live workspace data...
                </span>
              ) : (
                <>
                  Live system status: <span style={{ color: K.t1, fontWeight: 500 }}>{data?.system?.status || "nominal"}</span>
                  {" · "}{data?.system?.agentsRunning || 0} agents active
                  {" · "}Updated {lastUpdate.toLocaleTimeString()}
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Badge color={connected ? K.mint : K.warn} dot pulse={connected}>{connected ? "Live stream connected" : "Stream standby"}</Badge>
            <Button size="sm" variant="secondary" onClick={() => token && dashboard.get(token).then((d) => { setData(d); setLastUpdate(new Date()); })}>Refresh</Button>
          </div>
        </div>

        {error && (
          <div className="rounded-md px-4 py-3" style={{ background: `${K.danger}10`, border: `1px solid ${K.danger}35` }}>
            <p className="text-sm font-medium" style={{ color: K.tDanger }}>{error}</p>
          </div>
        )}

        <OnboardingChecklist />

        {/* KPI Row */}
        <ErrorBoundary>
          <section aria-label="Key metrics">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold" style={{ color: K.t1 }}>Performance summary</h2>
              <p className="text-xs" style={{ color: K.t3 }}>Real-time operational metrics</p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Platform ROAS" value={data ? `${data.kpis.roas.value}×` : "—"} delta={data?.kpis.roas.delta ?? undefined} accent={K.mint} loading={loading} />
              <StatCard label="Total Ad Spend" value={data ? `$${fmt(data.kpis.spend.value)}` : "—"} delta={data?.kpis.spend.delta ?? undefined} accent={K.blue} loading={loading} />
              <StatCard label="Avg LTV Signal" value={data ? `$${data.kpis.ltv.value}` : "—"} delta={data?.kpis.ltv.delta ?? undefined} accent={K.gold} loading={loading} />
              <StatCard label="Wallet Balance" value={`$${fmt(balance)}`} accent={K.gold} sub={data ? `${cardCount} virtual card(s)` : undefined} loading={loading} />
            </div>
          </section>
        </ErrorBoundary>

        {/* Main Grid */}
        <ErrorBoundary>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Card padding={0} className="xl:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4" style={{ borderColor: K.g700 }}>
                <div>
                  <h2 className="text-base font-semibold" style={{ color: K.t1 }}>Active campaigns</h2>
                  <p className="mt-1 text-sm" style={{ color: K.t3 }}>Performance and budget pacing across live campaigns.</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => router.push("/dashboard/campaigns")}>View all campaigns</Button>
              </div>
              <ScrollableTable>
                <div className="min-w-[620px]">
                  <div className="grid grid-cols-[minmax(220px,1.6fr)_120px_90px_100px] gap-4 border-b px-5 py-3" style={{ borderColor: K.g700, background: K.g950 }}>
                    {["Campaign", "Status", "ROAS", "Spend"].map((h) => (
                      <span key={h} className="text-caption font-semibold uppercase tracking-[0.08em]" style={{ color: K.t3 }}>{h}</span>
                    ))}
                  </div>
                  {(data?.campaigns || []).slice(0, 6).map((c, i) => (
                    <button
                      key={i}
                      type="button"
                      className="grid w-full grid-cols-[minmax(220px,1.6fr)_120px_90px_100px] gap-4 border-b px-5 py-4 text-left transition-colors last:border-b-0 hover:bg-black/[0.015]"
                      style={{ borderColor: K.g800 }}
                      onClick={() => router.push("/dashboard/campaigns")}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium" style={{ color: K.t1 }}>{c.name}</p>
                        <div className="mt-2 flex items-center gap-3">
                          <div className="min-w-0 flex-1">
                            <ProgressBar value={c.budget > 0 ? (c.spend / c.budget) * 100 : 0} color={K.blue} height={4} label={`${c.name} budget used`} />
                          </div>
                          <span className="shrink-0 text-xs tabular-nums" style={{ color: K.t3 }}>{c.budget > 0 ? Math.round((c.spend / c.budget) * 100) : 0}%</span>
                        </div>
                      </div>
                      <div className="flex items-center"><StatusBadge status={c.status} /></div>
                      <span className="flex items-center text-sm font-semibold tabular-nums" style={{ color: c.roas >= 4 ? K.tMint : c.roas >= 2 ? K.tWarn : K.tDanger }}>{c.roas}×</span>
                      <span className="flex items-center text-sm tabular-nums" style={{ color: K.t2 }}>${fmt(c.spend)}</span>
                    </button>
                  ))}
                  {!loading && (data?.campaigns || []).length === 0 && (
                    <div className="px-5 py-10 text-center">
                      <p className="text-sm font-medium" style={{ color: K.t1 }}>No campaigns yet</p>
                      <p className="mt-1 text-sm" style={{ color: K.t3 }}>Create or sync campaigns to see performance here.</p>
                    </div>
                  )}
                  {loading && [1, 2, 3].map((i) => (
                    <div key={i} className="border-b px-5 py-4 last:border-b-0" style={{ borderColor: K.g800 }}>
                      <div className="h-4 w-[45%] rounded bg-black/[0.06]" />
                      <div className="mt-3 h-2 w-[75%] rounded bg-black/[0.04]" />
                    </div>
                  ))}
                </div>
              </ScrollableTable>
            </Card>

            <Card padding={0}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4" style={{ borderColor: K.g700 }}>
                <div>
                  <h2 className="text-base font-semibold" style={{ color: K.t1 }}>AI agents</h2>
                  <p className="mt-1 text-sm" style={{ color: K.t3 }}>Automation health and current workload.</p>
                </div>
                <Badge color={K.mint} dot pulse>{agents.filter((a: Record<string, unknown>) => a.status === "running").length} running</Badge>
              </div>
              <div className="space-y-3 p-4">
                {agents.map((agent: Record<string, unknown>) => (
                  <div key={agent.id as string} className="rounded-lg border p-4" style={{ borderColor: K.g700, background: K.g950 }}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: agent.color as string }} />
                          <p className="truncate text-sm font-semibold" style={{ color: K.t1 }}>{agent.name as string}</p>
                        </div>
                        <p className="mt-1 text-xs leading-5" style={{ color: K.t3 }}>{agent.task as string}</p>
                      </div>
                      <StatusBadge status={agent.status as string} />
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium" style={{ color: textSafe(agent.color as string) }}>{agent.metric as string}</span>
                      <Button size="xs" variant="ghost" onClick={() => handleToggleAgent(agent.id as string, agent.status as string)}>
                        {agent.status === "running" ? "Pause" : "Resume"}
                      </Button>
                    </div>
                  </div>
                ))}
                {!loading && agents.length === 0 && (
                  <p className="py-6 text-center text-sm" style={{ color: K.t3 }}>No agents available.</p>
                )}
              </div>
            </Card>
          </div>
        </ErrorBoundary>

        {/* Secondary Grid */}
        <ErrorBoundary>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
            <Card padding={20}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-caption font-semibold uppercase tracking-[0.1em]" style={{ color: K.t3 }}>SyncBrain</p>
                  <h3 className="mt-1 text-base font-semibold" style={{ color: K.t1 }}>AI routing</h3>
                </div>
                <Badge color={connected ? K.green : K.t3} dot pulse={connected}>{connected ? "Live" : "Standby"}</Badge>
              </div>
              <div className="mt-4">
                {connected ? (
                  <AIThinking label="Routing tasks across available AI models..." />
                ) : (
                  <p className="text-sm leading-6" style={{ color: K.t3 }}>Live routing activity will appear here when the event stream is connected.</p>
                )}
              </div>
              <div className="mt-4 space-y-3">
                {[
                  { l: "Agent actions (1h)", v: syncbrainStats ? String(syncbrainStats.routingPerMin ?? 0) : "—" },
                  { l: "Active agent types", v: syncbrainStats?.agentTypes ? String(syncbrainStats.agentTypes.reduce((s, a) => s + a.count, 0)) : "—" },
                  { l: "Tokens today", v: syncbrainStats ? fmt(syncbrainStats.totalTokens ?? 0) : "—" },
                ].map((m) => (
                  <div key={m.l} className="flex items-center justify-between gap-3 border-b pb-2 last:border-b-0 last:pb-0" style={{ borderColor: K.g800 }}>
                    <span className="text-sm" style={{ color: K.t3 }}>{m.l}</span>
                    <span className="text-sm font-semibold tabular-nums" style={{ color: K.t1 }}>{m.v}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4">
                <Button size="sm" variant="ghost" onClick={() => router.push("/dashboard/syncbrain")}>Open SyncBrain</Button>
              </div>
            </Card>

            <Card padding={20}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-caption font-semibold uppercase tracking-[0.1em]" style={{ color: K.t3 }}>Signals</p>
                  <h3 className="mt-1 text-base font-semibold" style={{ color: K.t1 }}>Signal quality</h3>
                </div>
                <Badge color={connected ? K.teal : K.t3} dot pulse={connected}>{connected ? "Live" : "Standby"}</Badge>
              </div>
              <div className="mt-5 space-y-4">
                {[
                  { l: "Enrichment rate", c: K.mint, display: enrichmentRate !== null ? `${enrichmentRate}%` : "—", bar: enrichmentRate },
                  { l: "Average LTV", c: K.gold, display: avgLtvSignal !== null ? `$${avgLtvSignal}` : "—", bar: null },
                  { l: "Today's signals", c: K.blue, display: signalStats ? String(signalStats.todaySignals) : "—", bar: null },
                  { l: "Fraud blocked today", c: K.danger, display: fraudBlockedToday !== null ? String(fraudBlockedToday) : "—", bar: null },
                ].map((m) => (
                  <div key={m.l}>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <span className="text-sm" style={{ color: K.t3 }}>{m.l}</span>
                      <span className="text-sm font-semibold tabular-nums" style={{ color: textSafe(m.c) }}>{m.display}</span>
                    </div>
                    {m.bar !== null && <ProgressBar value={Math.min(100, m.bar)} color={m.c} height={6} label={`${m.l} metric`} />}
                  </div>
                ))}
              </div>
            </Card>

            <Card padding={20}>
              <p className="text-caption font-semibold uppercase tracking-[0.1em]" style={{ color: K.t3 }}>Quick actions</p>
              <h3 className="mt-1 text-base font-semibold" style={{ color: K.t1 }}>Getting started</h3>
              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  onClick={handleSeedDemo}
                  disabled={seeding}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-3 text-left transition-colors hover:bg-black/[0.02] disabled:opacity-60"
                  style={{ borderColor: K.control, background: K.g950 }}
                >
                  <div>
                    <p className="text-sm font-medium" style={{ color: K.t1 }}>{seeding ? "Loading demo data..." : "Load demo data"}</p>
                    <p className="mt-0.5 text-xs" style={{ color: K.t3 }}>Populate the workspace with sample records.</p>
                  </div>
                  <span className="text-sm" style={{ color: K.tGold }}>↻</span>
                </button>
                {[
                  { label: "Connect your first ad account", description: "Link a platform to start syncing.", href: "/dashboard/guides/connect-accounts" },
                  { label: "Run your first bid cycle", description: "Validate automated bidding flow.", href: "/dashboard/guides/first-bid-cycle" },
                  { label: "Set up LTV enrichment", description: "Improve signal quality and outcomes.", href: "/dashboard/guides/ltv-enrichment" },
                ].map((g) => (
                  <button
                    key={g.href}
                    type="button"
                    onClick={() => router.push(g.href)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-3 text-left transition-colors hover:bg-black/[0.02]"
                    style={{ borderColor: K.control, background: "transparent" }}
                  >
                    <div>
                      <p className="text-sm font-medium" style={{ color: K.t1 }}>{g.label}</p>
                      <p className="mt-0.5 text-xs" style={{ color: K.t3 }}>{g.description}</p>
                    </div>
                    <span className="text-sm" style={{ color: K.t3 }}>→</span>
                  </button>
                ))}
              </div>
            </Card>

            <Card padding={20} accent={K.gold}>
              <p className="text-caption font-semibold uppercase tracking-[0.1em]" style={{ color: K.t3 }}>Wallet</p>
              <h3 className="mt-1 text-base font-semibold" style={{ color: K.t1 }}>Available balance</h3>
              <div className="mt-5">
                <p className="text-3xl font-semibold tracking-tight tabular-nums" style={{ color: K.t1 }}>${fmt(balance)}</p>
                <p className="mt-2 text-sm" style={{ color: K.t3 }}>{cardCount} virtual card{cardCount === 1 ? "" : "s"} issued</p>
              </div>
              <div className="mt-6 rounded-lg border p-4" style={{ borderColor: K.g700, background: K.g950 }}>
                <div className="flex items-center justify-between text-sm">
                  <span style={{ color: K.t3 }}>Funding status</span>
                  <span className="font-medium" style={{ color: K.tMint }}>Ready</span>
                </div>
                <p className="mt-2 text-xs leading-5" style={{ color: K.t3 }}>Manage top-ups, cards, and billing controls from the wallet.</p>
              </div>
              <div className="mt-5 flex flex-wrap gap-3">
                <Button variant="primary" size="sm" onClick={() => router.push("/dashboard/wallet")}>Top up</Button>
                <Button variant="ghost" size="sm" onClick={() => router.push("/dashboard/wallet")}>View details</Button>
              </div>
            </Card>
          </div>
        </ErrorBoundary>
      </div>
    </DashboardLayout>
  );
}

