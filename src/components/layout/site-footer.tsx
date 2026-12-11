import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { MAIN_NAV_LINKS } from "@/components/layout/nav-utils";
import { EXPORTPROOF_METADATA_LABEL } from "@/types/cardano";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold tracking-tight text-foreground">
              <span className="flex size-6 items-center justify-center rounded bg-foreground text-background">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
              </span>
              ExportProof
            </div>
            <p className="max-w-lg text-xs leading-relaxed text-muted-foreground">
              Confidential export documents stay strictly off-chain. Only
              64-character SHA-256 fingerprints and non-sensitive proof metadata
              (label{" "}
              <code className="font-mono text-foreground">
                {EXPORTPROOF_METADATA_LABEL}
              </code>
              ) are anchored on the Cardano Preprod testnet.
            </p>
          </div>

          <div className="flex flex-col gap-3 md:items-end md:justify-between">
            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-foreground"
            >
              {MAIN_NAV_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <p className="font-mono text-[11px] text-muted-foreground">
              UniHack 2026 · Cardano Preprod · Apache 2.0
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
