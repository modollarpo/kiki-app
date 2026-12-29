import { describe, it, expect, vi, afterEach } from "vitest";

let mockUser: { id: string; tenantId: string } | null = { id: "u1", tenantId: "t1" };

vi.mock("@/lib/auth", () => ({
  getUserFromRequest: () => mockUser,
}));

import { GET } from "@/app/api/events/route";
import { eventBus } from "@/lib/events";

afterEach(() => {
  mockUser = { id: "u1", tenantId: "t1" };
});

describe("/api/events SSE lifecycle", () => {
  it("rejects unauthenticated requests", async () => {
    mockUser = null;
    const res = await GET(new Request("http://localhost/api/events"));
    expect(res.status).toBe(401);
  });

  it("registers a tenant-scoped client and cleans up on request abort", async () => {
    const before = eventBus.clientCount;
    const ac = new AbortController();
    const res = await GET(new Request("http://localhost/api/events", { signal: ac.signal }));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/event-stream");

    const reader = res.body!.getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toContain("event: connected");
    expect(eventBus.clientCount).toBe(before + 1);

    ac.abort();
    await new Promise((r) => setTimeout(r, 20));
    expect(eventBus.clientCount).toBe(before);
    await reader.cancel().catch(() => {});
  });

  it("cleans up when the response body is cancelled", async () => {
    const before = eventBus.clientCount;
    const res = await GET(new Request("http://localhost/api/events"));
    const reader = res.body!.getReader();
    await reader.read();
    expect(eventBus.clientCount).toBe(before + 1);
    await reader.cancel();
    expect(eventBus.clientCount).toBe(before);
  });
});
