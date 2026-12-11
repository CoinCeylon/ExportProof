"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  formatHealthSummary,
  type HealthSnapshot,
} from "@/components/layout/nav-utils";

interface NetworkStatusPillProps {
  health: HealthSnapshot | null;
  isOffline: boolean;
  compact?: boolean;
  align?: "left" | "right";
}

export function NetworkStatusPill({
  health,
  isOffline,
  compact = false,
  align = "right",
}: NetworkStatusPillProps) {
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  const summary = formatHealthSummary(health, isOffline);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isOpen]);

  const dotClass =
    summary.state === "online"
      ? "bg-brand-accent ring-1 ring-foreground"
      : summary.state === "offline" || summary.state === "degraded"
        ? "bg-amber-600 ring-1 ring-amber-900/40"
        : "bg-muted-foreground";

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={`${summary.headline}. Press to inspect network and integration status.`}
        onClick={() => setIsOpen((prev) => !prev)}
        className={[
          "swiss-interactive inline-flex items-center gap-2 rounded-md border border-border bg-card font-mono text-[11px] font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          compact ? "h-8 px-2.5" : "h-8 px-2.5",
        ].join(" ")}
      >
        <span
          className={`size-2 shrink-0 rounded-full ${dotClass}`}
          aria-hidden="true"
        />
        <span className="whitespace-nowrap">
          {compact ? summary.networkLabel : `CARDANO ${summary.networkLabel}`}
        </span>
        {summary.state !== "online" && (
          <span className="rounded bg-secondary px-1 py-0.5 text-[10px] font-semibold text-foreground uppercase">
            {summary.badgeStateLabel}
          </span>
        )}
        {!compact && summary.state === "online" && (
          <span className="hidden text-muted-foreground lg:inline">
            · #{summary.metadataLabel}
          </span>
        )}
        <ChevronDown
          className={`size-3 text-muted-foreground transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id={panelId}
          role="region"
          aria-label="Cardano Preprod network and service status"
          className={[
            "absolute top-full z-50 mt-2 w-64 rounded-lg border border-border bg-card p-3.5 text-xs text-foreground shadow-sm",
            align === "right" ? "right-0" : "left-0",
          ].join(" ")}
        >
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
              Network Status
            </span>
            <span
              className={[
                "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase",
                summary.state === "online"
                  ? "bg-brand-accent text-brand-accent-foreground"
                  : "bg-secondary text-foreground",
              ].join(" ")}
            >
              {summary.badgeStateLabel}
            </span>
          </div>

          <p className="mt-2 font-medium text-foreground">{summary.headline}</p>

          <dl className="mt-3 space-y-1.5 font-mono text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Target Chain</dt>
              <dd className="font-semibold text-foreground">
                Cardano {summary.networkLabel}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Metadata Label</dt>
              <dd className="font-semibold text-foreground">
                #{summary.metadataLabel}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Proof Registry</dt>
              <dd className="text-foreground">
                {health
                  ? health.supabaseConfigured
                    ? "Connected"
                    : "Pending setup"
                  : isOffline
                    ? "Unavailable"
                    : "Checking..."}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">On-Chain Lookup</dt>
              <dd className="text-foreground">
                {health
                  ? health.blockfrostConfigured
                    ? "Connected"
                    : "Pending setup"
                  : isOffline
                    ? "Unavailable"
                    : "Checking..."}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
