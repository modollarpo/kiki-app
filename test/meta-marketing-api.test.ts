import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createHash } from "node:crypto";
import { MetaConnector } from "../src/lib/connectors/meta";

interface Captured {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
}

const requests: Captured[] = [];
let server: http.Server;
let baseUrl: string;

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise(resolve => {
    let data = "";
    req.on("data", c => (data += c));
    req.on("end", () => resolve(data));
  });
}

function sha256Hex(input: string): string {
  return createHash("sha256").update(input.toLowerCase().trim()).digest("hex");
}

beforeAll(async () => {
  server = http.createServer(async (req, res) => {
    const raw = await readBody(req);
    let body: Record<string, unknown> | null = null;
    if (raw) {
      try {
        body = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        body = null;
      }
    }
    requests.push({ method: req.method ?? "", url: req.url ?? "", body });

    const url = req.url ?? "";
    const send = (data: unknown) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(data));
    };

    if (req.method === "GET" && /\/me\/adaccounts/.test(url)) {
      return send({ data: [{ id: "act_1" }] });
    }
    if (req.method === "GET" && /\/act_1\/adcreatives/.test(url)) {
      return send({
        data: [
          {
            id: "cr_1",
            name: "Hero",
            object_type: "AD_SET",
            object_id: "as_1",
            status: "ACTIVE",
            created_time: "2026-01-01T00:00:00Z",
            updated_time: "2026-01-01T00:00:00Z",
          },
        ],
      });
    }
    if (req.method === "POST" && /\/as_1\/adcreatives/.test(url)) {
      return send({ id: "cr_2", name: "New Creative", object_type: "AD_SET", object_id: "as_1", status: "ACTIVE" });
    }
    if (req.method === "GET" && /\/cr_1(\?|$)/.test(url)) {
      return send({ id: "cr_1", name: "Hero", object_type: "AD_SET", object_id: "as_1", status: "ACTIVE" });
    }
    if (req.method === "PATCH" && /\/cr_1(\?|$)/.test(url)) {
      return send({ id: "cr_1", name: "Hero v2", object_type: "AD_SET", object_id: "as_1", status: "PAUSED" });
    }
    if (req.method === "DELETE" && /\/cr_1(\?|$)/.test(url)) {
      return send({ id: "cr_1" });
    }
    if (req.method === "POST" && /\/act_1\/campaigns/.test(url)) {
      return send({
        id: "c_1",
        name: "Q1",
        status: "ACTIVE",
        objective: "CONVERSIONS",
        daily_budget: "5000",
        created_time: "2026-01-01T00:00:00Z",
        updated_time: "2026-01-01T00:00:00Z",
      });
    }
    if (req.method === "DELETE" && /\/c_1(\?|$)/.test(url)) {
      return send({ id: "c_1" });
    }
    if (req.method === "POST" && /\/c_1\/adsets/.test(url)) {
      return send({ id: "as_1", name: "Fall", status: "ACTIVE", daily_budget: "2500" });
    }
    if (req.method === "DELETE" && /\/as_1(\?|$)/.test(url)) {
      return send({ id: "as_1" });
    }
    if (req.method === "POST" && /\/as_1\/ads/.test(url)) {
      return send({ id: "ad_1", name: "Ad" });
    }
    if (req.method === "DELETE" && /\/ad_1(\?|$)/.test(url)) {
      return send({ id: "ad_1" });
    }
    if (req.method === "DELETE" && /\/aud_1(\?|$)/.test(url)) {
      return send({ id: "aud_1" });
    }
    if (req.method === "GET" && /\/rr_1\/insights/.test(url)) {
      return send({ data: [{ spend: "5" }] });
    }
    if (req.method === "GET" && /\/rr_1(\?|$)/.test(url)) {
      return send({ id: "rr_1", async_status: "Job Completed", async_percent_completion: 100, is_running: false });
    }
    if (req.method === "GET" && /\/act_1\/insights/.test(url)) {
      return send({ data: [{ impressions: "1000", clicks: "10" }], paging: { total: 1 } });
    }
    if (req.method === "POST" && /\/act_1\/insights/.test(url)) {
      return send({ report_run_id: "rr_1" });
    }
    if (req.method === "GET" && /\/act_1\/campaigns/.test(url)) {
      return send({ data: [] });
    }
    if (req.method === "GET" && /\/act_123\/campaigns/.test(url)) {
      return send({ data: [] });
    }
    if (req.method === "GET" && /\/as_1\/ads/.test(url)) {
      return send({
        data: [
          { id: "ad_1", name: "Ad One", status: "ACTIVE", adset_id: "as_1", creative: { id: "cr_1" } },
        ],
      });
    }
    if (req.method === "POST" && /\/ad_1(\?|$)/.test(url)) {
      return send({ id: "ad_1" });
    }
    if (req.method === "POST" && /\/act_1\/adimages/.test(url)) {
      return send({ images: { "hero.png": { hash: "img_hash_1", url: "https://example.com/hero.png" } } });
    }
    if (req.method === "GET" && /\/act_1\/productcatalogs/.test(url)) {
      return send({ data: [{ id: "pc_1", name: "Products", category: "catalog" }] });
    }
    if (req.method === "POST" && /\/act_1\/productcatalogs/.test(url)) {
      return send({ id: "pc_2", name: "New Product Catalog" });
    }
    if (req.method === "GET" && /\/pc_1\/product_sets/.test(url)) {
      return send({ data: [{ id: "ps_1", name: "Set" }] });
    }
    if (req.method === "GET" && /\/pc_1\/products/.test(url)) {
      return send({ data: [{ id: "p_1", name: "Prod", sku: "SKU1" }] });
    }
    if (req.method === "GET" && /\/act_1\/datasets/.test(url)) {
      return send({ data: [{ id: "ds_1", name: "DS" }] });
    }
    if (req.method === "PUT" && /\/act_1\/datasets/.test(url)) {
      return send({});
    }
    if (req.method === "POST" && /\/act_1\/datasets/.test(url)) {
      return send({ id: "ds_2", name: "New DS" });
    }
    if (req.method === "POST" && /\/ds_1\/users/.test(url)) {
      return send({ id: "dsu_1", matched: 1 });
    }
    send({});
  });

  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  baseUrl = `http://127.0.0.1:${port}/v19.0`;
});

afterAll(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()));
});

describe("MetaConnector Marketing API extensions", () => {
  it("lists ad creatives and maps raw rows to AdCreative", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.listAdCreatives("test-token", "act_1");

    expect(res.success).toBe(true);
    expect(res.data?.[0]).toMatchObject({
      id: "cr_1",
      name: "Hero",
      objectType: "AD_SET",
      objectId: "as_1",
      status: "ACTIVE",
    });
    const listReq = requests.find(r => r.method === "GET" && r.url.includes("/act_1/adcreatives"));
    expect(decodeURIComponent(listReq?.url ?? "")).toContain("fields=id,name,object_type,object_id,status,created_time,updated_time");
    expect(listReq?.url).toContain("limit=100");
  });

  it("creates an ad creative under an ad set", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.createAdCreative("test-token", {
      name: "New Creative",
      objectType: "AD_SET",
      objectId: "as_1",
    });

    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({
      id: "cr_2",
      name: "New Creative",
      objectType: "AD_SET",
      objectId: "as_1",
      status: "ACTIVE",
    });
    const post = requests.find(r => r.method === "POST" && r.url.includes("/as_1/adcreatives"));
    expect(post?.body).toEqual({ name: "New Creative" });
  });

  it("creates a campaign with daily budget converted to cents", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.createCampaign("test-token", { name: "Q1", dailyBudget: 50 });

    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({
      id: "c_1",
      name: "Q1",
      status: "active",
      objective: "CONVERSIONS",
      dailyBudget: 50,
    });
    const post = requests.find(r => r.method === "POST" && r.url.includes("/act_1/campaigns"));
    expect(post?.body).toEqual({ name: "Q1", daily_budget: 5000 });
  });

  it("deletes a campaign", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.deleteCampaign("test-token", "c_1");

    expect(res.success).toBe(true);
    const del = requests.find(r => r.method === "DELETE" && r.url.includes("/c_1"));
    expect(del).toBeDefined();
  });

  it("creates an ad set and maps cents to dollars", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.createAdSet("test-token", "c_1", { name: "Fall", dailyBudget: 25 });

    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({
      id: "as_1",
      campaignId: "c_1",
      name: "Fall",
      status: "ACTIVE",
      dailyBudget: 25,
    });
    const post = requests.find(r => r.method === "POST" && r.url.endsWith("/c_1/adsets"));
    expect(post?.body).toEqual({ name: "Fall", daily_budget: 2500 });
  });

  it("getFlexibleInsights sends time_range and maps rows", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.getFlexibleInsights("test-token", {
      objectType: "adaccount",
      since: "2026-01-01",
      until: "2026-01-31",
    });

    expect(res.success).toBe(true);
    expect(res.data?.data?.[0]).toMatchObject({ impressions: "1000", clicks: "10" });
    expect(res.data?.paging).toEqual({ total: 1 });
    const get = requests.find(r => r.method === "GET" && r.url.includes("/act_1/insights"));
    expect(get?.url).toContain("time_range=");
  });

  it("requestInsightsReport creates an async report run", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.requestInsightsReport("test-token", {
      objectType: "adaccount",
      datePreset: "7d",
    });

    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({ task_id: "rr_1", status: "QUEUED" });
    const post = requests.find(r => r.method === "POST" && r.url.includes("/act_1/insights"));
    expect(post?.body).toEqual({ date_preset: "7d" });
  });

  it("getInsightsReportStatus polls the report run", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.getInsightsReportStatus("test-token", "rr_1");

    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({
      reportRunId: "rr_1",
      status: "Job Completed",
      percentComplete: 100,
      isRunning: false,
    });
  });

  it("getInsightsReport fetches rows from the report run insights edge", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.getInsightsReport("test-token", "rr_1");

    expect(res.success).toBe(true);
    expect(res.data?.data?.[0]).toMatchObject({ spend: "5" });
    const get = requests.find(r => r.method === "GET" && r.url.includes("/rr_1/insights"));
    expect(get).toBeDefined();
  });

  it("lists product catalogs", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.listProductCatalogs("test-token", "act_1");

    expect(res.success).toBe(true);
    expect(res.data?.[0]).toMatchObject({ id: "pc_1", name: "Products", category: "catalog" });
  });

  it("assignUsersToDataset sends a hashed user file", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.assignUsersToDataset("test-token", "ds_1", [{ email: "a@b.com" }]);

    expect(res.success).toBe(true);
    const post = requests.find(r => r.method === "POST" && r.url.includes("/ds_1/users"));
    expect(post?.body).toMatchObject({
      schema: ["EMAIL", "PHONE", "EXTERNAL_ID"],
      operation: "Add",
    });
    const file = post?.body?.file as { data: string[][] } | undefined;
    expect(file?.data[0]?.[2]).toBe(sha256Hex("a@b.com"));
  });

  it("normalises a numeric ad account id to act_<id> in listCampaigns", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.listCampaigns("test-token", "123");

    expect(res.success).toBe(true);
    const req = requests.find(r => r.method === "GET" && r.url.includes("/act_123/campaigns"));
    expect(req).toBeDefined();
  });

  it("resolves the token's ad account when listCampaigns receives a blank id", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.listCampaigns("test-token", "");

    expect(res.success).toBe(true);
    const req = requests.find(r => r.method === "GET" && r.url.includes("/act_1/campaigns"));
    expect(req).toBeDefined();
  });

  it("lists ads under an ad set and maps nested creative id", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.listAds("test-token", "as_1");

    expect(res.success).toBe(true);
    expect(res.data?.[0]).toMatchObject({
      id: "ad_1",
      name: "Ad One",
      status: "ACTIVE",
      adSetId: "as_1",
      creativeId: "cr_1",
    });
  });

  it("updates an ad via POST (Meta update verb)", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.updateAd("test-token", "ad_1", { status: "PAUSED" });

    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({ id: "ad_1", status: "PAUSED" });
    const post = requests.find(r => r.method === "POST" && /\/ad_1(\?|$)/.test(r.url));
    expect(post?.body).toEqual({ status: "PAUSED" });
  });

  it("uploads an ad image and maps the returned hash", async () => {
    const connector = new MetaConnector();
    connector.config.apiBaseUrl = baseUrl;

    const res = await connector.uploadAdImage("test-token", "act_1", {
      data: Buffer.from("fake-image-bytes"),
      filename: "hero.png",
    });

    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({ hash: "img_hash_1" });
    const post = requests.find(r => r.method === "POST" && r.url.includes("/act_1/adimages"));
    expect(post).toBeDefined();
  });
});
