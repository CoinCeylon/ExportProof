"use client";

import { FileCheck2, FileClock, Layers, ShieldOff } from "lucide-react";
import type { ListProofsResponse } from "@/types/api";

interface ProofStatsCardsProps {
  stats: ListProofsResponse["stats"] | null;
  isLoading: boolean;
}

interface StatTile {
  key: keyof ListProofsResponse["stats"];
  label: string;
  caption: string;
  icon: typeof Layers;
  accent?: boolean;
}

const STAT_TILES: readonly StatTile[] = [
  {
    key: "total",
    label: "Total Proofs",
    caption: "All registered export records",
    icon: Layers,
  },
  {
    key: "anchored",
    label: "Anchored on Cardano",
    caption: "Preprod label 84720 verified",
    icon: FileCheck2,
    accent: true,
  },
  {
    key: "draft",
    label: "Draft Proofs",
    caption: "Awaiting Cardano wallet anchor",
    icon: FileClock,
  },
  {
    key: "revoked",
    label: "Revoked",
    caption: "Superseded or invalidated",
    icon: ShieldOff,
  },
] as const;

export function ProofStatsCards({ stats, isLoading }: ProofStatsCardsProps) {
  return (
    <section
      aria-label="Export proof summary metrics"
      className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-4"
    >
      {STAT_TILES.map((tile) => {
        const Icon = tile.icon;
        const value = stats ? stats[tile.key] : null;

        return (
          <div
            key={tile.key}
            className="flex flex-col justify-between bg-card p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {tile.label}
              </span>
              <span
                className={[
                  "flex size-7 items-center justify-center rounded-md border",
                  tile.accent
                    ? "border-brand-accent-foreground/20 bg-brand-accent text-brand-accent-foreground"
                    : "border-border bg-secondary text-foreground",
                ].join(" ")}
              >
                <Icon className="size-3.5" aria-hidden="true" />
              </span>
            </div>

            <div className="mt-4">
              {isLoading ? (
                <div
                  aria-hidden="true"
                  className="h-9 w-20 animate-pulse rounded bg-muted"
                />
              ) : (
                <p className="font-mono text-3xl font-bold tracking-tight text-foreground tabular-nums">
                  {value !== null ? value.toLocaleString("en-US") : "—"}
                </p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                {tile.caption}
              </p>
            </div>
          </div>
        );
      })}
    </section>
  );
}
