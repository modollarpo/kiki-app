"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  ScrollableTable,
} from "@/components/ui";
import { K } from "@/lib/kdls";
import { metaMarketing } from "@/lib/api";
import type { PlatformCampaign } from "@/lib/connectors/types";
import { useKikiStore } from "@/store";
import {
  DarkSelect,
  ErrorBanner,
  LoadingBlock,
  NameIdCell,
  Td,
  Th,
  errorMessage,
  formatDate,
  formatMoney,
  humanizeEnum,
  statusColor,
} from "./shared";

const OBJECTIVES = [
  { value: "OUTCOME_SALES", label: "Sales" },
  { value: "OUTCOME_LEADS", label: "Leads" },
  { value: "OUTCOME_AWARENESS", label: "Awareness" },
  { value: "OUTCOME_TRAFFIC", label: "Traffic" },
  { value: "OUTCOME_ENGAGEMENT", label: "Engagement" },
];

interface CampaignsTabProps {
  token: string;
}

export function CampaignsTab({ token }: CampaignsTabProps) {
  const addToast = useKikiStore((s) => s.addToast);

  const [campaigns, setCampaigns] = useState<PlatformCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [objective, setObjective] = useState("OUTCOME_SALES");
  const [dailyBudget, setDailyBudget] = useState("");

  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await metaMarketing.campaigns(token);
      setCampaigns(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setError(errorMessage(err, "Failed to load campaigns"));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const resetForm = () => {
    setName("");
    setObjective("OUTCOME_SALES");
    setDailyBudget("");
  };

  const handleCreate = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      addToast("error", "Campaign name is required.");
      return;
    }
    let budget: number | undefined;
    if (dailyBudget.trim()) {
      budget = Number(dailyBudget);
      if (!Number.isFinite(budget) || budget <= 0) {
        addToast("error", "Daily budget must be a positive number.");
        return;
      }
    }
    setCreating(true);
    try {
      await metaMarketing.createCampaign(token, {
        name: trimmedName,
        objective,
        ...(budget !== undefined ? { dailyBudget: budget } : {}),
      });
      addToast("success", `Campaign "${trimmedName}" created.`);
      resetForm();
      setShowCreate(false);
      await load();
    } catch (err) {
      addToast("error", errorMessage(err, "Failed to create campaign."));
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (campaign: PlatformCampaign) => {
    const isActive = campaign.status === "active";
    const nextStatus: "ACTIVE" | "PAUSED" = isActive ? "PAUSED" : "ACTIVE";
    setBusyId(campaign.id);
    try {
      await metaMarketing.updateCampaign(token, campaign.id, { status: nextStatus });
      addToast("success", isActive ? "Campaign paused." : "Campaign activated.");
      await load();
    } catch (err) {
      addToast("error", errorMessage(err, "Failed to update campaign status."));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (campaign: PlatformCampaign) => {
    const confirmed = window.confirm(
      `Delete campaign "${campaign.name}"? This action cannot be undone.`
    );
    if (!confirmed) return;
    setBusyId(campaign.id);
    try {
      await metaMarketing.deleteCampaign(token, campaign.id);
      addToast("success", "Campaign deleted.");
      await load();
    } catch (err) {
      addToast("error", errorMessage(err, "Failed to delete campaign."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="text-small m-0" style={{ color: K.t3 }}>
          {loading
            ? "Loading campaigns…"
            : `${campaigns.length} campaign${campaigns.length === 1 ? "" : "s"} in this Meta account`}
        </p>
        <Button
          variant={showCreate ? "secondary" : "primary"}
          size="sm"
          onClick={() => setShowCreate((v) => !v)}
          ariaLabel={showCreate ? "Close new campaign form" : "Create a new campaign"}
        >
          {showCreate ? "Close" : "+ New campaign"}
        </Button>
      </div>

      {showCreate && (
        <Card accent={K.blue} className="mb-4">
          <h3 className="text-small font-bold m-0 mb-3" style={{ color: K.t1 }}>
            New campaign
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-3 items-end">
            <Input
              label="Campaign name"
              placeholder="e.g. Spring Sale — Prospecting"
              value={name}
              onChange={setName}
            />
            <div className="min-w-0">
              <label
                htmlFor="campaign-objective"
                className="block"
                style={{
                  fontFamily: K.sans,
                  fontSize: "var(--fs-caption)",
                  fontWeight: 500,
                  color: K.t2,
                  marginBottom: 6,
                }}
              >
                Objective
              </label>
              <DarkSelect
                id="campaign-objective"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                aria-label="Campaign objective"
              >
                {OBJECTIVES.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </DarkSelect>
            </div>
            <Input
              label="Daily budget (USD)"
              type="number"
              placeholder="50.00"
              value={dailyBudget}
              onChange={setDailyBudget}
            />
            <Button
              variant="mint"
              size="md"
              loading={creating}
              onClick={handleCreate}
              className="w-full md:w-auto"
            >
              Create campaign
            </Button>
          </div>
        </Card>
      )}

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onRetry={() => void load()} />
        </div>
      )}

      <Card padding={0}>
        {loading ? (
          <LoadingBlock label="Loading campaigns from Meta…" />
        ) : campaigns.length === 0 && !error ? (
          <EmptyState
            icon="📣"
            title="No campaigns yet"
            body="Create your first Meta campaign to start serving ads and collecting performance data."
            cta="Create campaign"
            onCta={() => setShowCreate(true)}
          />
        ) : (
          <ScrollableTable ariaLabel="Meta campaigns table">
            <table className="w-full" style={{ borderCollapse: "collapse", minWidth: 880 }}>
              <thead>
                <tr>
                  <Th>Campaign</Th>
                  <Th>Status</Th>
                  <Th>Objective</Th>
                  <Th>Daily budget</Th>
                  <Th>Created</Th>
                  <Th style={{ textAlign: "right" }}>Actions</Th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((campaign) => {
                  const isActive = campaign.status === "active";
                  const busy = busyId === campaign.id;
                  return (
                    <tr key={campaign.id}>
                      <Td>
                        <NameIdCell name={campaign.name || "Untitled campaign"} id={campaign.id} />
                      </Td>
                      <Td>
                        <Badge color={statusColor(campaign.status)} dot>
                          {String(campaign.status || "unknown").toUpperCase()}
                        </Badge>
                      </Td>
                      <Td style={{ whiteSpace: "nowrap" }}>
                        {humanizeEnum(campaign.objective)}
                      </Td>
                      <Td className="font-mono" style={{ whiteSpace: "nowrap" }}>
                        {formatMoney(campaign.dailyBudget)}
                      </Td>
                      <Td className="font-mono" style={{ whiteSpace: "nowrap" }}>
                        {formatDate(campaign.createdAt)}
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
                            onClick={() => void handleToggleStatus(campaign)}
                          >
                            {isActive ? "Pause" : "Resume"}
                          </Button>
                          <Button
                            size="xs"
                            variant="danger"
                            disabled={busy}
                            onClick={() => void handleDelete(campaign)}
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
    </div>
  );
}
