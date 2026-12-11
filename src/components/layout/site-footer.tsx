import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-muted/30">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          ExportProof · Built for UniHack 2026 · Cardano Preprod Testnet ·
          Apache 2.0
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <span>
            Confidential documents remain off-chain; only SHA-256 fingerprints
            are anchored.
          </span>
          <Link href="/verify" className="font-medium text-foreground hover:underline">
            Verify a Document
          </Link>
        </div>
      </div>
    </footer>
  );
}
