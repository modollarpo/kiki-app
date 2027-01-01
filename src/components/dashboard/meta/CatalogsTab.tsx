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
import type {
  Product,
  ProductCatalog,
  ProductSet,
} from "@/lib/connectors/types";
import { useKikiStore } from "@/store";
import {
  EmptyHint,
  ErrorBanner,
  LoadingBlock,
  Td,
  Th,
  errorMessage,
} from "./shared";

interface CatalogsTabProps {
  token: string;
}

interface CatalogDetails {
  sets: ProductSet[];
  products: Product[];
}

export function CatalogsTab({ token }: CatalogsTabProps) {
  const addToast = useKikiStore((s) => s.addToast);

  const [catalogs, setCatalogs] = useState<ProductCatalog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [details, setDetails] = useState<CatalogDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const loadCatalogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await metaMarketing.catalogs(token);
      setCatalogs(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setError(errorMessage(err, "Failed to load product catalogs."));
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadDetails = useCallback(
    async (catalogId: string) => {
      setDetailsLoading(true);
      setDetailsError(null);
      try {
        const [sets, products] = await Promise.all([
          metaMarketing.productSets(token, catalogId),
          metaMarketing.products(token, catalogId),
        ]);
        setDetails({
          sets: Array.isArray(sets) ? sets : [],
          products: Array.isArray(products) ? products : [],
        });
      } catch (err) {
        setDetailsError(errorMessage(err, "Failed to load catalog products."));
        setDetails(null);
      } finally {
        setDetailsLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void loadCatalogs();
  }, [loadCatalogs]);

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) {
      addToast("error", "Catalog name is required.");
      return;
    }
    setCreating(true);
    try {
      await metaMarketing.createCatalog(token, name);
      addToast("success", `Catalog "${name}" created.`);
      setNewName("");
      await loadCatalogs();
    } catch (err) {
      addToast("error", errorMessage(err, "Failed to create catalog."));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (catalog: ProductCatalog) => {
    const confirmed = window.confirm(
      `Delete catalog "${catalog.name}"? Product sets and product references may be removed. This cannot be undone.`
    );
    if (!confirmed) return;
    setBusyId(catalog.id);
    try {
      await metaMarketing.deleteCatalog(token, catalog.id);
      addToast("success", "Catalog deleted.");
      if (expandedId === catalog.id) {
        setExpandedId(null);
        setDetails(null);
      }
      await loadCatalogs();
    } catch (err) {
      addToast("error", errorMessage(err, "Failed to delete catalog."));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggle = (catalog: ProductCatalog) => {
    if (expandedId === catalog.id) {
      setExpandedId(null);
      setDetails(null);
      setDetailsError(null);
      return;
    }
    setExpandedId(catalog.id);
    setDetails(null);
    void loadDetails(catalog.id);
  };

  return (
    <div className="flex flex-col gap-4">
      <Card accent={K.teal}>
        <h3 className="text-small font-bold m-0 mb-3" style={{ color: K.t1 }}>
          New product catalog
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-3 items-end">
          <Input
            id="catalog-name-input"
            label="Catalog name"
            placeholder="e.g. Spring 2027 Product Catalog"
            value={newName}
            onChange={setNewName}
          />
          <Button
            variant="teal"
            size="md"
            loading={creating}
            onClick={() => void handleCreate()}
            className="w-full sm:w-auto"
          >
            Create catalog
          </Button>
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={() => void loadCatalogs()} />}

      {loading ? (
        <Card padding={0}>
          <LoadingBlock label="Loading product catalogs…" />
        </Card>
      ) : catalogs.length === 0 && !error ? (
        <Card padding={0}>
          <EmptyState
            icon="🛍️"
            title="No product catalogs"
            body="Create a catalog to manage product sets and the items advertised by your Meta campaigns."
            cta="Create catalog"
            onCta={() => {
              const input = document.getElementById("catalog-name-input");
              input?.focus();
            }}
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {catalogs.map((catalog) => {
            const expanded = expandedId === catalog.id;
            const busy = busyId === catalog.id;
            return (
              <Card key={catalog.id} padding={16}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0" style={{ flex: "1 1 240px" }}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-small font-bold" style={{ color: K.t1 }}>
                        {catalog.name || "Untitled catalog"}
                      </span>
                      {catalog.category && (
                        <Badge color={K.teal}>{catalog.category}</Badge>
                      )}
                    </div>
                    <div
                      className="font-mono text-micro"
                      style={{ color: K.t3, marginTop: 3, overflowWrap: "anywhere" }}
                    >
                      {catalog.id}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="xs"
                      variant={expanded ? "primary" : "secondary"}
                      ariaLabel={`View products in ${catalog.name}`}
                      onClick={() => handleToggle(catalog)}
                    >
                      {expanded ? "Hide products" : "View products"}
                    </Button>
                    <Button
                      size="xs"
                      variant="danger"
                      disabled={busy}
                      loading={busy}
                      onClick={() => void handleDelete(catalog)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>

                {expanded && (
                  <div
                    className="mt-4"
                    style={{
                      borderTop: `1px solid ${K.cardBorder}`,
                      paddingTop: 16,
                    }}
                  >
                    {detailsLoading ? (
                      <LoadingBlock label="Loading product sets and products…" />
                    ) : detailsError ? (
                      <ErrorBanner
                        message={detailsError}
                        onRetry={() => void loadDetails(catalog.id)}
                      />
                    ) : (
                      <div className="flex flex-col gap-4">
                        <div>
                          <p
                            className="font-mono text-caption uppercase m-0 mb-2"
                            style={{ color: K.t4, letterSpacing: "0.12em" }}
                          >
                            Product sets
                          </p>
                          {details && details.sets.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                              {details.sets.map((set) => (
                                <Badge key={set.id} color={K.blue}>
                                  {set.name}
                                  {typeof set.product_count === "number"
                                    ? ` · ${set.product_count}`
                                    : ""}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <p className="text-caption m-0" style={{ color: K.t4 }}>
                              No product sets in this catalog.
                            </p>
                          )}
                        </div>

                        <div>
                          <p
                            className="font-mono text-caption uppercase m-0 mb-2"
                            style={{ color: K.t4, letterSpacing: "0.12em" }}
                          >
                            Products
                          </p>
                          {details && details.products.length > 0 ? (
                            <ScrollableTable ariaLabel={`Products in ${catalog.name}`}>
                              <table
                                className="w-full"
                                style={{ borderCollapse: "collapse", minWidth: 560 }}
                              >
                                <thead>
                                  <tr>
                                    <Th>Product</Th>
                                    <Th>SKU</Th>
                                    <Th>Product ID</Th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {details.products.map((product) => (
                                    <tr key={product.id}>
                                      <Td>
                                        <span
                                          className="text-small font-semibold"
                                          style={{ color: K.t1 }}
                                        >
                                          {product.name || "Unnamed product"}
                                        </span>
                                      </Td>
                                      <Td className="font-mono" style={{ whiteSpace: "nowrap" }}>
                                        {product.sku ? (
                                          product.sku
                                        ) : (
                                          <span style={{ color: K.t4 }}>—</span>
                                        )}
                                      </Td>
                                      <Td className="font-mono" style={{ whiteSpace: "nowrap" }}>
                                        {product.id}
                                      </Td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </ScrollableTable>
                          ) : (
                            <EmptyHint
                              title="No products"
                              body="This catalog has no product items returned by the Marketing API."
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
