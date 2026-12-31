"use client";
import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatCard, Card, Button, StatusBadge, ProgressBar, ScrollableTable } from "@/components/ui";
import { useAuth } from "@/hooks/useAuth";
import { campaigns as campaignsApi, type Campaign } from "@/lib/api";
import { K } from "@/lib/kdls";
import { useRouter } from "next/navigation";
import { useSSE } from "@/hooks/useSSE";
import { EVENTS } from "@/lib/events";
import { useKikiStore } from "@/store";

const PLATFORM_COLORS: Record<string,string> = { meta:"#1877F2", google:"#4285F4", tiktok:"#FF0050", linkedin:"#0A66C2", youtube:"#FF0000", pinterest:"#E60023" };

function fmt(n: number) { return n >= 1000 ? `${(n / 1000).toFixed(1)}K` : n.toLocaleString(); }

export default function CampaignsPage() {
  const { token } = useAuth();
  const router = useRouter();
  const [campaignList, setCampaignList] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPlatform, setNewPlatform] = useState("meta");
  const [newBudget, setNewBudget] = useState(5000);

  useEffect(() => {
    if (!token) { router.push("/auth/login"); return; }
    campaignsApi.list(token).then(d => { setCampaignList(d.campaigns); setLoading(false); }).catch(() => setLoading(false));
  }, [token, router]);

  const { subscribe } = useSSE("/api/events", token ?? undefined);

  useEffect(() => {
    if (!token) return;
    const refresh = () => campaignsApi.list(token).then(d => setCampaignList(d.campaigns)).catch(() => {});
    const unsubs = [
      subscribe(EVENTS.CAMPAIGN_CREATED, refresh),
      subscribe(EVENTS.CAMPAIGN_UPDATED, refresh),
      subscribe(EVENTS.CAMPAIGN_PAUSED, refresh),
      subscribe(EVENTS.BID_PLACED, refresh),
      subscribe(EVENTS.BID_APPROVED, refresh),
      subscribe(EVENTS.BID_REJECTED, refresh),
    ];
    return () => unsubs.forEach(u => u());
  }, [token, subscribe]);

  const active = campaignList.filter(c => c.status === "active");
  const bestRoas = campaignList.length ? Math.max(...campaignList.map(c => c.roas)) : 0;
  const totalSpend = campaignList.reduce((s, c) => s + c.spend, 0);

  const handleCreate = async () => {
    if (!token || !newName.trim()) return;
    try {
      const c = await campaignsApi.create(token, { name: newName, platform: newPlatform, budget: newBudget });
      setCampaignList(prev => [...prev, c]);
      setCreating(false);
      setNewName("");
    } catch { /* ignore */ }
  };

  const handleToggle = async (c: Campaign) => {
    if (!token) return;
    const status = c.status === "active" ? "paused" : "active";
    try {
      await fetch(`/api/campaigns/${c.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status }),
      });
      setCampaignList(prev => prev.map(x => x.id === c.id ? { ...x, status } : x));
    } catch {}
  };

  const handleDelete = async (c: Campaign) => {
    if (!token) return;
    if (!confirm(`Delete campaign "${c.name}"?`)) return;
    try {
      await fetch(`/api/campaigns/${c.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      setCampaignList(prev => prev.filter(x => x.id !== c.id));
    } catch {}
  };

  return (
    <DashboardLayout>
      <div className="p-[clamp(14px,3vw,28px)] max-w-[1400px]">
        <div className="mb-[22px] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-mono font-bold text-lg text-t1 tracking-tight mb-1">Campaigns</h1>
            <p className="font-mono text-caption text-t3">
              {loading ? <span className="inline-flex items-center gap-1.5"><span className="animate-spin w-3 h-3 border-2 border-t-transparent rounded-full shrink-0" style={{ borderColor: `${K.blue}40`, borderTopColor: K.blue }} /><span className="font-mono text-caption text-t3">Loading...</span></span> : `${campaignList.length} campaigns · ${active.length} active`}
            </p>
          </div>
          <div className="page-header-actions">
            <Button size="sm" onClick={() => setCreating(true)}>+ New Campaign</Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <StatCard label="Active Campaigns" value={String(active.length)} accent={K.mint} loading={loading} />
          <StatCard label="Best ROAS" value={`${bestRoas.toFixed(2)}×`} accent={K.mint} loading={loading} />
          <StatCard label="Total Spend" value={`$${fmt(totalSpend)}`} accent={K.blue} loading={loading} />
          <StatCard label="Total Budget" value={`$${fmt(campaignList.reduce((s, c) => s + c.budget, 0))}`} accent={K.teal} loading={loading} />
        </div>

        {creating && (
          <div className="mb-4 p-5 bg-koaas/10 border border-koaas/40 rounded-kdls">
            <div className="page-header-row">
              <span className="font-mono text-small font-bold text-koaas">⬡ New Campaign</span>
              <Button size="xs" variant="ghost" onClick={() => setCreating(false)}>✕</Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-[1fr_120px_120px] gap-[10px] mb-[10px]">
              <input placeholder="Campaign name" value={newName} onChange={e => setNewName(e.target.value)}
                className="bg-g850 border border-control rounded-kdls px-3 py-[10px] font-sans text-small text-t1 outline-none focus:border-kblue" />
              <select value={newPlatform} onChange={e => setNewPlatform(e.target.value)}
                className="bg-g850 border border-control rounded-kdls px-3 py-[10px] font-mono text-caption text-t1 outline-none">
                {["meta","google","tiktok","linkedin","youtube","pinterest"].map(p => <option key={p} value={p}>{p}</option>)}
              </select>
              <input type="number" placeholder="Budget" value={newBudget} onChange={e => setNewBudget(Number(e.target.value))}
                className="bg-g850 border border-control rounded-kdls px-3 py-[10px] font-mono text-caption text-t1 outline-none" />
            </div>
            <div className="page-header-actions">
              <Button variant="violet" size="md" onClick={handleCreate}>Create Campaign →</Button>
              <Button variant="ghost" size="md" onClick={() => setCreating(false)}>Cancel</Button>
            </div>
          </div>
        )}

        <Card padding={0}>
          <div className="px-5 py-3 border-b border-g800 flex items-center justify-between gap-2 flex-wrap">
            <span className="font-mono text-small font-bold text-t1">All Campaigns</span>
          </div>
          <ScrollableTable>
          <div className="grid grid-cols-[1fr_90px_80px_80px_80px_90px_90px] gap-[10px] px-5 py-2 border-b border-g800 bg-g950 min-w-[760px]">
            {["NAME","STATUS","ROAS","SPEND","BUDGET","PLATFORM","ACTIONS"].map(h => (
              <span key={h} className="font-mono text-caption tracking-widest text-t4">{h}</span>
            ))}
          </div>
          {campaignList.map(c => {
            const rc = c.roas >= 4 ? "text-kmint" : c.roas >= 2 ? "text-kwarn" : "text-t3";
            return (
              <div key={c.id}
                className="grid grid-cols-[1fr_90px_80px_80px_80px_90px_90px] gap-[10px] px-5 py-3 border-b border-g900 items-center">
                <div>
                  <p className="font-mono text-caption font-bold text-t1 mb-[3px]">{c.name}</p>
                  {c.budget > 0 && <ProgressBar value={(c.spend / c.budget) * 100} color={K.blue} height={2} label={`${c.name} budget used`} />}
                </div>
                <StatusBadge status={c.status} />
                <span className={`font-mono text-xs font-bold ${rc}`}>{c.roas > 0 ? `${c.roas}×` : "—"}</span>
                <span className="font-mono text-caption text-t2">{c.spend > 0 ? `$${fmt(c.spend)}` : "—"}</span>
                <span className="font-mono text-caption text-t2">${fmt(c.budget)}</span>
                <span className="w-4 h-4 rounded-kdls inline-flex items-center justify-center font-mono text-caption font-bold"
                  style={{ background: `${PLATFORM_COLORS[c.platform] || K.g800}18`, color: PLATFORM_COLORS[c.platform] || K.t2 }}>
                  {c.platform[0]?.toUpperCase()}
                </span>
                <div className="flex items-center gap-1">
                  <Button size="xs" variant="ghost" onClick={() => handleToggle(c)}>{c.status === "active" ? "Pause" : "Resume"}</Button>
                  <Button size="xs" variant="ghost" onClick={() => handleDelete(c)} style={{ color: K.danger }}>Delete</Button>
                </div>
              </div>
            );
          })}
          {loading && [1,2,3].map(i => (
            <div key={i} className="px-5 py-3 border-b border-g900">
              <div className="h-[14px] w-1/2 bg-g850 rounded-kdls mb-[6px]" />
              <div className="h-[3px] w-[70%] bg-g850 rounded-kdls" />
            </div>
          ))}
          </ScrollableTable>
        </Card>
      </div>
    </DashboardLayout>
  );
}
