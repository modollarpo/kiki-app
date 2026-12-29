import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const currentUser = { id: "u1", tenantId: "t1", role: "advertiser" };

const mockGenerateInvoice = vi.fn(async (tenantId: string) => ({ id: "inv1", tenantId }));
const mockRecordUsage = vi.fn(async (tenantId: string, type: string, quantity: number) => ({ id: "u1", tenantId, type, quantity }));
const mockCreateSubscription = vi.fn(async (tenantId: string, plan: string) => ({ id: "s1", tenantId, plan }));

vi.mock("@/lib/auth", () => ({
  getUserFromRequest: () => currentUser,
}));
vi.mock("@/lib/tenant", () => ({
  checkEnforcement: async () => ({ allowed: true }),
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: () => ({ ok: true }),
  clientKey: () => "test-ip",
}));
vi.mock("@/lib/billing", () => ({
  getBillingStats: async (tenantId: string) => ({ tenantId }),
  recordUsage: (...args: unknown[]) => mockRecordUsage(...(args as [string, string, number])),
  generateInvoice: (...args: unknown[]) => mockGenerateInvoice(...(args as [string])),
  createSubscription: (...args: unknown[]) => mockCreateSubscription(...(args as [string, string])),
}));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

import { GET, POST } from "@/app/api/billing/route";

function post(body: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/billing", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("/api/billing role gating", () => {
  beforeEach(() => {
    currentUser.role = "advertiser";
    vi.clearAllMocks();
  });

  it("allows an advertiser to read tenant billing data", async () => {
    const res = await GET(new NextRequest("http://localhost/api/billing"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.tenantId).toBe("t1");
  });

  it("forbids an advertiser from billing write actions", async () => {
    for (const body of [
      { action: "generate_invoice" },
      { action: "create_subscription", plan: "growth", paymentMethodId: "pm_1" },
      { action: "record_usage", type: "ai_tokens", quantity: 1 },
    ]) {
      const res = await POST(post(body));
      expect(res.status).toBe(403);
    }
    expect(mockGenerateInvoice).not.toHaveBeenCalled();
    expect(mockCreateSubscription).not.toHaveBeenCalled();
    expect(mockRecordUsage).not.toHaveBeenCalled();
  });

  it("allows finance role to run billing write actions", async () => {
    currentUser.role = "finance";
    const res = await POST(post({ action: "generate_invoice" }));
    expect(res.status).toBe(200);
    expect(mockGenerateInvoice).toHaveBeenCalledWith("t1", expect.any(String), expect.any(String));
  });
});
