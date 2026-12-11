"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { AlertCircle, Plus, RefreshCw, Search, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  buildProofsApiUrl,
  DASHBOARD_STATUS_FILTERS,
  filterProofs,
  MAX_DASHBOARD_SEARCH_LENGTH,
  type DashboardStatusFilter,
} from "@/components/dashboard/dashboard-utils";
import { ProofStatsCards } from "@/components/dashboard/proof-stats-cards";
import { ProofsTable } from "@/components/dashboard/proofs-table";
import { QrModal } from "@/components/dashboard/qr-modal";
import type { ApiResponse, ListProofsResponse } from "@/types/api";
import type { ExportProof } from "@/types/export-proof";

const SEARCH_DEBOUNCE_MS = 250;

interface FetchState {
  requestKey: string;
  data: ListProofsResponse | null;
  errorMessage: string | null;
}

function extractApiErrorMessage(json: unknown): string | null {
  if (
    json &&
    typeof json === "object" &&
    "error" in json &&
    json.error &&
    typeof json.error === "object" &&
    "message" in json.error &&
    typeof json.error.message === "string"
  ) {
    return json.error.message;
  }
  return null;
}

function isValidListProofsData(value: unknown): value is ListProofsResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ListProofsResponse>;
  return (
    Array.isArray(candidate.proofs) &&
    typeof candidate.total === "number" &&
    Boolean(candidate.stats) &&
    typeof candidate.stats?.total === "number"
  );
}

export function ExporterDashboardClient() {
  const searchInputId = useId();

  const [statusFilter, setStatusFilter] =
    useState<DashboardStatusFilter>("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [refreshCounter, setRefreshCounter] = useState(0);

  const [fetchState, setFetchState] = useState<FetchState>({
    requestKey: "",
    data: null,
    errorMessage: null,
  });
  const [qrModalState, setQrModalState] = useState<{
    proof: ExportProof | null;
    session: number;
  }>({
    proof: null,
    session: 0,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const currentRequestKey = `${statusFilter}|${debouncedQuery}|${refreshCounter}`;

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    const load = async () => {
      try {
        const url = buildProofsApiUrl({
          status: statusFilter,
          q: debouncedQuery,
        });
        const response = await fetch(url, {
          method: "GET",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });

        let json: ApiResponse<ListProofsResponse> | null = null;
        try {
          json = (await response.json()) as ApiResponse<ListProofsResponse>;
        } catch {
          json = null;
        }

        if (cancelled) return;

        const apiErrorMessage = extractApiErrorMessage(json);

        if (
          !response.ok ||
          !json ||
          json.ok !== true ||
          !isValidListProofsData(json.data)
        ) {
          let message: string;
          if (response.status === 501) {
            message =
              "Export proof listing service (GET /api/proofs) is not yet enabled on the backend. Live records will appear here once the API endpoint is active.";
          } else if (response.status === 503) {
            message =
              apiErrorMessage ??
              "Proof registry service is temporarily unavailable. Please try again shortly.";
          } else {
            message =
              apiErrorMessage ??
              `Could not load export proofs (HTTP ${response.status}).`;
          }
          setFetchState({
            requestKey: currentRequestKey,
            data: null,
            errorMessage: message,
          });
          return;
        }

        setFetchState({
          requestKey: currentRequestKey,
          data: json.data,
          errorMessage: null,
        });
      } catch (err) {
        if (
          cancelled ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        setFetchState({
          requestKey: currentRequestKey,
          data: null,
          errorMessage:
            "Network error while loading export proofs. Check that the server is reachable and retry.",
        });
      }
    };

    void load();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [currentRequestKey, statusFilter, debouncedQuery]);

  const isLoading = fetchState.requestKey !== currentRequestKey;
  const data = fetchState.data;
  const errorMessage =
    fetchState.requestKey === currentRequestKey ? fetchState.errorMessage : null;

  const visibleProofs = useMemo(() => {
    if (!data) return [];
    if (fetchState.requestKey === currentRequestKey) {
      return data.proofs;
    }
    return filterProofs(data.proofs, statusFilter, debouncedQuery);
  }, [
    data,
    fetchState.requestKey,
    currentRequestKey,
    statusFilter,
    debouncedQuery,
  ]);

  const hasActiveFilters =
    statusFilter !== "all" || debouncedQuery.length > 0;

  const handleResetFilters = () => {
    setStatusFilter("all");
    setSearchInput("");
    setDebouncedQuery("");
  };

  const handleRefresh = () => {
    setRefreshCounter((c) => c + 1);
  };

  const handleOpenQr = (proof: ExportProof) => {
    setQrModalState((prev) => ({
      proof,
      session: prev.session + 1,
    }));
  };

  const handleCloseQr = () => {
    setQrModalState((prev) => ({
      proof: null,
      session: prev.session,
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
            Exporter Ledger · Cardano Preprod
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-foreground">
            Exporter Dashboard
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Track issued export proofs, on-chain Cardano Preprod anchors, and
            shareable buyer QR codes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="default"
            onClick={handleRefresh}
            disabled={isLoading}
            className="swiss-interactive"
          >
            <RefreshCw
              className={`size-4 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </Button>
          <Link
            href="/issue"
            className={buttonVariants({
              variant: "default",
              size: "default",
              className: "swiss-interactive",
            })}
          >
            <Plus className="size-4" aria-hidden="true" />
            Issue New Proof
          </Link>
        </div>
      </div>

      <ProofStatsCards
        stats={data?.stats ?? null}
        isLoading={isLoading && !data}
      />

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-sm text-destructive">
            <AlertCircle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <p>{errorMessage}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            className="shrink-0"
          >
            Retry
          </Button>
        </div>
      )}

      <section
        aria-label="Issued export proofs registry"
        className="overflow-hidden rounded-lg border border-border bg-card"
      >
        <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-full overflow-x-auto overflow-y-hidden pb-0.5 md:pb-0">
            <Tabs
              value={statusFilter}
              onValueChange={(nextValue) => {
                if (
                  nextValue === "all" ||
                  nextValue === "anchored" ||
                  nextValue === "draft" ||
                  nextValue === "revoked"
                ) {
                  setStatusFilter(nextValue);
                }
              }}
            >
              <TabsList
                aria-label="Filter export proofs by status"
                className="rounded-md border border-border bg-secondary p-0.5 group-data-horizontal/tabs:h-9"
              >
                {DASHBOARD_STATUS_FILTERS.map((tab) => {
                  const count =
                    data?.stats && tab.value === "all"
                      ? data.stats.total
                      : data?.stats && tab.value !== "all"
                        ? data.stats[tab.value]
                        : null;

                  return (
                    <TabsTrigger
                      key={tab.value}
                      value={tab.value}
                      className="rounded-sm px-2.5 text-xs font-medium text-muted-foreground data-active:bg-card data-active:text-foreground sm:px-3"
                    >
                      <span>{tab.label}</span>
                      {count !== null && (
                        <span className="ml-1 font-mono text-[11px] text-muted-foreground tabular-nums">
                          {count}
                        </span>
                      )}
                    </TabsTrigger>
                  );
                })}
              </TabsList>
            </Tabs>
          </div>

          <div className="relative w-full md:max-w-xs">
            <label htmlFor={searchInputId} className="sr-only">
              Search proofs by code, buyer, reference, or file name
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={searchInputId}
              type="search"
              maxLength={MAX_DASHBOARD_SEARCH_LENGTH}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search code, buyer, ref, file..."
              className="h-9 bg-background pr-9 pl-8 text-base md:text-sm [&::-webkit-search-cancel-button]:hidden"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedQuery("");
                }}
                aria-label="Clear search query"
                className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <ProofsTable
          proofs={visibleProofs}
          isLoading={isLoading && !data}
          hasError={Boolean(errorMessage)}
          hasActiveFilters={hasActiveFilters}
          onRetry={handleRefresh}
          onResetFilters={handleResetFilters}
          onOpenQr={handleOpenQr}
        />

        {data && (
          <div
            aria-live="polite"
            className={[
              "flex flex-wrap items-center justify-between gap-2 border-t border-border bg-secondary/40 px-4 py-2.5 font-mono text-[11px] text-muted-foreground transition-opacity",
              isLoading ? "opacity-60" : "opacity-100",
            ].join(" ")}
          >
            <span>
              Showing{" "}
              <strong className="text-foreground">{visibleProofs.length}</strong>{" "}
              of <strong className="text-foreground">{data.total}</strong>{" "}
              export proof{data.total === 1 ? "" : "s"}
            </span>
            <span>Documents remain off-chain · SHA-256 anchored only</span>
          </div>
        )}
      </section>

      <QrModal
        proof={qrModalState.proof}
        openSession={qrModalState.session}
        onClose={handleCloseQr}
      />
    </div>
  );
}
