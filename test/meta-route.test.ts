import { describe, it, expect, vi, beforeEach } from "vitest";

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

// ── Mock auth ─────────────────────────────────────────────
vi.mock("@/lib/auth", () => ({
  getUserFromRequest: vi.fn(() => ({
    tenantId: "t_test",
    email: "test@test.com",
    id: "u1",
    name: "Test",
    role: "advertiser",
  })),
}));

// ── Mock token decryption ──────────────────────────────────
vi.mock("@/lib/connectors/base", () => ({
  decryptToken: (t: string) => t.replace("enc_", ""),
}));

// ── Mock logger ────────────────────────────────────────────
vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
  handleApiError: vi.fn(),
}));

// ── Mock Meta connector (route imports the singleton directly) ──
const mockMetaConnector = {
  listCampaigns: vi.fn(),
  getAdSets: vi.fn(),
  listAds: vi.fn(),
  listAdCreatives: vi.fn(),
  getFlexibleInsights: vi.fn(),
  listProductCatalogs: vi.fn(),
  listProductSets: vi.fn(),
  listProducts: vi.fn(),
  listDatasets: vi.fn(),
  createCampaign: vi.fn(),
  updateCampaign: vi.fn(),
  deleteCampaign: vi.fn(),
  createAdSet: vi.fn(),
  updateAdSet: vi.fn(),
  deleteAdSet: vi.fn(),
  createAd: vi.fn(),
  updateAd: vi.fn(),
  deleteAd: vi.fn(),
  createAdCreative: vi.fn(),
  deleteAdCreative: vi.fn(),
  createProductCatalog: vi.fn(),
  deleteProductCatalog: vi.fn(),
  createDataset: vi.fn(),
  deleteDataset: vi.fn(),
  requestInsightsReport: vi.fn(),
  getInsightsReportStatus: vi.fn(),
  getInsightsReport: vi.fn(),
  uploadAdImage: vi.fn(),
};

vi.mock("@/lib/connectors/meta", () => ({
  metaConnector: mockMetaConnector,
}));

// ── Helpers ────────────────────────────────────────────────
function makeRequest(url: string, method = "GET", body?: unknown): any {
  return {
    url,
    method,
    headers: new Headers({ authorization: "Bearer fake-token" }),
    json: () => Promise.resolve(body),
    formData: vi.fn(),
    nextUrl: new URL(url),
  } as any;
}

const connectedIntegration = {
  id: "int_1",
  access_token: "enc_tok",
  refresh_token: null,
  config: JSON.stringify({ accountId: "act_1", accountName: "Acme" }),
};

function okResult<T>(data: T) {
  return { success: true, data, latencyMs: 3 };
}

describe("GET /api/meta", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockResolvedValue(connectedIntegration);
  });

  it("returns 401 without an authenticated user", async () => {
    const { getUserFromRequest } = await import("@/lib/auth");
    vi.mocked(getUserFromRequest).mockReturnValueOnce(null as any);
    const { GET } = await import("@/app/api/meta/route");
    const res = await GET(makeRequest("http://localhost:3000/api/meta?action=status"));
    const data = await res.json();
    expect(res.status).toBe(401);
    expect(data.ok).toBe(false);
  });

  it("returns 409 META_NOT_CONNECTED when no active integration exists", async () => {
    mockGet.mockResolvedValueOnce(undefined);
    const { GET } = await import("@/app/api/meta/route");
    const res = await GET(makeRequest("http://localhost:3000/api/meta?action=campaigns"));
    const data = await res.json();
    expect(res.status).toBe(409);
    expect(data.code).toBe("META_NOT_CONNECTED");
  });

  it("status returns the connected account from stored config", async () => {
    const { GET } = await import("@/app/api/meta/route");
    const res = await GET(makeRequest("http://localhost:3000/api/meta?action=status"));
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.data).toMatchObject({ connected: true, accountId: "act_1", accountName: "Acme" });
  });

  it("campaigns decrypts the token and forwards the account id", async () => {
    mockMetaConnector.listCampaigns.mockResolvedValueOnce(okResult([{ id: "c1", name: "Q1" }]));
    const { GET } = await import("@/app/api/meta/route");
    const res = await GET(makeRequest("http://localhost:3000/api/meta?action=campaigns"));
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.data).toHaveLength(1);
    expect(mockMetaConnector.listCampaigns).toHaveBeenCalledWith("tok", "act_1");
  });

  it("adsets requires campaignId", async () => {
    const { GET } = await import("@/app/api/meta/route");
    const res = await GET(makeRequest("http://localhost:3000/api/meta?action=adsets"));
    const data = await res.json();
    expect(res.status).toBe(400);
    expect(data.ok).toBe(false);
  });

  it("insights builds the request from query params and returns rows", async () => {
    mockMetaConnector.getFlexibleInsights.mockResolvedValueOnce(
      okResult({ data: [{ impressions: "100" }], paging: {} })
    );
    const { GET } = await import("@/app/api/meta/route");
    const url = "http://localhost:3000/api/meta?action=insights&objectType=campaign&objectId=c1&datePreset=last_7d&fields=impressions,clicks&breakdowns=age&timeIncrement=1";
    const res = await GET(makeRequest(url));
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.data.data[0].impressions).toBe("100");
    const [token, request] = mockMetaConnector.getFlexibleInsights.mock.calls[0];
    expect(token).toBe("tok");
    expect(request).toMatchObject({
      objectType: "campaign",
      objectId: "c1",
      datePreset: "last_7d",
      fields: ["impressions", "clicks"],
      breakdowns: ["age"],
      timeIncrement: 1,
    });
  });

  it("returns 502 with upstream error when connector fails", async () => {
    mockMetaConnector.listDatasets.mockResolvedValueOnce({
      success: false, error: "boom", httpStatus: 500, latencyMs: 1,
    });
    const { GET } = await import("@/app/api/meta/route");
    const res = await GET(makeRequest("http://localhost:3000/api/meta?action=datasets"));
    const data = await res.json();
    expect(res.status).toBe(502);
    expect(data.code).toBe("META_UPSTREAM_ERROR");
  });
});

describe("POST /api/meta", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockResolvedValue(connectedIntegration);
  });

  it("create_campaign validates name and calls connector with cents-ready params", async () => {
    const { POST } = await import("@/app/api/meta/route");

    const bad = await POST(makeRequest("http://localhost:3000/api/meta", "POST", {
      action: "create_campaign", params: { dailyBudget: 10 },
    }));
    expect(bad.status).toBe(400);

    mockMetaConnector.createCampaign.mockResolvedValueOnce(okResult({ id: "c9" }));
    const good = await POST(makeRequest("http://localhost:3000/api/meta", "POST", {
      action: "create_campaign",
      params: { name: "Launch", objective: "OUTCOME_SALES", dailyBudget: 25 },
    }));
    const data = await good.json();
    expect(data.ok).toBe(true);
    expect(mockMetaConnector.createCampaign).toHaveBeenCalledWith("tok", {
      name: "Launch", objective: "OUTCOME_SALES", dailyBudget: 25,
    });
  });

  it("delete_campaign requires id", async () => {
    const { POST } = await import("@/app/api/meta/route");
    const res = await POST(makeRequest("http://localhost:3000/api/meta", "POST", { action: "delete_campaign" }));
    expect(res.status).toBe(400);
  });

  it("create_ad requires adSetId", async () => {
    const { POST } = await import("@/app/api/meta/route");
    const res = await POST(makeRequest("http://localhost:3000/api/meta", "POST", {
      action: "create_ad", name: "Ad",
    }));
    expect(res.status).toBe(400);
  });

  it("insights_report forwards the report request", async () => {
    mockMetaConnector.requestInsightsReport.mockResolvedValueOnce(
      okResult({ task_id: "rr_1", status: "QUEUED" })
    );
    const { POST } = await import("@/app/api/meta/route");
    const res = await POST(makeRequest("http://localhost:3000/api/meta", "POST", {
      action: "insights_report",
      request: { objectType: "adaccount", datePreset: "last_30d" },
    }));
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.data.task_id).toBe("rr_1");
  });

  it("rejects unknown actions", async () => {
    const { POST } = await import("@/app/api/meta/route");
    const res = await POST(makeRequest("http://localhost:3000/api/meta", "POST", { action: "nope" }));
    expect(res.status).toBe(400);
  });
});
