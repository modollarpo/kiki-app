import { logger } from "./logger";
import { recordLatency, nowMs } from "./metrics";
// ============================================================
// OpenCode Client — Headless agent backend connector
// Connects to an `opencode serve` (v1.x) instance for conversational
// agent interaction. Falls back to Azure OpenAI when unavailable.
// ============================================================

const OPENCODE_ENDPOINT = process.env.OPENCODE_ENDPOINT || "";
// OpenCode serve uses HTTP Basic auth (username "opencode", password from
// OPENCODE_SERVER_PASSWORD/OPENCODE_PASSWORD on the server). We accept the
// existing OPENCODE_SECRET name for backward compat.
const OPENCODE_SECRET =
  process.env.OPENCODE_SECRET ||
  process.env.OPENCODE_SERVER_PASSWORD ||
  process.env.OPENCODE_PASSWORD ||
  "";
// Optional "providerID/modelID" override; when unset, the server's configured
// default provider is used (and failures fall back to Azure OpenAI).
const OPENCODE_MODEL = process.env.OPENCODE_MODEL || "";

// ── Check if OpenCode is configured ───────────────────────
export function isOpenCodeConfigured(): boolean {
  return !!OPENCODE_ENDPOINT;
}

// ── OpenCode session types ────────────────────────────────
export interface OpenCodeMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OpenCodeSession {
  id: string;
  directory: string;
}

export interface OpenCodeChatResponse {
  content: string;
  model: string;
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  finishReason: string;
}

interface OpenCodePart {
  type?: string;
  text?: string;
}

interface OpenCodePromptResult {
  info?: {
    modelID?: string;
    model?: { id?: string };
    finish?: string;
    tokens?: { input?: number; output?: number };
  };
  parts?: OpenCodePart[];
}

// ── Build request headers ─────────────────────────────────
function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (OPENCODE_SECRET) {
    // opencode serve expects Basic auth (user "opencode", password = secret).
    const token = Buffer.from(`opencode:${OPENCODE_SECRET}`).toString("base64");
    headers["Authorization"] = `Basic ${token}`;
  }
  return headers;
}

function parseModelOverride(model?: string): { providerID: string; id: string } | undefined {
  const value = model || OPENCODE_MODEL;
  const slash = value.indexOf("/");
  if (slash <= 0 || slash === value.length - 1) return undefined;
  return {
    providerID: value.slice(0, slash),
    id: value.slice(slash + 1),
  };
}

function parsePromptResult(data: OpenCodePromptResult): OpenCodeChatResponse {
  const content = (data.parts || [])
    .filter((part): part is OpenCodePart & { text: string } =>
      part.type === "text" && typeof part.text === "string"
    )
    .map((part) => part.text)
    .join("\n")
    .trim();

  const input = data.info?.tokens?.input || 0;
  const output = data.info?.tokens?.output || 0;

  return {
    content,
    model: data.info?.model?.id || data.info?.modelID || "opencode",
    usage: data.info?.tokens
      ? { prompt_tokens: input, completion_tokens: output, total_tokens: input + output }
      : undefined,
    finishReason: data.info?.finish || "stop",
  };
}

// ── Create a session ──────────────────────────────────────
export async function createSession(directory: string = "./src"): Promise<OpenCodeSession | null> {
  if (!isOpenCodeConfigured()) return null;

  try {
    const res = await fetch(
      `${OPENCODE_ENDPOINT}/session?directory=${encodeURIComponent(directory)}`,
      {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({ title: "Keekii SyncBrain" }),
        signal: AbortSignal.timeout(5000),
      }
    );

    if (res.ok) {
      const data = (await res.json()) as { id?: string };
      if (data.id) return { id: data.id, directory };
    }
  } catch (e) {
    logger.warn("[OpenCode] Session creation failed:", { error: e instanceof Error ? e.message : String(e) });
  }

  return null;
}

// ── Send a message in a session ───────────────────────────
export async function sendMessage(
  sessionId: string,
  messages: OpenCodeMessage[],
  options?: { model?: string }
): Promise<OpenCodeChatResponse | null> {
  if (!isOpenCodeConfigured()) return null;

  const t0 = nowMs();
  try {
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const parts = messages
      .filter((m) => m.role !== "system" && m.content.trim())
      .map((m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${m.content}`);
    const model = parseModelOverride(options?.model);

    const res = await fetch(
      `${OPENCODE_ENDPOINT}/session/${encodeURIComponent(sessionId)}/message`,
      {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({
          ...(system ? { system } : {}),
          ...(model ? { model } : {}),
          parts: [{ type: "text", text: parts.join("\n\n") }],
        }),
        signal: AbortSignal.timeout(30000), // 30s for agent reasoning
      }
    );

    if (res.ok) {
      const result = parsePromptResult((await res.json()) as OpenCodePromptResult);
      recordLatency("ai.opencode", nowMs() - t0, true);
      return result;
    }
    recordLatency("ai.opencode", nowMs() - t0, false);
  } catch (e) {
    recordLatency("ai.opencode", nowMs() - t0, false);
    logger.warn("[OpenCode] Message send failed:", { error: e instanceof Error ? e.message : String(e) });
  }

  return null;
}

// ── Direct chat (ephemeral session) ───────────────────────
export async function chat(
  messages: OpenCodeMessage[],
  options?: { directory?: string; model?: string }
): Promise<OpenCodeChatResponse | null> {
  const session = await createSession(options?.directory || "./src");
  if (!session) return null;
  return sendMessage(session.id, messages, { model: options?.model });
}

// ── Health check ──────────────────────────────────────────
export async function healthCheck(): Promise<boolean> {
  if (!isOpenCodeConfigured()) return false;

  try {
    // opencode-ai 1.x exposes /global/health (gated behind basic auth when
    // OPENCODE_SERVER_PASSWORD is set).
    const res = await fetch(`${OPENCODE_ENDPOINT}/global/health`, {
      headers: buildHeaders(),
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
