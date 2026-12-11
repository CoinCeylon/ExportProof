import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function VerifyProofDetailPage({
  params,
}: {
  params: Promise<{ proofId: string }>;
}) {
  const { proofId } = await params;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Verify Proof: <span className="font-mono">{proofId}</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Drop the PDF you received from the exporter to verify its integrity
            against the anchored Cardano Preprod transaction.
          </p>
        </div>
        <Badge variant="outline">Preprod Verification</Badge>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Proof Verification Shell</CardTitle>
          <CardDescription>
            Ready for Member 4 to load proof details and run live Blockfrost
            on-chain verification.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Verification target code: <code>{proofId}</code>
          </p>
          <Link
            href="/verify"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Back to Verification Lookup
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
