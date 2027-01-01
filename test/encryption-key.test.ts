import { describe, it, expect, afterEach, vi } from "vitest";
import crypto from "crypto";

describe("getEncryptionKey / token encryption", () => {
  const originalKey = process.env.ENCRYPTION_KEY;

  afterEach(() => {
    if (originalKey === undefined) delete process.env.ENCRYPTION_KEY;
    else process.env.ENCRYPTION_KEY = originalKey;
    vi.resetModules();
  });

  it("uses raw bytes when ENCRYPTION_KEY is a valid 64-char hex string", async () => {
    const hex = "0123456789abcdef".repeat(4);
    process.env.ENCRYPTION_KEY = hex;
    vi.resetModules();
    const { getEncryptionKey } = await import("@/lib/env");
    const key = getEncryptionKey();
    expect(key.length).toBe(32);
    expect(key.equals(Buffer.from(hex, "hex"))).toBe(true);
  });

  it("derives a stable 32-byte key via SHA-256 when ENCRYPTION_KEY is 64 non-hex chars", async () => {
    const nonHex = "z".repeat(64);
    process.env.ENCRYPTION_KEY = nonHex;
    vi.resetModules();
    const { getEncryptionKey } = await import("@/lib/env");
    const key = getEncryptionKey();
    expect(key.length).toBe(32);
    expect(key.equals(crypto.createHash("sha256").update(nonHex, "utf8").digest())).toBe(true);

    const { encryptToken, decryptToken } = await import("@/lib/connectors/base");
    const ciphertext = encryptToken("meta_live_token_sample");
    expect(decryptToken(ciphertext)).toBe("meta_live_token_sample");
  });

  it("derives a 32-byte key for arbitrary-length non-hex secrets", async () => {
    process.env.ENCRYPTION_KEY = "some-secret-passphrase";
    vi.resetModules();
    const { getEncryptionKey } = await import("@/lib/env");
    expect(getEncryptionKey().length).toBe(32);
  });
});
