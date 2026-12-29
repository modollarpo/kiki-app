import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { SQLITE_SCHEMA, PG_SCHEMA } from "@/lib/db/schema";
import { signAccessToken } from "@/lib/mobile/auth";

describe("mobile schema", () => {
  it.each([SQLITE_SCHEMA, PG_SCHEMA])("creates every mobile table in the shared schema", (ddl) => {
    for (const table of ["mobile_notifications", "push_tokens", "user_devices", "notification_settings", "user_settings"]) {
      expect(ddl).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
  });

  it("does not declare the broken composite foreign key on user_devices", () => {
    expect(SQLITE_SCHEMA).not.toMatch(/REFERENCES users\(id, tenant_id\)/);
  });
});

describe("POST /api/mobile/v1/auth/refresh", () => {
  it("rejects an access token presented as a refresh token", async () => {
    const { POST } = await import("@/app/api/mobile/v1/auth/refresh/route");
    const accessToken = await signAccessToken({
      sub: "u1",
      email: "demo@keekii.net",
      tenantId: "t1",
      role: "advertiser",
    });
    const req = new NextRequest("http://localhost/api/mobile/v1/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: accessToken }),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.ok).toBe(false);
  });

  it("rejects a missing refresh token with 400", async () => {
    const { POST } = await import("@/app/api/mobile/v1/auth/refresh/route");
    const req = new NextRequest("http://localhost/api/mobile/v1/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});
