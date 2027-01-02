import { describe, it, expect, afterEach, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";

interface CapturedRequest {
  method: string;
  url: string;
  auth: string | undefined;
  body: unknown;
}

async function startMockServer(
  handler: (req: CapturedRequest, res: http.ServerResponse) => void
): Promise<{ url: string; requests: CapturedRequest[]; close: () => Promise<void> }> {
  const requests: CapturedRequest[] = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => { raw += chunk.toString(); });
    req.on("end", () => {
      const captured: CapturedRequest = {
        method: req.method || "",
        url: req.url || "",
        auth: req.headers.authorization,
        body: raw ? JSON.parse(raw) : undefined,
      };
      requests.push(captured);
      handler(captured, res);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

const originalEnv = { ...process.env };
afterEach(() => {
  process.env = { ...originalEnv };
  vi.resetModules();
});

describe("opencode client (opencode-ai 1.x HTTP API)", () => {
  it("authenticates with Basic auth and uses /session + /session/:id/message", async () => {
    const mock = await startMockServer((req, res) => {
      res.setHeader("Content-Type", "application/json");
      if (req.method === "GET" && req.url === "/global/health") {
        res.end(JSON.stringify({ healthy: true, version: "1.18.2" }));
        return;
      }
      if (req.method === "POST" && req.url?.startsWith("/session?")) {
        res.end(JSON.stringify({ id: "ses_test123" }));
        return;
      }
      if (req.method === "POST" && req.url === "/session/ses_test123/message") {
        res.end(JSON.stringify({
          info: {
            modelID: "gpt-4o-mini",
            finish: "stop",
            tokens: { input: 12, output: 8 },
          },
          parts: [
            { type: "step-start" },
            { type: "text", text: "Hello from OpenCode" },
          ],
        }));
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ error: "not found" }));
    });

    try {
      process.env.OPENCODE_ENDPOINT = mock.url;
      process.env.OPENCODE_SECRET = "test-password";
      delete process.env.OPENCODE_MODEL;
      vi.resetModules();
      const client = await import("@/lib/opencode");

      expect(await client.healthCheck()).toBe(true);

      const result = await client.chat(
        [
          { role: "system", content: "You are Keekii" },
          { role: "user", content: "Status?" },
        ],
        { directory: "./src", model: "openai/gpt-4o-mini" }
      );

      expect(result).toEqual({
        content: "Hello from OpenCode",
        model: "gpt-4o-mini",
        usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 },
        finishReason: "stop",
      });

      const expectedAuth = `Basic ${Buffer.from("opencode:test-password").toString("base64")}`;
      expect(mock.requests.map((r) => r.auth)).toEqual([expectedAuth, expectedAuth, expectedAuth]);
      expect(mock.requests[0].url).toBe("/global/health");
      expect(mock.requests[1].url).toBe("/session?directory=.%2Fsrc");
      expect(mock.requests[2].url).toBe("/session/ses_test123/message");
      expect(mock.requests[2].body).toEqual({
        system: "You are Keekii",
        model: { providerID: "openai", id: "gpt-4o-mini" },
        parts: [{ type: "text", text: "User: Status?" }],
      });
    } finally {
      await mock.close();
    }
  });

  it("returns null when the server rejects basic auth", async () => {
    const mock = await startMockServer((_req, res) => {
      res.statusCode = 401;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "unauthorized" }));
    });

    try {
      process.env.OPENCODE_ENDPOINT = mock.url;
      process.env.OPENCODE_SECRET = "wrong-password";
      vi.resetModules();
      const client = await import("@/lib/opencode");
      expect(await client.healthCheck()).toBe(false);
      expect(await client.chat([{ role: "user", content: "Hi" }])).toBeNull();
    } finally {
      await mock.close();
    }
  });
});
