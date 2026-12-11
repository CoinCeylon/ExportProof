import { Badge } from "@/components/ui/badge";
import { IssueProofFlow } from "@/components/issue/issue-proof-flow";
import { EXPORTPROOF_METADATA_LABEL } from "@/types/cardano";

export default function IssueProofPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Issue Export Proof
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Hash your export document locally and anchor its SHA-256 fingerprint
            on the Cardano Preprod testnet.
          </p>
        </div>
        <Badge variant="outline">
          Cardano Preprod · Label {EXPORTPROOF_METADATA_LABEL}
        </Badge>
      </div>

      <IssueProofFlow />
    </div>
  );
}
