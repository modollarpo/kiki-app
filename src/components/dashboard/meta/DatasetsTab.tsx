"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  EmptyState,
  Input,
  ScrollableTable,
} from "@/components/ui";
import { K } from "@/lib/kdls";
import { metaMarketing } from "@/lib/api";
import type { Dataset } from "@/lib/connectors/types";
import { useKikiStore } from "@/store";
import {
  ErrorBanner,
  LoadingBlock,
  Td,
  Th,
  errorMessage,
} from "./shared";

interface DatasetsTabProps {
  token: string;
}

export function DatasetsTab({ token }: DatasetsTabProps) {
  const addToast = useKikiStore((s) => s.addToast);

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await metaMarketing.datasets(token);
      setDatasets(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setError(errorMessage(err, "Failed to load datasets."));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) {
      addToast("error", "Dataset name is required.");
      return;
    }
    setCreating(true);
    try {
      await metaMarketing.createDataset(token, name);
      addToast("success", `Dataset "${name}" created.`);
      setNewName("");
      await load();
    } catch (err) {
      addToast("error", errorMessage(err, "Failed to create dataset."));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (dataset: Dataset) => {
    const confirmed = window.confirm(
      `Delete dataset "${dataset.name}"? This may break Conversions API reporting. This cannot be undone.`
    );
    if (!confirmed) return;
    setBusyId(dataset.id);
    try {
      await metaMarketing.deleteDataset(token, dataset.id);
      addToast("success", "Dataset deleted.");
      await load();
    } catch (err) {
      addToast("error", errorMessage(err, "Failed to delete dataset."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card accent={K.blue}>
        <h3 className="text-small font-bold m-0 mb-3" style={{ color: K.t1 }}>
          New dataset
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-3 items-end">
          <Input
            id="dataset-name-input"
            label="Dataset name"
            placeholder="e.g. Web — Primary Pixel"
            value={newName}
            onChange={setNewName}
          />
          <Button
            variant="primary"
            size="md"
            loading={creating}
            onClick={() => void handleCreate()}
            className="w-full sm:w-auto"
          >
            Create dataset
          </Button>
        </div>
      </Card>

      <Card padding={16} accent={K.teal}>
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex items-center justify-center shrink-0"
            style={{
              width: 28,
              height: 28,
              borderRadius: "var(--r-md)",
              background: K.tealT,
              color: K.tTeal,
              fontFamily: K.sans,
              fontWeight: 700,
            }}
          >
            i
          </span>
          <p className="text-small m-0" style={{ color: K.t2, lineHeight: 1.6 }}>
            Datasets (pixels) power Conversions API and audience matching.
            Connect the dataset to your ad account in Meta Events Manager.
          </p>
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      <Card padding={0}>
        {loading ? (
          <LoadingBlock label="Loading datasets…" />
        ) : datasets.length === 0 && !error ? (
          <EmptyState
            icon="◈"
            title="No datasets"
            body="Create a dataset to start collecting web and server-side conversion signals for Meta optimization."
            cta="Create dataset"
            onCta={() => document.getElementById("dataset-name-input")?.focus()}
          />
        ) : (
          <ScrollableTable ariaLabel="Meta datasets table">
            <table className="w-full" style={{ borderCollapse: "collapse", minWidth: 520 }}>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Dataset ID</Th>
                  <Th style={{ textAlign: "right" }}>Actions</Th>
                </tr>
              </thead>
              <tbody>
                {datasets.map((dataset) => {
                  const busy = busyId === dataset.id;
                  return (
                    <tr key={dataset.id}>
                      <Td>
                        <span
                          className="text-small font-semibold"
                          style={{ color: K.t1 }}
                        >
                          {dataset.name || "Untitled dataset"}
                        </span>
                      </Td>
                      <Td>
                        <span
                          className="font-mono text-caption"
                          style={{
                            color: K.t2,
                            display: "inline-block",
                            maxWidth: 280,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                          title={dataset.id}
                        >
                          {dataset.id}
                        </span>
                      </Td>
                      <Td>
                        <div className="flex justify-end">
                          <Button
                            size="xs"
                            variant="danger"
                            disabled={busy}
                            loading={busy}
                            onClick={() => void handleDelete(dataset)}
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
