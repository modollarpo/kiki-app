"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, Badge, Button, ProgressBar } from "@/components/ui";
import { useAuth } from "@/hooks/useAuth";
import { ai, transcribe, translate, type ChatMessage } from "@/lib/api";
import { K } from "@/lib/kdls";
import { UpgradePrompt } from "@/components/ui";

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  model?: string;
  tokens?: number;
  timestamp: Date;
}

interface SyncBrainStats {
  routingPerMin: number;
  totalTokens: number;
  totalSpend: number;
  walletBalance: number;
  activeCampaigns: number;
  recentActions: Array<{ type: string; details: string; time: string }>;
  agentTypes: Array<{ type: string; count: number }>;
}

const formatCompactMoney = (n: number): string => {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toLocaleString()}`;
};

function SidebarStatRow({ label, value, sub, accent }: {
  label: string;
  value: string;
  sub?: string;
  accent?: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "10px 14px" }}>
      <div>
        <div style={{ fontFamily: K.mono, fontSize: "var(--fs-micro)", letterSpacing: "0.18em", color: K.t4, textTransform: "uppercase" }}>{label}</div>
        {sub && <div style={{ fontFamily: K.mono, fontSize: "var(--fs-micro)", color: K.t4, marginTop: 2 }}>{sub}</div>}
      </div>
      <div style={{ fontFamily: K.mono, fontSize: "var(--fs-h2)", fontWeight: 700, color: accent || K.t1, flexShrink: 0 }}>{value}</div>
    </div>
  );
}

export default function SyncBrainPage() {
  const { token, user } = useAuth();
  const plan = user?.plan || "starter";

  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content: "I'm SyncBrain — your AI intelligence layer. I can analyze campaign performance, optimize budgets, predict LTV, and provide real-time insights. Ask me anything about your advertising data.",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [stats, setStats] = useState<SyncBrainStats | null>(null);
  const [totalTokens, setTotalTokens] = useState(0);
  const [recording, setRecording] = useState(false);
  const [translatingIndex, setTranslatingIndex] = useState<number | null>(null);
  const [translations, setTranslations] = useState<Record<number, string>>({});
  const [targetLang, setTargetLang] = useState("es");
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);

  const LANGUAGES: { code: string; label: string }[] = [
    { code: "es", label: "Spanish" },
    { code: "fr", label: "French" },
    { code: "de", label: "German" },
    { code: "it", label: "Italian" },
    { code: "pt", label: "Portuguese" },
    { code: "zh", label: "Chinese" },
    { code: "ja", label: "Japanese" },
    { code: "ar", label: "Arabic" },
  ];
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) setLangOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fetchStats = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch("/api/syncbrain", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch {
      // keep existing
    }
  }, [token]);

  useEffect(() => {
    fetchStats();
    const iv = setInterval(fetchStats, 10000);
    return () => clearInterval(iv);
  }, [fetchStats]);

  const startRecording = useCallback(async () => {
    if (!token) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        if (blob.size < 100) return;
        try {
          const result = await transcribe.audio(token, blob, "recording.webm");
          setInput(prev => (prev ? prev + " " : "") + result.text);
        } catch {
          // silently fail
        }
      };
      mediaRecorder.start();
      setRecording(true);
    } catch {
      // mic permission denied or unavailable
    }
  }, [token]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  }, []);

  const toggleRecording = useCallback(() => {
    if (recording) stopRecording();
    else startRecording();
  }, [recording, startRecording, stopRecording]);

  const send = useCallback(async () => {
    if (!input.trim() || thinking) return;
    const q = input.trim();
    setInput("");
    const userMsg: ChatMsg = { role: "user", content: q, timestamp: new Date() };
    setMessages(prev => [...prev, userMsg]);
    setThinking(true);

    try {
      const chatMessages: ChatMessage[] = messages.map(m => ({ role: m.role, content: m.content }));
      chatMessages.push({ role: "user", content: q });

      const res = await ai.chat(token, {
        messages: chatMessages,
        model: "mini",
        taskType: q.toLowerCase().includes("creative") ? "creative" : q.toLowerCase().includes("analy") ? "analysis" : "general",
      });

      setMessages(prev => [...prev, {
        role: "assistant",
        content: res.content,
        model: res.model,
        tokens: res.usage?.total_tokens,
        timestamp: new Date(),
      }]);
      setTotalTokens(prev => prev + (res.usage?.total_tokens || 0));
    } catch {
      const fallback = generateFallbackResponse(q, stats);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: fallback,
        model: "local-heuristic",
        timestamp: new Date(),
      }]);
    }
    setThinking(false);
  }, [input, thinking, messages, stats, token]);

  const handleTranslate = useCallback(async (index: number, lang: string) => {
    if (!token) return;
    setTranslatingIndex(index);
    try {
      const msg = messages[index];
      if (!msg) return;
      const result = await translate.text(token, { text: msg.content, target: lang });
      setTranslations(prev => ({ ...prev, [index]: result.translatedText }));
    } catch {
      setTranslations(prev => ({ ...prev, [index]: "(Translation unavailable)" }));
    }
    setTranslatingIndex(null);
  }, [token, messages]);

  const quickPrompts = [
    "Analyze my campaign ROAS trends",
    "How should I allocate budget across platforms?",
    "What's driving conversions today?",
    "Compare Meta vs Google performance",
    "Predict next week's spend",
    "Flag any anomalies in my data",
  ];

  if (plan === "starter") {
    return (
      <DashboardLayout>
        <div className="p-[clamp(14px,3vw,28px)] max-w-[1400px]">
          <UpgradePrompt
            title="SyncBrain™ — Growth Plan Feature"
            description="SyncBrain provides AI-powered campaign intelligence, real-time analysis, and model routing. Upgrade to Growth to unlock this feature."
            plan="growth"
          />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="flex flex-col lg:grid lg:grid-cols-[1fr_380px] gap-4 h-[calc(100dvh-56px)] max-w-[1400px] p-[clamp(14px,3vw,28px)]">
        {/* Chat Panel */}
        <div className="flex flex-col overflow-hidden">
          <div className="mb-4">
            <h1 className="font-mono font-bold text-lg text-t1 tracking-tight mb-1">SyncBrain™</h1>
            <p className="font-mono text-caption text-t3">AI-powered campaign intelligence · Voice input via Groq Whisper · Translation via LibreTranslate + Azure AI Translator</p>
          </div>

          <Card accent={K.green} className="flex flex-col overflow-hidden flex-1">
            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 px-5">
              {messages.map((m, i) => (
                <div key={i} className={`flex mb-3.5 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className="max-w-[80%] p-3 px-4 rounded-sm"
                    style={{
                      background: m.role === "user" ? K.blueD : K.g850,
                      border: `1px solid ${m.role === "user" ? K.blue + "40" : K.control}`,
                    }}
                  >
                    <p className="font-sans text-small leading-relaxed whitespace-pre-wrap" style={{ color: m.role === "user" ? K.blue4 : K.t2 }}>{m.content}</p>
                    <div className="mt-2 flex gap-2 items-center flex-wrap">
                      {m.model && (
                        <>
                          <Badge color={m.model.includes("4o") && !m.model.includes("mini") ? K.gold : K.mint} dot>{m.model}</Badge>
                          {m.tokens && <span className="font-mono text-caption text-t4">{m.tokens} tokens</span>}
                        </>
                      )}
                      {m.role === "assistant" && (
                        <div ref={langRef} className="relative inline-flex">
                          <button
                            onClick={() => { setTargetLang("es"); setLangOpen(prev => !prev); }}
                            className="font-mono text-caption px-2 py-0.5 rounded-sm cursor-pointer whitespace-nowrap"
                            style={{ background: K.g800, border: `1px solid ${K.control}`, color: K.t3 }}
                            title="Translate"
                          >
                            {translatingIndex === i ? "..." : "🌐"}
                          </button>
                          {langOpen && (
                            <div
                              className="absolute bottom-full left-0 mb-1 z-50 rounded-sm overflow-hidden"
                              style={{ background: K.g850, border: `1px solid ${K.control}` }}
                            >
                              {LANGUAGES.map(l => (
                                <button
                                  key={l.code}
                                  onClick={() => { handleTranslate(i, l.code); setLangOpen(false); }}
                                  className="block w-full text-left font-mono text-caption px-3 py-1.5 cursor-pointer whitespace-nowrap"
                                  style={{ color: l.code === targetLang ? K.mint : K.t3 }}
                                  onMouseEnter={e => (e.currentTarget.style.background = K.g800)}
                                  onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                                >
                                  {l.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    {translations[i] && (
                      <div className="mt-1.5 pt-1.5" style={{ borderTop: `1px solid ${K.control}40` }}>
                        <p className="font-sans text-caption italic" style={{ color: K.t3 }}>{translations[i]}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {thinking && (
                <div className="flex gap-[5px] py-2.5 px-3.5 w-fit rounded-sm" style={{ background: K.g850, border: `1px solid ${K.green}30` }}>
                  {[0, 1, 2].map(i => <span key={i} className="animate-kdls-pulse w-1.5 h-1.5 rounded-full" style={{ background: K.green, animationDelay: `${i * 0.2}s` }} />)}
                  <span className="font-mono text-caption ml-1.5" style={{ color: K.tGreen }}>Thinking...</span>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Quick prompts */}
            <div className="flex gap-1.5 overflow-x-auto py-2 px-4" style={{ borderTop: `1px solid ${K.g800}` }}>
              {quickPrompts.map(s => (
                <button key={s} onClick={() => setInput(s)}
                  className="font-mono text-caption px-3 py-[5px] rounded-full flex-shrink-0 whitespace-nowrap cursor-pointer"
                  style={{ background: K.g850, border: `1px solid ${K.control}`, color: K.t3 }}>
                  {s}
                </button>
              ))}
            </div>

            {/* Input */}
            <div className="flex gap-2 py-3 px-4" style={{ borderTop: `1px solid ${K.g800}` }}>
              <input
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && send()}
                placeholder="Ask SyncBrain anything..."
                className="flex-1 font-sans text-small px-4 py-[11px] rounded-sm outline-none"
                style={{ background: K.g800, border: `1px solid ${K.control}`, color: K.t1 }}
              />
              <button
                onClick={toggleRecording}
                title={recording ? "Stop recording" : "Start voice input"}
                className="font-mono text-caption px-3 py-[11px] rounded-sm cursor-pointer whitespace-nowrap"
                style={{
                  background: recording ? K.danger : K.g850,
                  border: recording ? `1px solid ${K.danger}` : `1px solid ${K.control}`,
                  color: recording ? "white" : K.t3,
                  minWidth: 44,
                }}
              >
                {recording ? "◉" : "🎤"}
              </button>
              <Button onClick={send} loading={thinking}>Send →</Button>
            </div>
          </Card>
        </div>

        {/* Sidebar Stats */}
        <div className="flex flex-col gap-3 overflow-y-auto">
          <SidebarStatRow label="Agent Actions/hr" value={String(stats?.routingPerMin || 0)} sub={`${stats?.activeCampaigns || 0} active campaigns`} accent={K.green} />
          <SidebarStatRow label="Total Tokens Today" value={`${((stats?.totalTokens || 0) / 1000).toFixed(1)}K`} sub="AI model usage" accent={K.blue} />
          <SidebarStatRow label="Wallet Balance" value={formatCompactMoney(stats?.walletBalance || 0)} sub={`$${(stats?.totalSpend || 0).toLocaleString()} managed spend`} accent={K.teal} />

          <Card accent={K.blue}>
            <h3 className="font-mono font-bold text-xs text-t1 mb-3">Agent Distribution</h3>
            {(() => {
              const types = stats?.agentTypes ?? [];
              const total = types.reduce((s, a) => s + a.count, 0);
              if (total === 0) {
                return <p className="font-mono text-caption text-t3 text-center">No agents configured</p>;
              }
              return types.map(a => {
                const pct = Math.round((a.count / total) * 100);
                return (
                  <div key={a.type} className="mb-3">
                    <div className="flex justify-between mb-[3px]">
                      <span className="font-mono text-caption text-t2 capitalize">{a.type}</span>
                      <span className="font-mono text-caption font-bold text-t1">{a.count} · {pct}%</span>
                    </div>
                    <ProgressBar value={pct} max={100} color={K.blue} height={3} glow label={`${a.type} share`} />
                  </div>
                );
              });
            })()}
          </Card>

          <Card accent={K.teal}>
            <h3 className="font-mono font-bold text-xs text-t1 mb-3">Recent Agent Actions</h3>
            {stats?.recentActions && stats.recentActions.length > 0 ? (
              stats.recentActions.slice(0, 5).map((action, i) => (
                <div key={i} className="flex items-center gap-2 py-2" style={{ borderBottom: `1px solid ${K.g800}` }}>
                  <Badge color={K.teal} dot>{action.type}</Badge>
                  <span className="font-mono text-caption text-t2 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">{action.details}</span>
                </div>
              ))
            ) : (
              <div className="py-3 text-center">
                <span className="font-mono text-caption text-t4">No recent actions</span>
              </div>
            )}
          </Card>

          <Card>
            <h3 className="font-mono font-bold text-xs text-t1 mb-3">SyncBrain can help with</h3>
            {[
              "Campaign performance analysis",
              "Budget optimization recommendations",
              "LTV prediction and segmentation",
              "Cross-platform signal routing",
              "Anomaly detection and alerting",
              "Creative performance scoring",
            ].map((cap, i) => (
              <div key={i} className="flex items-center justify-center gap-2 py-1.5">
                <span className="text-t4 text-caption">•</span>
                <span className="font-mono text-caption text-t2">{cap}</span>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}

function generateFallbackResponse(question: string, stats: SyncBrainStats | null): string {
  const q = question.toLowerCase();
  const spend = stats?.totalSpend || 0;
  const balance = stats?.walletBalance || 0;
  const campaigns = stats?.activeCampaigns || 0;
  if (q.includes("roas") || q.includes("performance")) {
    return `Based on your current campaign data:

**Platform ROAS Summary:**
- You have ${campaigns} active campaigns running
- Total managed spend: $${spend.toLocaleString()}
- Wallet balance: $${balance.toLocaleString()}

**Recommendation:** Check the Dashboard page for detailed per-campaign ROAS breakdowns, and the Agents page to review the Bidding Agent's current configuration. Consider increasing budget on top performers.`;
  }
  if (q.includes("budget") || q.includes("spend") || q.includes("wallet")) {
    return `**Current Financial Status:**
- Wallet Balance: $${balance.toLocaleString()}
- Total Managed Spend: $${spend.toLocaleString()}
- Active Campaigns: ${campaigns}

**Budget Allocation Recommendation:** Review each campaign's ROAS on the Dashboard. Increase budget for campaigns with ROAS > 4x, and reduce spend on campaigns below 2x ROAS.`;
  }
  if (q.includes("fraud") || q.includes("ivt")) {
    return `**Fraud & IVT Status:**
- Fraud detection results are tracked on the Fraud & IVT page
- Check the Signals page for signal-level metrics
- Suspicious events can be reviewed in the agent actions log`;
  }
  return `I can help you with that. Based on your platform data:

- **${campaigns} campaigns** running across multiple platforms
- **Total spend: $${spend.toLocaleString()}**
- **Wallet balance: $${balance.toLocaleString()}**

Would you like me to dive deeper into any specific area? I can analyze campaigns, optimize budgets, predict LTV, or investigate anomalies.`;
}
