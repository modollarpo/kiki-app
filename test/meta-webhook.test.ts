import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "crypto";

// ── Mock DB ────────────────────────────────────────────────
const mockGet = vi.fn();
const mockDb = {
  prepare: vi.fn(() => ({
    get: mockGet,
    all: vi.fn().mockResolvedValue([]),
    run: vi.fn().mockResolvedValue({ changes: 0 }),
  })),
};

vi.mock("@/lib/db", () => ({ getDb: () => Promise.resolve(mockDb) }));

// ── Mock CAPI enrichment ───────────────────────────────────
const mockEnrich = vi.fn();

vi.mock("@/lib/capi", () => ({
  enrichConversionEvent: (...args: unknown[]) => mockEnrich(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

const SECRET = "meta-test-app-secret-0123456789abcdef";

function signedRequest(body: string, secret = SECRET) {
  const sig = crypto.createHmac("sha256", secret).update(body).digest("hex");
  const req = new Request("http://localhost:3000/api/webhooks/meta", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-hub-signature-256": `sha256=${sig}`,
    },
    body,
  });
  return req as unknown as Parameters<typeof import("@/lib/webhooks").handleWebhook>[0];
}

function enrichedResult(id: string) {
  return {
    id,
    tenantId: "t_1",
    enriched: {
      predictedLtv90d: 42,
      ltvSegment: "medium",
    },
  };
}

describe("Meta webhook native payload parsing", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.META_APP_SECRET = SECRET;
    mockGet.mockResolvedValue({ tenant_id: "t_1" });
    mockEnrich.mockResolvedValue(enrichedResult("sig_1"));
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("parses a native leadgen change and enriches a Lead event", async () => {
    const body = JSON.stringify({
      object: "page",
      entry: [
        {
          id: "123",
          time: 1710000000,
          changes: [
            {
              field: "leadgen",
              value: {
                leadgen_id: "987654",
                form_id: "555",
                page_id: "123",
                ad_id: "777",
                created_time: 1710000100,
              },
            },
          ],
        },
      ],
    });

    const { handleWebhook } = await import("@/lib/webhooks");
    const res = await handleWebhook(signedRequest(body), "meta");
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.ok).toBeUndefined();
    expect(data.success).toBe(true);
    expect(data.signalId).toBe("sig_1");
    expect(data.processed).toBe(1);

    expect(mockEnrich).toHaveBeenCalledTimes(1);
    const [tenantId, event] = mockEnrich.mock.calls[0] as [string, Record<string, unknown>];
    expect(tenantId).toBe("t_1");
    expect(event).toMatchObject({
      platform: "meta",
      eventName: "Lead",
      eventTime: 1710000100 * 1000,
      userData: {
        externalId: "987654",
      },
      customData: {
        currency: "USD",
        value: 0,
      },
    });
  });

  it("processes every change in a batched delivery", async () => {
    mockEnrich
      .mockResolvedValueOnce(enrichedResult("sig_1"))
      .mockResolvedValueOnce(enrichedResult("sig_2"));

    const body = JSON.stringify({
      object: "page",
      entry: [
        {
          id: "page_1",
          time: 1710000000,
          changes: [
            { field: "leadgen", value: { leadgen_id: "111" } },
            { field: "leadgen", value: { leadgen_id: "222" } },
          ],
        },
      ],
    });

    const { handleWebhook } = await import("@/lib/webhooks");
    const res = await handleWebhook(signedRequest(body), "meta");
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.processed).toBe(2);
    expect(data.results).toHaveLength(2);
    expect(data.results[0].signalId).toBe("sig_1");
    expect(data.results[1].signalId).toBe("sig_2");
    expect(mockEnrich).toHaveBeenCalledTimes(2);
    const events = mockEnrich.mock.calls.map((call) => call[1] as { userData: { externalId?: string } });
    expect(events[0].userData.externalId).toBe("111");
    expect(events[1].userData.externalId).toBe("222");
  });

  it("keeps supporting flat CAPI-style payloads", async () => {
    const body = JSON.stringify({
      event_name: "Purchase",
      event_time: 1710000200,
      user_data: { email: "buyer@example.com", fbc: "fb.1.abc.def" },
      custom_data: { value: 49.5, currency: "USD", content_name: "Pro plan" },
    });

    const { handleWebhook } = await import("@/lib/webhooks");
    const res = await handleWebhook(signedRequest(body), "meta");
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.processed).toBe(1);
    const [, event] = mockEnrich.mock.calls[0] as [string, Record<string, unknown>];
    expect(event).toMatchObject({
      eventName: "Purchase",
      eventTime: 1710000200 * 1000,
      userData: { email: "buyer@example.com", fbc: "fb.1.abc.def" },
      customData: { value: 49.5, currency: "USD", contentName: "Pro plan" },
    });
  });

  it("extracts contact fields and consent from native change payloads", async () => {
    const body = JSON.stringify({
      object: "page",
      data_processing_consent: false,
      entry: [
        {
          id: "page_1",
          changes: [
            {
              field: "leadgen",
              value: {
                leadgen_id: "333",
                email: "lead@example.com",
                phone: "+15551234567",
                value: "125",
                currency: "EUR",
                event_name: "LeadSubmitted",
              },
            },
          ],
        },
      ],
    });

    const { handleWebhook } = await import("@/lib/webhooks");
    const res = await handleWebhook(signedRequest(body), "meta");
    expect(res.status).toBe(200);

    const [, event] = mockEnrich.mock.calls[0] as [string, Record<string, unknown>];
    expect(event).toMatchObject({
      eventName: "LeadSubmitted",
      userData: {
        externalId: "333",
        email: "lead@example.com",
        phone: "+15551234567",
      },
      customData: { value: 125, currency: "EUR" },
      consent: { gdpr: false, ccpa: true, gpc: false },
    });
  });

  it("returns 404 when no active Meta integration exists", async () => {
    mockGet.mockResolvedValueOnce(undefined);
    const body = JSON.stringify({
      object: "page",
      entry: [{ id: "123", changes: [{ field: "leadgen", value: { leadgen_id: "1" } }] }],
    });

    const { handleWebhook } = await import("@/lib/webhooks");
    const res = await handleWebhook(signedRequest(body), "meta");
    expect(res.status).toBe(404);
    expect(mockEnrich).not.toHaveBeenCalled();
  });

  it("rejects native payloads with an invalid signature", async () => {
    const body = JSON.stringify({
      object: "page",
      entry: [{ id: "123", changes: [{ field: "leadgen", value: { leadgen_id: "1" } }] }],
    });

    const { handleWebhook } = await import("@/lib/webhooks");
    const res = await handleWebhook(signedRequest(body, "wrong-secret"), "meta");
    expect(res.status).toBe(401);
    expect(mockEnrich).not.toHaveBeenCalled();
  });
});
