// ============================================================
// Meta signed_request verification (Deauthorize / Data Deletion callbacks)
// Format: base64url(HMAC_SHA256(app_secret, payloadSegment)) "." base64url(JSON payload)
// ============================================================

import crypto from "crypto";

export interface MetaSignedRequest {
  algorithm?: string;
  issued_at?: number;
  user_id?: string;
  // Threads/Facebook may surface the app-scoped id under product-specific keys.
  threads_user_id?: string;
  profile_id?: string;
  [key: string]: unknown;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(normalized, "base64");
}

/**
 * Verify the HMAC signature and decode a Meta signed_request.
 * Returns null when the format is wrong, the secret is missing, or the
 * signature does not match (timing-safe comparison).
 */
export function verifyMetaSignedRequest(
  signedRequest: string | null | undefined,
  appSecret: string | null | undefined
): MetaSignedRequest | null {
  if (!signedRequest || !appSecret) return null;

  const parts = signedRequest.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const [encodedSignature, encodedPayload] = parts;

  const expectedSignature = crypto
    .createHmac("sha256", appSecret)
    .update(encodedPayload)
    .digest();

  let providedSignature: Buffer;
  try {
    providedSignature = decodeBase64Url(encodedSignature);
  } catch {
    return null;
  }

  if (
    providedSignature.length !== expectedSignature.length ||
    !crypto.timingSafeEqual(providedSignature, expectedSignature)
  ) {
    return null;
  }

  try {
    const json = decodeBase64Url(encodedPayload).toString("utf8");
    return JSON.parse(json) as MetaSignedRequest;
  } catch {
    return null;
  }
}
