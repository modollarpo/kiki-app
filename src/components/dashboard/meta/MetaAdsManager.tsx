"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AIThinking, Badge, Button, Card } from "@/components/ui";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, metaMarketing } from "@/lib/api";
import type { MetaConnectionStatus } from "@/lib/api";
import { K } from "@/lib/kdls";
import {
  ErrorBanner,
  LoadingBlock,
  TabButton,
  errorMessage,
} from "./shared";
import { CampaignsTab } from "./CampaignsTab";
import { AdSetsAdsTab } from "./AdSetsAdsTab";
import { InsightsTab } from "./InsightsTab";
import { CatalogsTab } from "./CatalogsTab";
import { DatasetsTab } from "./DatasetsTab";

const TABS = [
  { id: "campaigns", label: "Campaigns" },
  { id: "adsets", label: "Ad Sets & Ads" },
  { id: "insights", label: "Insights" },
  { id: "catalogs", label: "Catalogs" },
  { id: "datasets", label: "Datasets" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function MetaAdsManager() {
  const { token, loading: authLoading } = useAuth();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<TabId>("campaigns");
  const [status, setStatus] = useState<MetaConnectionStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [notConnected, setNotConnected] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !token) {
      router.push("/auth/login");
    }
  }, [authLoading, token, router]);

  const loadStatus = useCallback(async () => {
    if (!token) return;
    setStatusLoading(true);
    setStatusError(null);
    setNotConnected(false);
    try {
      const result = await metaMarketing.status(token);
      setStatus(result);
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.status === 409 || err.code === "META_NOT_CONNECTED")
      ) {
        setNotConnected(true);
      } else {
        setStatusError(errorMessage(err, "Failed to check the Meta Ads connection."));
      }
    } finally {
      setStatusLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) void loadStatus();
  }, [token, loadStatus]);

  if (authLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <AIThinking text="Loading..." />
      </div>
    );
  }

  if (!token) return null;

  const connected = status?.connected === true;
  const accountLabel = status?.accountName || status?.accountId || "Meta Ads account";
  const showGate = notConnected || (status !== null && !status.connected);

  return (
    <div className="w-full max-w-[1400px] mx-auto p-[clamp(14px,3vw,28px)]">
      {/* Page header */}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div className="min-w-0" style={{ flex: "1 1 280px" }}>
          <h1
            className="text-h2 font-bold m-0"
            style={{ color: K.t1, letterSpacing: "-0.02em" }}
          >
            Meta Ads Manager
          </h1>
          <p
            className="text-small m-0 mt-1"
            style={{ color: K.t2, maxWidth: 680, lineHeight: 1.55 }}
          >
            Live campaigns, ad sets, ads, insights, product catalogs and datasets
            from the Meta Marketing API.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto" style={{ minWidth: 0 }}>
          {statusLoading ? (
            <Badge color={K.t3} dot>
              Checking connection…
            </Badge>
          ) : connected ? (
            <Badge
              color={K.mint}
              dot
              pulse
              style={{ maxWidth: "100%", flexShrink: 1, minWidth: 0 }}
            >
              <span
                style={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  minWidth: 0,
                }}
              >
                Connected as {accountLabel}
              </span>
            </Badge>
          ) : notConnected ? (
            <Badge color={K.danger} dot>
              Not connected
            </Badge>
          ) : (
            <Badge color={K.warn} dot>
              Status unavailable
            </Badge>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => router.push("/dashboard/creative-library")}
          >
            Open Creative Library
          </Button>
        </div>
      </div>

      {/* Connection states */}
      {statusLoading ? (
        <Card padding={0}>
          <LoadingBlock label="Connecting to the Meta Marketing API…" />
        </Card>
      ) : showGate ? (
        <Card accent={K.gold} padding={28}>
          <div className="flex flex-col items-center text-center" style={{ padding: "24px 8px" }}>
            <div
              aria-hidden="true"
              className="flex items-center justify-center"
              style={{
                width: 56,
                height: 56,
                borderRadius: "var(--r-lg)",
                background: K.blueT,
                color: K.tBlue,
                fontFamily: K.sans,
                fontSize: "var(--fs-h2)",
                fontWeight: 700,
                marginBottom: 14,
              }}
            >
              ⓜ
            </div>
            <h2 className="text-h3 font-bold m-0" style={{ color: K.t1 }}>
              Connect Meta Ads
            </h2>
            <p
              className="text-small m-0"
              style={{ color: K.t2, maxWidth: 560, lineHeight: 1.7, marginTop: 10 }}
            >
              No active Meta integration was found for this workspace. Connect your
              Meta Business account in Settings → Integrations to manage campaigns,
              ad sets, ads, insights, product catalogs and datasets from this page.
            </p>
            <div className="mt-5">
              <Button
                variant="primary"
                size="md"
                onClick={() => router.push("/dashboard/settings")}
              >
                Go to Integrations
              </Button>
            </div>
          </div>
        </Card>
      ) : statusError ? (
        <ErrorBanner
          message={statusError}
          onRetry={() => void loadStatus()}
        />
      ) : connected ? (
        <>
          <div
            role="tablist"
            aria-label="Meta Ads Manager sections"
            className="flex flex-wrap gap-2 mb-6"
          >
            {TABS.map((tab) => (
              <TabButton
                key={tab.id}
                active={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </TabButton>
            ))}
          </div>

          {activeTab === "campaigns" && <CampaignsTab token={token} />}
          {activeTab === "adsets" && <AdSetsAdsTab token={token} />}
          {activeTab === "insights" && <InsightsTab token={token} />}
          {activeTab === "catalogs" && <CatalogsTab token={token} />}
          {activeTab === "datasets" && <DatasetsTab token={token} />}
        </>
      ) : null}
    </div>
  );
}
