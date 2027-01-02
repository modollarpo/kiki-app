"use client";

import { useState, useEffect, useRef, createContext, useContext, useCallback, type ReactNode } from "react";
import { K } from "@/lib/kdls";
import { useAuth } from "@/hooks/useAuth";

interface CookieConsent {
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  thirdParty: boolean;
}

interface CookieConsentContextType {
  consent: CookieConsent | null;
  showBanner: boolean;
  updateConsent: (consent: Omit<CookieConsent, "necessary">) => void;
  acceptAll: () => void;
  rejectAll: () => void;
  reopenBanner: () => void;
}

const CookieConsentContext = createContext<CookieConsentContextType | null>(null);

export function useCookieConsent() {
  const ctx = useContext(CookieConsentContext);
  if (!ctx) throw new Error("useCookieConsent must be used within CookieConsentProvider");
  return ctx;
}

const CONSENT_KEY = "kiki_cookie_consent";
const CONSENT_EXPIRY_DAYS = 365;
const CONSENT_VERSION = 1;

interface StoredConsentRecord {
  consent: CookieConsent;
  expiresAt: string;
  version: number;
  // Signature of the consent payload that was successfully synced to the
  // authenticated GDPR endpoint, so we never double-post the same choice.
  syncedSignature?: string;
}

function isConsent(value: unknown): value is CookieConsent {
  if (!value || typeof value !== "object") return false;
  const c = value as Record<string, unknown>;
  return (
    c.necessary === true &&
    typeof c.analytics === "boolean" &&
    typeof c.marketing === "boolean" &&
    typeof c.thirdParty === "boolean"
  );
}

function readStoredRecord(): StoredConsentRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredConsentRecord>;
    if (!parsed || !isConsent(parsed.consent)) return null;
    if (parsed.expiresAt && new Date(parsed.expiresAt) < new Date()) {
      localStorage.removeItem(CONSENT_KEY);
      return null;
    }
    return parsed as StoredConsentRecord;
  } catch {
    return null;
  }
}

function storeConsent(consent: CookieConsent): StoredConsentRecord {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + CONSENT_EXPIRY_DAYS);
  const record: StoredConsentRecord = {
    consent,
    expiresAt: expiresAt.toISOString(),
    version: CONSENT_VERSION,
  };
  localStorage.setItem(CONSENT_KEY, JSON.stringify(record));
  return record;
}

// The GDPR endpoint is JWT-protected. Anonymous visitors' choices are kept in
// localStorage (the consent record itself); this only runs for signed-in
// users. It resolves true only when every category was accepted by the API.
async function syncConsentToServer(consent: CookieConsent, token: string): Promise<boolean> {
  const categories: Array<{ consentType: "analytics" | "marketing" | "third_party"; granted: boolean }> = [
    { consentType: "analytics", granted: consent.analytics },
    { consentType: "marketing", granted: consent.marketing },
    { consentType: "third_party", granted: consent.thirdParty },
  ];
  const results = await Promise.all(
    categories.map(({ consentType, granted }) =>
      fetch("/api/gdpr", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "consent", consentType, granted }),
      })
        .then((res) => res.ok)
        .catch(() => false)
    )
  );
  return results.every(Boolean);
}

export function CookieConsentProvider({ children }: { children: ReactNode }) {
  const token = useAuth((state) => state.token);
  const [consent, setConsent] = useState<CookieConsent | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  // Signature of the consent payload already synced for the current stored
  // record; seeded from localStorage so a page reload never double-posts.
  const syncedSignatureRef = useRef<string | null>(null);

  useEffect(() => {
    const record = readStoredRecord();
    if (record?.consent) {
      setConsent(record.consent);
      syncedSignatureRef.current = record.syncedSignature ?? null;
    } else {
      setShowBanner(true);
    }
  }, []);

  const updateConsent = useCallback((partial: Omit<CookieConsent, "necessary">) => {
    const full: CookieConsent = { necessary: true, ...partial };
    setConsent(full);
    storeConsent(full);
    setShowBanner(false);
  }, []);

  // Sync consent to the GDPR record only for authenticated users. Anonymous
  // choices stay local; if the visitor later signs in, the token change
  // retriggers this effect and back-fills the previously stored choice once.
  useEffect(() => {
    if (!token || !consent) return;
    const signature = JSON.stringify(consent);
    if (syncedSignatureRef.current === signature) return;

    let cancelled = false;
    void syncConsentToServer(consent, token).then((ok) => {
      if (cancelled || !ok) return;
      syncedSignatureRef.current = signature;
      try {
        const record = readStoredRecord();
        if (record) {
          localStorage.setItem(
            CONSENT_KEY,
            JSON.stringify({ ...record, syncedSignature: signature })
          );
        }
      } catch {
        /* localStorage unavailable — in-memory ref still prevents duplicates this session */
      }
    });

    return () => {
      cancelled = true;
    };
  }, [token, consent]);

  const acceptAll = useCallback(() => {
    updateConsent({ analytics: true, marketing: true, thirdParty: true });
  }, [updateConsent]);

  const rejectAll = useCallback(() => {
    updateConsent({ analytics: false, marketing: false, thirdParty: false });
  }, [updateConsent]);

  const reopenBanner = useCallback(() => {
    setShowBanner(true);
  }, []);

  return (
    <CookieConsentContext.Provider value={{ consent, showBanner, updateConsent, acceptAll, rejectAll, reopenBanner }}>
      {children}
      <CookieConsentBannerInner showBanner={showBanner} />
    </CookieConsentContext.Provider>
  );
}

function CookieConsentBannerInner({ showBanner }: { showBanner: boolean }) {
  const { acceptAll, rejectAll, updateConsent } = useContext(CookieConsentContext)!;
  const [showDetails, setShowDetails] = useState(false);
  const [analytics, setAnalytics] = useState(true);
  const [marketing, setMarketing] = useState(false);
  const [thirdParty, setThirdParty] = useState(false);

  if (!showBanner) return null;

  return (
    <div className="cookie-consent-overlay" role="region" aria-label="Cookie consent" style={{
      position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 9999, padding: "16px",
    }}>
      <div style={{
        maxWidth: 640, margin: "0 auto", background: K.g900,
        border: `1px solid ${K.control}`, borderRadius: 12,
        boxShadow: "0 -4px 30px rgba(0,0,0,0.5)", padding: "20px 24px",
      }}>
        <h3 style={{ color: K.t1, fontSize: "var(--fs-body)", fontWeight: 600, marginBottom: 8, marginTop: 0 }}>
          We value your privacy
        </h3>
        <p style={{ color: K.t3, fontSize: "var(--fs-small)", lineHeight: 1.6, margin: 0 }}>
          We use cookies to enhance your experience, analyze site traffic, and personalize content.
          You can manage your preferences or accept all cookies.{" "}
          <a href="/privacy" style={{ color: K.tBlue, textDecoration: "underline" }}>Privacy Policy</a>
          {" "}<a href="/privacy/consent" style={{ color: K.tBlue, textDecoration: "underline" }}>Cookie Settings</a>
        </p>

        <button
          onClick={() => setShowDetails(!showDetails)}
          style={{
            color: "#5C9EFF", fontSize: "var(--fs-caption)", marginTop: 8, background: "none",
            border: "none", cursor: "pointer", padding: 0,
          }}
        >
          {showDetails ? "Hide details" : "Customize preferences"}
        </button>

        {showDetails && (
          <div style={{ marginTop: 12, padding: 14, background: "var(--g850)", borderRadius: 8 }}>
            {[
              { label: "Necessary", desc: "Required for the platform to function", checked: true, locked: true },
              { label: "Analytics", desc: "Help us understand how you use the platform", checked: analytics, locked: false, onChange: () => setAnalytics(!analytics) },
              { label: "Marketing", desc: "Personalized ads and campaign recommendations", checked: marketing, locked: false, onChange: () => setMarketing(!marketing) },
              { label: "Third-Party", desc: "Data sharing with ad platforms (Meta, Google, TikTok)", checked: thirdParty, locked: false, onChange: () => setThirdParty(!thirdParty) },
            ].map((item) => (
              <div key={item.label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 0" }}>
                <div>
                  <div style={{ color: "var(--t1)", fontSize: "var(--fs-small)", fontWeight: 500 }}>{item.label}</div>
                  <div style={{ color: "var(--t3)", fontSize: "var(--fs-micro)" }}>{item.desc}</div>
                </div>
                {item.locked ? (
                  <span style={{ color: "var(--t-mint)", fontSize: "var(--fs-micro)", fontWeight: 500 }}>Always on</span>
                ) : (
                  <button
                    onClick={item.onChange}
                    style={{
                      width: 40, height: 22, borderRadius: 11, border: "none", cursor: "pointer",
                      background: item.checked ? "var(--blue)" : "var(--control)", position: "relative",
                      transition: "background 0.2s", padding: 0,
                    }}
                  >
                    <div style={{
                      width: 18, height: 18, borderRadius: "50%", background: "white",
                      position: "absolute", top: 2,
                      left: item.checked ? 20 : 2, transition: "left 0.2s",
                    }} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
          {showDetails ? (
            <button
              onClick={() => updateConsent({ analytics, marketing, thirdParty })}
              style={{
                padding: "10px 20px", borderRadius: 8, border: "none", cursor: "pointer",
                background: "var(--blue)", color: "white", fontSize: "var(--fs-small)", fontWeight: 600,
              }}
            >
              Save preferences
            </button>
          ) : (
            <button
              onClick={acceptAll}
              style={{
                padding: "10px 20px", borderRadius: 8, border: "none", cursor: "pointer",
                background: "var(--blue)", color: "white", fontSize: "var(--fs-small)", fontWeight: 600,
              }}
            >
              Accept all
            </button>
          )}
          <button
            onClick={rejectAll}
            style={{
              padding: "10px 20px", borderRadius: 8, border: "1px solid var(--control)",
              cursor: "pointer", background: "transparent", color: "var(--t3)", fontSize: "var(--fs-small)",
            }}
          >
            Reject all
          </button>
        </div>
      </div>
    </div>
  );
}
