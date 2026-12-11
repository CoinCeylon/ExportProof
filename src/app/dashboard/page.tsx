import type { Metadata } from "next";
import { ExporterDashboardClient } from "@/components/dashboard/exporter-dashboard-client";

export const metadata: Metadata = {
  title: "Exporter Dashboard — ExportProof",
  description:
    "Manage issued export proofs, track Cardano Preprod blockchain anchors, and share buyer verification QR codes.",
};

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <ExporterDashboardClient />
    </div>
  );
}
