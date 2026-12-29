import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

type Handler = (sql: string, params: unknown[]) => { all?: unknown[]; get?: unknown; changes?: number } | undefined;

const dbState: { handler: Handler; calls: { sql: string; params: unknown[] }[] } = {
  handler: () => undefined,
  calls: [],
};

const mockDb = {
  prepare: (sql: string) => ({
    all: async (...params: unknown[]) => {
      dbState.calls.push({ sql, params });
      return dbState.handler(sql, params)?.all ?? [];
    },
    get: async (...params: unknown[]) => {
      dbState.calls.push({ sql, params });
      return dbState.handler(sql, params)?.get;
    },
    run: async (...params: unknown[]) => {
      dbState.calls.push({ sql, params });
      return { changes: dbState.handler(sql, params)?.changes ?? 0 };
    },
  }),
};

const authState = { userId: "u1", tenantId: "t1" };

vi.mock("@/lib/db", () => ({ getDb: () => Promise.resolve(mockDb) }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));
vi.mock("@/lib/mobile/auth", () => ({
  requireMobileAuth: vi.fn(async () => ({
    ok: true,
    auth: { userId: authState.userId, tenantId: authState.tenantId, email: "u1@example.com", role: "advertiser" },
  })),
}));
vi.mock("@/lib/auth", () => ({
  hashPassword: (p: string) => `hashed:${p}`,
  verifyPassword: (plain: string, stored: string) => stored === `hashed:${plain}`,
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimitResponse: () => new Response(null, { status: 429 }),
}));
vi.mock("@/lib/rate-limit-redis", () => ({
  checkRateLimitDistributed: vi.fn(async () => ({ allowed: true })),
}));

function jsonRequest(url: string, method: string, body: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  dbState.calls = [];
  dbState.handler = () => undefined;
  authState.userId = "u1";
  authState.tenantId = "t1";
});

describe("POST /api/mobile/v1/bidding/[id]", () => {
  async function resolve(id: string, resolution: unknown) {
    const { POST } = await import("@/app/api/mobile/v1/bidding/[id]/route");
    const req = jsonRequest(`http://localhost/api/mobile/v1/bidding/${id}`, "POST", { resolution });
    return POST(req, { params: Promise.resolve({ id }) });
  }

  it("rejects an unknown resolution with 400", async () => {
    const res = await resolve("b1", "maybe");
    expect(res.status).toBe(400);
  });

  it("returns 404 when the bid does not belong to the tenant", async () => {
    dbState.handler = (sql) => (sql.includes("FROM bid_approvals") ? { get: undefined } : undefined);
    const res = await resolve("b1", "approved");
    expect(res.status).toBe(404);
  });

  it("returns 409 when the bid is already resolved", async () => {
    dbState.handler = (sql) =>
      sql.includes("FROM bid_approvals")
        ? { get: { id: "b1", campaign_id: "c1", new_bid: 2, status: "approved", expires_at: Date.now() + 60_000 } }
        : undefined;
    const res = await resolve("b1", "rejected");
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("ALREADY_RESOLVED");
  });

  it("applies the bid only when this request wins the claim", async () => {
    dbState.handler = (sql) => {
      if (sql.includes("FROM bid_approvals")) {
        return { get: { id: "b1", campaign_id: "c1", new_bid: 2.5, status: "pending", expires_at: Date.now() + 60_000 } };
      }
      if (sql.startsWith("UPDATE bid_approvals")) return { changes: 1 };
      return { changes: 1 };
    };
    const res = await resolve("b1", "approved");
    expect(res.status).toBe(200);
    const campaignUpdate = dbState.calls.find((c) => c.sql.startsWith("UPDATE campaigns"));
    expect(campaignUpdate?.params[0]).toBe(2.5);
  });

  it("does not apply the bid when another request already claimed it", async () => {
    dbState.handler = (sql) => {
      if (sql.includes("FROM bid_approvals")) {
        return { get: { id: "b1", campaign_id: "c1", new_bid: 2.5, status: "pending", expires_at: Date.now() + 60_000 } };
      }
      if (sql.startsWith("UPDATE bid_approvals")) return { changes: 0 };
      return { changes: 1 };
    };
    const res = await resolve("b1", "approved");
    expect(res.status).toBe(409);
    expect(dbState.calls.some((c) => c.sql.startsWith("UPDATE campaigns"))).toBe(false);
  });
});

describe("POST /api/mobile/v1/campaigns", () => {
  it("rejects an unsupported platform with 400 before touching the database", async () => {
    const { POST } = await import("@/app/api/mobile/v1/campaigns/route");
    const req = jsonRequest("http://localhost/api/mobile/v1/campaigns", "POST", {
      name: "Spring",
      platform: "myspace",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(dbState.calls.length).toBe(0);
  });

  it("requires a name and platform", async () => {
    const { POST } = await import("@/app/api/mobile/v1/campaigns/route");
    const res = await POST(jsonRequest("http://localhost/api/mobile/v1/campaigns", "POST", { platform: "meta" }));
    expect(res.status).toBe(400);
  });
});

describe("GET /api/mobile/v1/campaigns", () => {
  it("returns the tenant's campaigns with pagination totals", async () => {
    dbState.handler = (sql) => {
      if (sql.includes("SELECT c.*")) return { all: [{ id: "c1", name: "Spring", tenant_id: "t1" }] };
      if (sql.includes("COUNT(*)")) return { get: { total: 1 } };
      return undefined;
    };
    const { GET } = await import("@/app/api/mobile/v1/campaigns/route");
    const res = await GET(new NextRequest("http://localhost/api/mobile/v1/campaigns?page=1&limit=20"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.campaigns).toHaveLength(1);
    expect(body.data.pagination).toEqual({ page: 1, limit: 20, total: 1, hasMore: false });
    const listQuery = dbState.calls.find((c) => c.sql.includes("SELECT c.*"));
    expect(listQuery?.params[0]).toBe("t1");
  });
});

describe("POST /api/mobile/v1/auth/change-password", () => {
  async function change(body: unknown) {
    const { POST } = await import("@/app/api/mobile/v1/auth/change-password/route");
    return POST(jsonRequest("http://localhost/api/mobile/v1/auth/change-password", "POST", body));
  }

  it("requires both password fields", async () => {
    const res = await change({ currentPassword: "old-password" });
    expect(res.status).toBe(400);
  });

  it("rejects a new password shorter than the minimum", async () => {
    const res = await change({ currentPassword: "old-password", newPassword: "short" });
    expect(res.status).toBe(400);
  });

  it("rejects a wrong current password with 401 and does not update", async () => {
    dbState.handler = (sql) =>
      sql.includes("FROM users") ? { get: { id: "u1", password: "hashed:right-password" } } : undefined;
    const res = await change({ currentPassword: "wrong-password", newPassword: "new-password-1" });
    expect(res.status).toBe(401);
    expect(dbState.calls.some((c) => c.sql.startsWith("UPDATE users"))).toBe(false);
  });

  it("stores the new hashed password when the current password matches", async () => {
    dbState.handler = (sql) =>
      sql.includes("FROM users") ? { get: { id: "u1", password: "hashed:right-password" } } : { changes: 1 };
    const res = await change({ currentPassword: "right-password", newPassword: "new-password-1" });
    expect(res.status).toBe(200);
    const update = dbState.calls.find((c) => c.sql.startsWith("UPDATE users"));
    expect(update?.params[0]).toBe("hashed:new-password-1");
  });
});
