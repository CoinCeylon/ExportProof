import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function IssueProofPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Issue Export Proof
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Hash your export document locally and anchor its SHA-256 fingerprint
            on the Cardano Preprod testnet.
          </p>
        </div>
        <Badge variant="outline">Cardano Preprod · Label 84720</Badge>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Document Registration &amp; Anchoring Flow</CardTitle>
          <CardDescription>
            Foundation shell ready for Member 1 (Issue Form &amp; QR UI) and
            Member 2 (Mesh SDK + Eternl Preprod Anchoring).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            1. Drop export PDF → compute SHA-256 locally via{" "}
            <code>sha256HexFromFile</code>.
          </p>
          <p>
            2. Validate metadata with <code>createProofSchema</code> and persist
            draft via <code>POST /api/proofs</code>.
          </p>
          <p>
            3. Connect Eternl (Preprod), anchor metadata via Mesh SDK, update
            record with <code>PATCH /api/proofs/[id]</code>, and display the
            shareable verification QR code.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
