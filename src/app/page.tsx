import Link from "next/link";
import {
  ArrowRight,
  FileCheck2,
  Fingerprint,
  Globe,
  Lock,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const STEPS = [
  {
    icon: Fingerprint,
    step: "01",
    title: "Hash Locally Off-Chain",
    description:
      "Select your Commercial Invoice, Certificate of Origin, or Packing List. ExportProof computes a SHA-256 fingerprint right in your browser—the file never leaves your device.",
  },
  {
    icon: ShieldCheck,
    step: "02",
    title: "Anchor on Cardano Preprod",
    description:
      "Sign a lightweight Cardano Preprod transaction carrying only the document fingerprint and non-sensitive proof code under metadata label 84720.",
  },
  {
    icon: QrCode,
    step: "03",
    title: "Verify via QR or Link",
    description:
      "Share a verification link or QR code with your international buyer. They drop their received PDF and independently confirm integrity against Cardano—no wallet needed.",
  },
] as const;

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <section className="mx-auto max-w-3xl text-center">
        <Badge variant="secondary" className="mb-4">
          UniHack 2026 · Business &amp; Digital Services
        </Badge>
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
          Verifiable exports. Trusted trade.
        </h1>
        <p className="mt-4 text-base text-muted-foreground sm:text-lg">
          Help Sri Lankan SME exporters prove the integrity of commercial
          invoices, certificates of origin, and shipping documents to
          international buyers using Cardano—while keeping confidential trade
          documents strictly off-chain.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/issue"
            className={buttonVariants({ variant: "default", size: "lg" })}
          >
            Issue Export Proof
            <ArrowRight className="size-4" />
          </Link>
          <Link
            href="/verify"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            <FileCheck2 className="size-4" />
            Verify a Document
          </Link>
          <Link
            href="/dashboard"
            className={buttonVariants({ variant: "ghost", size: "lg" })}
          >
            Open Exporter Dashboard
          </Link>
        </div>
      </section>

      <section className="mt-16 grid gap-6 md:grid-cols-3">
        {STEPS.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.step}>
              <CardHeader>
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    STEP {item.step}
                  </span>
                </div>
                <CardTitle>{item.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-sm leading-relaxed">
                  {item.description}
                </CardDescription>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section className="mt-12 grid gap-4 rounded-xl border border-border bg-muted/30 p-6 md:grid-cols-2">
        <div className="flex items-start gap-3">
          <Lock className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Privacy-First by Design
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Pricing, buyer details, and PDFs stay off-chain. Only a 64-char
              SHA-256 hash and non-sensitive proof metadata are written to
              Cardano Preprod.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Globe className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Clear Trust Boundary
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              ExportProof cryptographically proves document integrity and
              timestamped issuance—confirming a buyer&apos;s copy matches what
              the exporter anchored.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
