import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { ThreadsConnector } from "@/lib/connectors/threads";

// The connector only needs a writable oauth_states table; mock the DB layer.
vi.mock("@/lib/db", () => ({
  getDb: vi.fn(async () => ({
    prepare: () => ({
      run: vi.fn(async () => ({ changes: 1 })),
      get: vi.fn(async () => undefined),
      all: vi.fn(async () => []),
    }),
  })),
}));

type FetchCall = { url: string; init?: RequestInit };

function installFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const calls: FetchCall[] = [];
  const fn = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const body = await handler(url, init);
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => body,
      text: async () => JSON.stringify(body),
    } as unknown as Response;
  });
  vi.stubGlobal("fetch", fn as unknown as typeof fetch);
  return calls;
}

describe("ThreadsConnector", () => {
  let connector: ThreadsConnector;

  beforeEach(async () => {
    vi.stubEnv("THREADS_APP_ID", "th_app_id");
    vi.stubEnv("THREADS_APP_SECRET", "th_app_secret");
    vi.stubEnv("THREADS_REDIRECT_URI", "http://localhost:3000/api/auth/callback/threads");
    vi.resetModules();
    const mod = await import("@/lib/connectors/threads");
    connector = new mod.ThreadsConnector();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("builds the Threads authorize URL with state and scopes", async () => {
    installFetch(() => ({}));
    const result = await connector.generateOAuthUrl("tenant-1");

    expect(result.url.startsWith("https://threads.net/oauth/authorize?")).toBe(true);
    expect(result.url).toContain("client_id=th_app_id");
    expect(result.url).toContain("response_type=code");
    expect(result.url).toContain("redirect_uri=" + encodeURIComponent("http://localhost:3000/api/auth/callback/threads"));
    expect(result.url).toContain("scope=threads_basic");
    expect(result.url).toContain("state=" + result.state);
    expect(result.state).toMatch(/^[0-9a-f]{64}$/);
    expect(result.codeVerifier.length).toBeGreaterThan(20);
  });

  it("exchanges the code for a long-lived token via graph.threads.net", async () => {
    const calls = installFetch((url) => {
      if (url.includes("/oauth/access_token")) {
        return { access_token: "short_token", token_type: "bearer", expires_in: 3600, user_id: "u1" };
      }
      if (url.includes("/access_token") && url.includes("th_exchange_token")) {
        return { access_token: "long_token", token_type: "bearer", expires_in: 5184000 };
      }
      return {};
    });

    const tokens = await connector.handleCallback("auth_code", "state_x");

    const exchange = calls.find((c) => c.url.includes("/oauth/access_token"));
    expect(exchange?.init?.method).toBe("POST");
    expect((exchange?.init?.body as URLSearchParams).get("grant_type")).toBe("authorization_code");
    expect((exchange?.init?.body as URLSearchParams).get("code")).toBe("auth_code");
    expect(calls.some((c) => c.url.includes("grant_type=th_exchange_token"))).toBe(true);

    expect(tokens.accessToken).toBe("long_token");
    expect(tokens.refreshToken).toBe("long_token");
    expect(tokens.expiresAt).toBeGreaterThan(Date.now() + 5_000_000_000);
  });

  it("refreshes via refresh_access_token", async () => {
    const calls = installFetch((url) => {
      if (url.includes("/refresh_access_token")) {
        return { access_token: "fresh_token", token_type: "bearer", expires_in: 5184000 };
      }
      return {};
    });

    const tokens = await connector.refreshToken("long_token");
    expect(calls[0].url).toContain("grant_type=th_refresh_token");
    expect(tokens.accessToken).toBe("fresh_token");
    expect(tokens.refreshToken).toBe("fresh_token");
  });

  it("validates the token and maps account info from /me", async () => {
    installFetch((url) => {
      if (url.includes("/me")) {
        return { id: "17841", username: "keekii", name: "Keekii" };
      }
      return {};
    });

    await expect(connector.validateToken("tok")).resolves.toBe(true);
    const info = await connector.getAccountInfo("tok");
    expect(info.success).toBe(true);
    expect(info.data?.id).toBe("17841");
    expect(info.data?.name).toBe("Keekii");
    expect(info.data?.config).toMatchObject({ username: "keekii" });
  });

  it("returns empty campaigns and an explicit unsupported CAPI result", async () => {
    installFetch(() => ({}));

    const campaigns = await connector.listCampaigns("tok", "acct");
    expect(campaigns.success).toBe(true);
    expect(campaigns.data).toEqual([]);

    const delivery = await connector.sendConversion("tok", { eventName: "Purchase" } as never);
    expect(delivery.success).toBe(false);
    expect(delivery.platform).toBe("threads");
    expect(delivery.error).toMatch(/Conversions API/i);

    const one = await connector.getCampaign("tok", "cmp_1");
    expect(one.success).toBe(false);
    expect(one.httpStatus).toBe(501);
  });
});
