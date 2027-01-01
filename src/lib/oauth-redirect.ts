import { NextRequest, NextResponse } from "next/server";

/**
 * Resolve the public origin to use for post-OAuth redirects.
 *
 * Behind Azure Container Apps / other reverse proxies, `req.nextUrl.origin`
 * can be the internal bind address (e.g. https://0.0.0.0:3000), which the
 * user's browser cannot reach. Prefer forwarded host headers, then the
 * canonical public URL from the environment. Local development always keeps
 * the localhost request origin.
 */
export function canonicalAppOrigin(req: NextRequest): string {
  const requestOrigin = req.nextUrl.origin;
  const isInternalOrigin = /(localhost|127\.0\.0\.1|0\.0\.0\.0)/.test(requestOrigin);

  if (isInternalOrigin) {
    const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const host = forwardedHost || req.headers.get("host")?.split(",")[0]?.trim();
    const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();

    if (host && !/^0\.0\.0\.0/.test(host)) {
      return `${forwardedProto || "https"}://${host}`;
    }

    const envBase = (process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || "").trim();
    if (envBase && !/(localhost|127\.0\.0\.1)/.test(envBase)) {
      return envBase.replace(/\/+$/, "");
    }
  }

  return requestOrigin;
}

/** Redirect to the dashboard settings page with query params, via a public origin. */
export function redirectToSettings(req: NextRequest, params: Record<string, string>): NextResponse {
  const url = new URL("/dashboard/settings", canonicalAppOrigin(req));
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return NextResponse.redirect(url);
}
