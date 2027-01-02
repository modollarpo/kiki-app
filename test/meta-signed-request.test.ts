import { describe, it, expect } from "vitest";
import crypto from "crypto";
import { verifyMetaSignedRequest } from "@/lib/meta-signed-request";

const SECRET = "test_app_secret";

function makeSignedRequest(payload: unknown, secret = SECRET): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(encodedPayload).digest("base64url");
  return `${signature}.${encodedPayload}`;
}

describe("verifyMetaSignedRequest", () => {
  it("accepts a correctly signed payload and decodes it", () => {
    const signed = makeSignedRequest({ user_id: "17841", issued_at: 1700000000 });
    const result = verifyMetaSignedRequest(signed, SECRET);
    expect(result).not.toBeNull();
    expect(result?.user_id).toBe("17841");
    expect(result?.issued_at).toBe(1700000000);
  });

  it("rejects a payload whose signature does not match the secret", () => {
    const signed = makeSignedRequest({ user_id: "17841" }, "wrong_secret");
    expect(verifyMetaSignedRequest(signed, SECRET)).toBeNull();
  });

  it("rejects a tampered payload segment", () => {
    const signed = makeSignedRequest({ user_id: "17841" });
    const [sig, payload] = signed.split(".");
    const tampered = Buffer.from(JSON.stringify({ user_id: "attacker" })).toString("base64url");
    expect(verifyMetaSignedRequest(`${sig}.${tampered}`, SECRET)).toBeNull();
    // Keep the original payload but alter a character of it.
    const altered = payload.slice(0, -2) + (payload.endsWith("A") ? "B" : "A");
    expect(verifyMetaSignedRequest(`${sig}.${altered}`, SECRET)).toBeNull();
  });

  it("rejects malformed tokens and missing inputs", () => {
    expect(verifyMetaSignedRequest("not-a-signed-request", SECRET)).toBeNull();
    expect(verifyMetaSignedRequest("", SECRET)).toBeNull();
    expect(verifyMetaSignedRequest(null, SECRET)).toBeNull();
    expect(verifyMetaSignedRequest("a.b", "")).toBeNull();
  });
});
