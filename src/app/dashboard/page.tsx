import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Exporter Dashboard
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track issued export proofs, Cardano Preprod anchors, and shareable
            buyer QR codes.
          </p>
        </div>
        <Link
          href="/issue"
          className={buttonVariants({ variant: "default", size: "default" })}
        >
          <Plus className="size-4" />
          Issue New Proof
        </Link>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Proofs</CardDescription>
            <CardTitle className="text-2xl">—</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Anchored on Cardano</CardDescription>
            <CardTitle className="text-2xl">—</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pending / Draft</CardDescription>
            <CardTitle className="text-2xl">—</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Issued Export Proofs</CardTitle>
              <CardDescription>
                Foundation shell ready for Member 1 (Frontend) &amp; Member 3
                (Backend API).
              </CardDescription>
            </div>
            <Badge variant="outline">Scaffold Ready</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Connect this view to <code>GET /api/proofs</code> with search,
            status filters, Cardanoscan links, and QR share modal.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
