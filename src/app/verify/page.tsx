import { Badge } from "@/components/ui/badge";
import { VerifyDocumentCard } from "@/components/verify/verify-document-card";

export default function VerifyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Verify Export Document
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Independently check whether an export document matches its
            Cardano-anchored cryptographic fingerprint. No wallet required.
          </p>
        </div>
        <Badge variant="outline" className="font-mono text-xs">
          Public Buyer Portal
        </Badge>
      </div>

      <div className="mt-6">
        <VerifyDocumentCard />
      </div>
    </div>
  );
}
