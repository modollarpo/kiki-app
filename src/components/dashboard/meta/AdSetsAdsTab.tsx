"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  Input,
  ScrollableTable,
} from "@/components/ui";
import { K } from "@/lib/kdls";
import { metaMarketing } from "@/lib/api";
import type {
  AdCreative,
  AdSet,
  MetaAd,
  PlatformCampaign,
} from "@/lib/connectors/types";
import { useKikiStore } from "@/store";
import {
  DarkSelect,
  EmptyHint,
  ErrorBanner,
  LoadingBlock,
  NameIdCell,
  Td,
  Th,
  errorMessage,
  formatMoney,
  statusColor,
} from "./shared";

interface AdSetsAdsTabProps {
  token: string;
}

export function AdSetsAdsTab({ token }: AdSetsAdsTabProps) {
  const router = useRouter();
  const addToast = useKikiStore((s) => s.addToast);
  const adsSectionRef = useRef<HTMLDivElement | null>(null);

  // ── Campaigns ────────────────────────────────────────────
  const [campaigns, setCampaigns] = useState<PlatformCampaign[]>([]);
  const [campaignsLoading, setCampaignsLoading] = useState(true);
  const [campaignsError, setCampaignsError] = useState<string | null>(null);
  const [selectedCampaignId, setSelectedCampaignId] = useState("");

  // ── Ad sets ──────────────────────────────────────────────
  const [adSets, setAdSets] = useState<AdSet[]>([]);
  const [adSetsLoading, setAdSetsLoading] = useState(false);
  const [adSetsError, setAdSetsError] = useState<string | null>(null);
  const [newAdSetName, setNewAdSetName] = useState("");
  const [newAdSetBudget, setNewAdSetBudget] = useState("");
  const [creatingAdSet, setCreatingAdSet] = useState(false);
  const [busyAdSetId, setBusyAdSetId] = useState<string | null>(null);

  // ── Ads ───────────────────────────────────────────────────
  const [selectedAdSetId, setSelectedAdSetId] = useState<string | null>(null);
  const [ads, setAds] = useState<MetaAd[]>([]);
  const [adsLoading, setAdsLoading] = useState(false);
  const [adsError, setAdsError] = useState<string | null>(null);
  const [newAdName, setNewAdName] = useState("");
  const [newAdCreativeIds, setNewAdCreativeIds] = useState("");
  const [creatingAd, setCreatingAd] = useState(false);
  const [busyAdId, setBusyAdId] = useState<string | null>(null);

  // ── Creatives (read-only) ─────────────────────────────────
  const [creatives, setCreatives] = useState<AdCreative[]>([]);
  const [creativesLoading, setCreativesLoading] = useState(false);
  const [creativesError, setCreativesError] = useState<string | null>(null);
  const [creativesLoaded, setCreativesLoaded] = useState(false);
  const [showCreatives, setShowCreatives] = useState(false);

  // ── Loaders ───────────────────────────────────────────────
  const loadCampaigns = useCallback(async () => {
    setCampaignsLoading(true);
    setCampaignsError(null);
    try {
      const rows = await metaMarketing.campaigns(token);
      setCampaigns(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setCampaignsError(errorMessage(err, "Failed to load campaigns."));
    } finally {
      setCampaignsLoading(false);
    }
  }, [token]);

  const loadAdSets = useCallback(
    async (campaignId: string) => {
      setAdSetsLoading(true);
      setAdSetsError(null);
      setSelectedAdSetId(null);
      setAds([]);
      try {
        const rows = await metaMarketing.adSets(token, campaignId);
        setAdSets(Array.isArray(rows) ? rows : []);
      } catch (err) {
        setAdSetsError(errorMessage(err, "Failed to load ad sets."));
        setAdSets([]);
      } finally {
        setAdSetsLoading(false);
      }
    },
    [token]
  );

  const loadAds = useCallback(
    async (adSetId: string) => {
      setAdsLoading(true);
      setAdsError(null);
      try {
        const rows = await metaMarketing.ads(token, adSetId);
        setAds(Array.isArray(rows) ? rows : []);
      } catch (err) {
        setAdsError(errorMessage(err, "Failed to load ads."));
        setAds([]);
      } finally {
        setAdsLoading(false);
      }
    },
    [token]
  );

  const loadCreatives = useCallback(async () => {
    setShowCreatives(true);
    setCreativesLoading(true);
    setCreativesError(null);
    try {
      const rows = await metaMarketing.creatives(token);
      setCreatives(Array.isArray(rows) ? rows : []);
      setCreativesLoaded(true);
    } catch (err) {
      setCreativesError(errorMessage(err, "Failed to load ad creatives."));
    } finally {
      setCreativesLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  // Auto-select the first campaign once the list arrives.
  useEffect(() => {
    if (!selectedCampaignId && campaigns.length > 0) {
      setSelectedCampaignId(campaigns[0].id);
    }
  }, [campaigns, selectedCampaignId]);

  useEffect(() => {
    if (selectedCampaignId) void loadAdSets(selectedCampaignId);
  }, [selectedCampaignId, loadAdSets]);

  useEffect(() => {
    if (selectedAdSetId) void loadAds(selectedAdSetId);
  }, [selectedAdSetId, loadAds]);

  const selectedAdSet = adSets.find((a) => a.id === selectedAdSetId) ?? null;

  // ── Ad set mutations ──────────────────────────────────────
  const handleCreateAdSet = async () => {
    if (!selectedCampaignId) {
      addToast("error", "Select a campaign first.");
      return;
    }
    const name = newAdSetName.trim();
    if (!name) {
      addToast("error", "Ad set name is required.");
      return;
    }
    let budget: number | undefined;
    if (newAdSetBudget.trim()) {
      budget = Number(newAdSetBudget);
      if (!Number.isFinite(budget) || budget <= 0) {
        addToast("error", "Daily budget must be a positive number.");
        return;
      }
    }
    setCreatingAdSet(true);
    try {
      await metaMarketing.createAdSet(token, selectedCampaignId, {
        name,
        ...(budget !== undefined ? { dailyBudget: budget } : {}),
      });
      addToast("success", `Ad set "${name}" created.`);
      setNewAdSetName("");
      setNewAdSetBudget("");
      await loadAdSets(selectedCampaignId);
    } catch (err) {
      addToast("error", errorMessage(err, "Failed to create ad set."));
    } finally {
      setCreatingAdSet(false);
    }
  };

  const handleToggleAdSet = async (adSet: AdSet) => {
    const isActive = adSet.status?.toUpperCase() === "ACTIVE";
    const nextStatus: "ACTIVE" | "PAUSED" = isActive ? "PAUSED" : "ACTIVE";
    setBusyAdSetId(adSet.id);
    try {
      await metaMarketing.updateAdSet(token, adSet.id, { status: nextStatus });
      addToast("success", isActive ? "Ad set paused." : "Ad set activated.");
      if (selectedCampaignId) await loadAdSets(selectedCampaignId);
    } catch (err) {
      addToast("error", errorMessage(err, "Failed to update ad set."));
    } finally {
      setBusyAdSetId(null);
    }
  };

  const handleDeleteAdSet = async (adSet: AdSet) => {
    const confirmed = window.confirm(
      `Delete ad set "${adSet.name}"? Its ads may stop delivering. This cannot be undone.`
    );
    if (!confirmed) return;
    setBusyAdSetId(adSet.id);
    try {
      await metaMarketing.deleteAdSet(token, adSet.id);
      addToast("success", "Ad set deleted.");
      if (selectedAdSetId === adSet.id) {
        setSelectedAdSetId(null);
        setAds([]);
      }
      if (selectedCampaignId) await loadAdSets(selectedCampaignId);
    } catch (err) {
      addToast("error", errorMessage(err, "Failed to delete ad set."));
    } finally {
      setBusyAdSetId(null);
    }
  };

  const handleViewAds = (adSet: AdSet) => {
    setSelectedAdSetId(adSet.id);
    adsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  // ── Ad mutations ──────────────────────────────────────────
  const handleCreateAd = async () => {
    if (!selectedAdSetId) {
      addToast("error", "Select an ad set first.");
      return;
    }
    const name = newAdName.trim();
    const creativeIds = newAdCreativeIds
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    if (!name && creativeIds.length === 0) {
      addToast("error", "Enter an ad name or at least one creative ID.");
      return;
    }
    setCreatingAd(true);
    try {
      await metaMarketing.createAd(token, selectedAdSetId, {
        ...(name ? { name } : {}),
        ...(creativeIds.length > 0 ? { creativeIds } : {}),
      });
      addToast("success", "Ad created.");
      setNewAdName("");
      setNewAdCreativeIds("");
      await loadAds(selectedAdSetId);
    } catch (err) {
      addToast("error", errorMessage(err, "Failed to create ad."));
    } finally {
      setCreatingAd(false);
    }
  };

  const handleToggleAd = async (ad: MetaAd) => {
    const isActive = ad.status?.toUpperCase() === "ACTIVE";
    const nextStatus: "ACTIVE" | "PAUSED" = isActive ? "PAUSED" : "ACTIVE";
    setBusyAdId(ad.id);
    try {
      await metaMarketing.updateAd(token, ad.id, { status: nextStatus });
      addToast("success", isActive ? "Ad paused." : "Ad activated.");
      if (selectedAdSetId) await loadAds(selectedAdSetId);
    } catch (err) {
      addToast("error", errorMessage(err, "Failed to update ad."));
    } finally {
      setBusyAdId(null);
    }
  };

  const handleDeleteAd = async (ad: MetaAd) => {
    const confirmed = window.confirm(
      `Delete ad "${ad.name || ad.id}"? This cannot be undone.`
    );
    if (!confirmed) return;
    setBusyAdId(ad.id);
    try {
      await metaMarketing.deleteAd(token, ad.id);
      addToast("success", "Ad deleted.");
      if (selectedAdSetId) await loadAds(selectedAdSetId);
    } catch (err) {
      addToast("error", errorMessage(err, "Failed to delete ad."));
    } finally {
      setBusyAdId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Campaign selector */}
      <Card padding={16}>
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,360px)_1fr] gap-3 md:items-end">
          <div className="min-w-0">
            <label
              htmlFor="meta-campaign-select"
              className="block"
              style={{
                fontFamily: K.sans,
                fontSize: "var(--fs-caption)",
                fontWeight: 500,
                color: K.t2,
                marginBottom: 6,
              }}
            >
              Campaign
            </label>
            <DarkSelect
              id="meta-campaign-select"
              value={selectedCampaignId}
              disabled={campaignsLoading || campaigns.length === 0}
              onChange={(e) => setSelectedCampaignId(e.target.value)}
              aria-label="Select campaign"
            >
              {campaigns.length === 0 ? (
                <option value="">
                  {campaignsLoading ? "Loading campaigns…" : "No campaigns available"}
                </option>
              ) : (
                <>
                  {!selectedCampaignId && (
                    <option value="" disabled>
                      Select campaign…
                    </option>
                  )}
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name || c.id}
                    </option>
                  ))}
                </>
              )}
            </DarkSelect>
          </div>
          <p className="text-caption m-0" style={{ color: K.t3, lineHeight: 1.5 }}>
            Ad sets, bids and ads are managed at the campaign&apos;s ad-set level.
            Select a campaign to load its ad sets.
          </p>
        </div>
        {campaignsError && (
          <div className="mt-3">
            <ErrorBanner message={campaignsError} onRetry={() => void loadCampaigns()} />
          </div>
        )}
      </Card>

      {/* Ad sets */}
      <Card padding={0}>
        <div className="p-4 pb-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-small font-bold m-0" style={{ color: K.t1 }}>
              Ad sets
              <span className="font-mono text-caption font-normal ml-2" style={{ color: K.t3 }}>
                {adSets.length}
              </span>
            </h3>
          </div>

          <div
            className="grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] gap-3 items-end mb-4"
            style={{
              padding: 12,
              background: K.g850,
              border: `1px solid ${K.control}`,
              borderRadius: "var(--r-md)",
            }}
          >
            <Input
              label="New ad set name"
              placeholder="e.g. Lookalike 1% — US"
              value={newAdSetName}
              onChange={setNewAdSetName}
            />
            <Input
              label="Daily budget (USD)"
              type="number"
              placeholder="50.00"
              value={newAdSetBudget}
              onChange={setNewAdSetBudget}
            />
            <Button
              variant="mint"
              size="md"
              loading={creatingAdSet}
              disabled={!selectedCampaignId}
              onClick={() => void handleCreateAdSet()}
              className="w-full md:w-auto"
            >
              Add ad set
            </Button>
          </div>

          {adSetsError && (
            <div className="mb-3">
              <ErrorBanner message={adSetsError} onRetry={() => selectedCampaignId && void loadAdSets(selectedCampaignId)} />
            </div>
          )}
        </div>

        {adSetsLoading ? (
          <LoadingBlock label="Loading ad sets…" />
        ) : adSets.length === 0 && !adSetsError ? (
          <EmptyHint
            title={selectedCampaignId ? "No ad sets in this campaign" : "Select a campaign"}
            body={
              selectedCampaignId
                ? "Create the first ad set with the form above."
                : "Choose a campaign to view and manage its ad sets."
            }
          />
        ) : (
          <ScrollableTable ariaLabel="Meta ad sets table">
            <table className="w-full" style={{ borderCollapse: "collapse", minWidth: 820 }}>
              <thead>
                <tr>
                  <Th>Ad set</Th>
                  <Th>Status</Th>
                  <Th>Daily budget</Th>
                  <Th>Bid amount</Th>
                  <Th style={{ textAlign: "right" }}>Actions</Th>
                </tr>
              </thead>
              <tbody>
                {adSets.map((adSet) => {
                  const isActive = adSet.status?.toUpperCase() === "ACTIVE";
                  const busy = busyAdSetId === adSet.id;
                  const isSelected = selectedAdSetId === adSet.id;
                  return (
                    <tr key={adSet.id} style={isSelected ? { background: K.blueT } : undefined}>
                      <Td>
                        <NameIdCell name={adSet.name || "Untitled ad set"} id={adSet.id} />
                      </Td>
                      <Td>
                        <Badge color={statusColor(adSet.status)} dot>
                          {String(adSet.status || "unknown").toUpperCase()}
                        </Badge>
                      </Td>
                      <Td className="font-mono" style={{ whiteSpace: "nowrap" }}>
                        {formatMoney(adSet.dailyBudget)}
                      </Td>
                      <Td className="font-mono" style={{ whiteSpace: "nowrap" }}>
                        {formatMoney(adSet.bidAmount)}
                      </Td>
                      <Td>
                        <div
                          className="flex flex-wrap items-center justify-end gap-2"
                          style={{ minWidth: 250 }}
                        >
                          <Button
                            size="xs"
                            variant={isSelected ? "primary" : "secondary"}
                            ariaLabel={`View ads for ${adSet.name}`}
                            onClick={() => handleViewAds(adSet)}
                          >
                            {isSelected ? "Viewing ads" : "View ads"}
                          </Button>
                          <Button
                            size="xs"
                            variant={isActive ? "gold" : "mint"}
                            disabled={busy}
                            loading={busy}
                            onClick={() => void handleToggleAdSet(adSet)}
                          >
                            {isActive ? "Pause" : "Resume"}
                          </Button>
                          <Button
                            size="xs"
                            variant="danger"
                            disabled={busy}
                            onClick={() => void handleDeleteAdSet(adSet)}
                          >
                            Delete
                          </Button>
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollableTable>
        )}
      </Card>

      {/* Ads */}
      <Card padding={0} >
        <div ref={adsSectionRef} className="p-4 pb-0" style={{ scrollMarginTop: 80 }}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <h3 className="text-small font-bold m-0" style={{ color: K.t1 }}>
              Ads
              {selectedAdSet && (
                <span className="font-mono text-caption font-normal ml-2" style={{ color: K.blue }}>
                  {selectedAdSet.name}
                </span>
              )}
            </h3>
            {selectedAdSet && (
              <span className="font-mono text-caption" style={{ color: K.t3 }}>
                {ads.length} ad{ads.length === 1 ? "" : "s"}
              </span>
            )}
          </div>
          <p className="text-caption m-0 mb-3" style={{ color: K.t3 }}>
            {selectedAdSet
              ? "Create ads against existing creative IDs, then pause, resume or remove them."
              : "Click “View ads” on an ad set to manage its ads."}
          </p>

          {selectedAdSet && (
            <div
              className="grid grid-cols-1 md:grid-cols-[minmax(0,1.4fr)_minmax(0,2fr)_auto] gap-3 items-end mb-4"
              style={{
                padding: 12,
                background: K.g850,
                border: `1px solid ${K.control}`,
                borderRadius: "var(--r-md)",
              }}
            >
              <Input
                label="Ad name"
                placeholder="e.g. Spring Sale — Video v3"
                value={newAdName}
                onChange={setNewAdName}
              />
              <Input
                label="Creative IDs (comma-separated)"
                placeholder="120193..., 120194..."
                mono
                value={newAdCreativeIds}
                onChange={setNewAdCreativeIds}
              />
              <Button
                variant="mint"
                size="md"
                loading={creatingAd}
                onClick={() => void handleCreateAd()}
                className="w-full md:w-auto"
              >
                Add ad
              </Button>
            </div>
          )}

          {adsError && (
            <div className="mb-3">
              <ErrorBanner
                message={adsError}
                onRetry={() => selectedAdSetId && void loadAds(selectedAdSetId)}
              />
            </div>
          )}
        </div>

        {!selectedAdSet ? (
          <EmptyHint
            title="No ad set selected"
            body="Expand an ad set’s ads with the “View ads” action to see and manage individual ads."
          />
        ) : adsLoading ? (
          <LoadingBlock label="Loading ads…" />
        ) : ads.length === 0 && !adsError ? (
          <EmptyHint
            title="No ads in this ad set"
            body="Use the form above to create an ad from one or more creative IDs."
          />
        ) : (
          <ScrollableTable ariaLabel="Meta ads table">
            <table className="w-full" style={{ borderCollapse: "collapse", minWidth: 720 }}>
              <thead>
                <tr>
                  <Th>Ad</Th>
                  <Th>Status</Th>
                  <Th>Creative ID</Th>
                  <Th style={{ textAlign: "right" }}>Actions</Th>
                </tr>
              </thead>
              <tbody>
                {ads.map((ad) => {
                  const isActive = ad.status?.toUpperCase() === "ACTIVE";
                  const busy = busyAdId === ad.id;
                  return (
                    <tr key={ad.id}>
                      <Td>
                        <NameIdCell name={ad.name || "Untitled ad"} id={ad.id} />
                      </Td>
                      <Td>
                        <Badge color={statusColor(ad.status)} dot>
                          {String(ad.status || "unknown").toUpperCase()}
                        </Badge>
                      </Td>
                      <Td>
                        {ad.creativeId ? (
                          <span
                            className="font-mono text-caption"
                            style={{
                              color: K.t2,
                              display: "inline-block",
                              maxWidth: 220,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                            title={ad.creativeId}
                          >
                            {ad.creativeId}
                          </span>
                        ) : (
                          <span style={{ color: K.t4 }}>—</span>
                        )}
                      </Td>
                      <Td>
                        <div
                          className="flex flex-wrap items-center justify-end gap-2"
                          style={{ minWidth: 168 }}
                        >
                          <Button
                            size="xs"
                            variant={isActive ? "gold" : "mint"}
                            disabled={busy}
                            loading={busy}
                            onClick={() => void handleToggleAd(ad)}
                          >
                            {isActive ? "Pause" : "Resume"}
                          </Button>
                          <Button
                            size="xs"
                            variant="danger"
                            disabled={busy}
                            onClick={() => void handleDeleteAd(ad)}
                          >
                            Delete
                          </Button>
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollableTable>
        )}
      </Card>

      {/* Read-only creatives */}
      <Card padding={16}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-small font-bold m-0" style={{ color: K.t1 }}>
              Account ad creatives
              <Badge color={K.t3} className="ml-2">
                Read-only
              </Badge>
            </h3>
            <p className="text-caption m-0 mt-1" style={{ color: K.t3 }}>
              Creatives attached to ads across this Meta ad account.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {showCreatives && (
              <Button size="sm" variant="ghost" onClick={() => setShowCreatives(false)}>
                Hide
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              loading={creativesLoading}
              onClick={() => void loadCreatives()}
            >
              {creativesLoaded ? "Refresh creatives" : "Load creatives"}
            </Button>
          </div>
        </div>

        {showCreatives && (
          <div className="mt-4">
            {creativesError ? (
              <ErrorBanner message={creativesError} onRetry={() => void loadCreatives()} />
            ) : creativesLoading && !creativesLoaded ? (
              <LoadingBlock label="Loading ad creatives…" />
            ) : creatives.length === 0 ? (
              <EmptyHint title="No ad creatives found" body="This account has no creatives returned by the Marketing API." />
            ) : (
              <ScrollableTable ariaLabel="Meta ad creatives table">
                <table className="w-full" style={{ borderCollapse: "collapse", minWidth: 640 }}>
                  <thead>
                    <tr>
                      <Th>Creative</Th>
                      <Th>Object</Th>
                      <Th>Status</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {creatives.map((creative) => (
                      <tr key={creative.id}>
                        <Td>
                          <NameIdCell name={creative.name || "Unnamed creative"} id={creative.id} />
                        </Td>
                        <Td>
                          <span className="font-mono text-caption" style={{ color: K.t2 }}>
                            {creative.objectType}
                            {creative.objectId ? ` · ${creative.objectId}` : ""}
                          </span>
                        </Td>
                        <Td>
                          <Badge color={statusColor(creative.status)}>
                            {String(creative.status || "UNKNOWN").toUpperCase()}
                          </Badge>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollableTable>
            )}
            <div
              className="flex flex-wrap items-center gap-2 mt-3"
              style={{
                padding: "10px 12px",
                background: K.blueT,
                border: `1px solid ${K.blue}`,
                borderRadius: "var(--r-md)",
              }}
            >
              <span className="text-caption" style={{ color: K.t2 }}>
                Manage image and video assets in the Creative Library.
              </span>
              <Button
                size="xs"
                variant="ghost"
                onClick={() => router.push("/dashboard/creative-library")}
              >
                Open Creative Library →
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
