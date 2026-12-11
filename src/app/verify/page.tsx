import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function VerifyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Verify Export Document
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Independently check whether an export document matches its
            Cardano-anchored cryptographic fingerprint. No wallet required.
          </p>
        </div>
        <Badge variant="outline">Public Buyer Portal</Badge>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Buyer Verification Portal</CardTitle>
          <CardDescription>
            Foundation shell ready for Member 4 (Public Verification &amp;
            Tamper Detection).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            Implement lookup by Proof Code, SHA-256 hash, or Cardano Tx Hash,
            plus drag-and-drop PDF hash verification via{" "}
            <code>POST /api/verify</code>.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
