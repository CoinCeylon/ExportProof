import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { VerifyDocumentCard } from "@/components/verify/verify-document-card";

export default async function VerifyProofDetailPage({
  params,
}: {
  params: Promise<{ proofId: string }>;
}) {
  const { proofId } = await params;
  const decodedProofId = decodeURIComponent(proofId);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-4">
        <Link
          href="/verify"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          Back to Verification Lookup
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Verify Proof:{" "}
            <span className="font-mono">{decodedProofId}</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Drop the PDF you received from the exporter to verify its integrity
            against the anchored Cardano Preprod transaction.
          </p>
        </div>
        <Badge variant="outline" className="font-mono text-xs">
          Cardano Preprod
        </Badge>
      </div>

      <div className="mt-6">
        <VerifyDocumentCard proofId={decodedProofId} />
      </div>
    </div>
  );
}
