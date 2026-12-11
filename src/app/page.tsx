import Link from "next/link";
import {
  ArrowRight,
  Award,
  FileCheck2,
  FileSpreadsheet,
  Fingerprint,
  Globe,
  Lock,
  PackageCheck,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Ship,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EXPORTPROOF_METADATA_LABEL } from "@/types/cardano";
import { DOCUMENT_TYPE_LABELS } from "@/types/export-proof";

const WORKFLOW_STEPS = [
  {
    icon: Fingerprint,
    step: "01",
    tag: "OFF-CHAIN",
    title: "Hash Locally in Your Browser",
    description:
      "Drop your Commercial Invoice, Certificate of Origin, or Packing List. ExportProof computes a deterministic SHA-256 fingerprint locally—zero bytes of your PDF are uploaded to Cardano.",
  },
  {
    icon: ShieldCheck,
    step: "02",
    tag: `LABEL ${EXPORTPROOF_METADATA_LABEL}`,
    title: "Anchor on Cardano Preprod",
    description:
      "Sign a lightweight Cardano Preprod transaction with Eternl carrying only the 64-character hash, proof code, document reference, and issuance timestamp.",
  },
  {
    icon: QrCode,
    step: "03",
    tag: "ZERO WALLET",
    title: "Buyer Verifies via QR or Link",
    description:
      "Send the QR code or verification URL alongside your trade email. Your overseas buyer drops their received PDF and confirms byte-for-byte integrity directly against Cardano.",
  },
] as const;

const APPAREL_DOCUMENTS = [
  {
    type: "commercial_invoice" as const,
    icon: ReceiptText,
    buyerCheck:
      "Confirms unit counts, payment terms, and totals were not altered between exporter dispatch and buyer receipt.",
  },
  {
    type: "certificate_of_origin" as const,
    icon: Award,
    buyerCheck:
      "Verifies Sri Lankan origin declarations attached to EU/UK preferential tariff shipments remain untouched.",
  },
  {
    type: "packing_list" as const,
    icon: PackageCheck,
    buyerCheck:
      "Ensures carton weights, garment size ratios, and SKU breakdowns match the exporter's issued record.",
  },
  {
    type: "bill_of_lading" as const,
    icon: Ship,
    buyerCheck:
      "Protects consignment and container references against mid-transit tampering or email spoofing.",
  },
  {
    type: "quality_certificate" as const,
    icon: FileSpreadsheet,
    buyerCheck:
      "Proves textile compliance and inspection reports presented to international buyers match original issuance.",
  },
] as const;

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Asymmetric Swiss Brutalist Hero */}
      <section className="grid gap-8 border-b border-border pb-12 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
        <div>
          <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-brand-accent-foreground/20 bg-brand-accent px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wider text-brand-accent-foreground uppercase">
            <span>UniHack 2026</span>
            <span aria-hidden="true">·</span>
            <span>Business &amp; Digital Services</span>
          </div>

          <h1 className="mt-5 text-4xl font-bold tracking-tight text-foreground sm:text-5xl lg:text-6xl lg:leading-[1.05]">
            Verifiable exports.
            <br />
            Trusted trade.
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Built for Sri Lankan SME apparel exporters and their international
            buyers. Anchor cryptographic SHA-256 fingerprints of trade documents
            on Cardano Preprod while keeping confidential commercial PDFs
            strictly off-chain.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/issue"
              className={buttonVariants({
                variant: "default",
                size: "lg",
                className: "swiss-interactive",
              })}
            >
              Issue Export Proof
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/verify"
              className={buttonVariants({
                variant: "outline",
                size: "lg",
                className: "swiss-interactive bg-card",
              })}
            >
              <FileCheck2 className="size-4" aria-hidden="true" />
              Verify a Document
            </Link>
            <Link
              href="/dashboard"
              className={buttonVariants({ variant: "ghost", size: "lg" })}
            >
              Exporter Dashboard
            </Link>
          </div>
        </div>

        {/* Architectural Specification Specimen Card */}
        <aside
          aria-label="ExportProof cryptographic specification overview"
          className="overflow-hidden rounded-lg border border-border bg-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/60 px-4 py-2.5">
            <span className="font-mono text-[11px] font-semibold tracking-wider text-foreground uppercase">
              Integrity Protocol Spec
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
              PREPROD · #{EXPORTPROOF_METADATA_LABEL}
            </span>
          </div>

          <div className="divide-y divide-border">
            <div className="grid grid-cols-1 divide-y divide-border min-[360px]:grid-cols-3 min-[360px]:divide-x min-[360px]:divide-y-0">
              <div className="p-2.5 sm:p-3.5">
                <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                  PDF On-Chain
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-foreground tabular-nums sm:text-lg">
                  0 B
                </p>
              </div>
              <div className="p-2.5 sm:p-3.5">
                <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                  Fingerprint
                </p>
                <p className="mt-1 font-mono text-sm font-bold whitespace-nowrap text-foreground tabular-nums sm:text-lg">
                  SHA-256
                </p>
              </div>
              <div className="p-2.5 sm:p-3.5">
                <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                  Buyer Wallet
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-foreground tabular-nums sm:text-lg">
                  None
                </p>
              </div>
            </div>

            <div className="p-4">
              <p className="font-mono text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                Specimen Metadata Schema (Non-Sensitive Only)
              </p>
              <pre className="mt-2 overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-foreground">
{`{
  "${EXPORTPROOF_METADATA_LABEL}": {
    "app": "ExportProof",
    "ver": "1.0",
    "code": "EP-2026-XXXX",
    "hash": "<64-char sha256 digest>",
    "type": "commercial_invoice",
    "ref": "INV-2026-0842",
    "ts": "2026-12-11T08:00:00Z"
  }
}`}
              </pre>
            </div>
          </div>
        </aside>
      </section>

      {/* 3-Step Swiss Grid Workflow */}
      <section aria-labelledby="how-it-works-heading" className="py-12">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
              Three-Step Verification Loop
            </p>
            <h2
              id="how-it-works-heading"
              className="mt-1 text-2xl font-bold tracking-tight text-foreground"
            >
              From export PDF to verifiable proof in under 60 seconds
            </h2>
          </div>
          <Link
            href="/issue"
            className="w-fit rounded-sm font-mono text-xs font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            Start issuing &rarr;
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-3">
          {WORKFLOW_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="flex flex-col justify-between bg-card p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex size-9 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-brand-accent-foreground/20 bg-brand-accent px-1.5 py-0.5 font-mono text-[10px] font-semibold text-brand-accent-foreground">
                        {item.tag}
                      </span>
                      <span className="font-mono text-xs font-semibold text-muted-foreground">
                        /{item.step}
                      </span>
                    </div>
                  </div>
                  <h3 className="mt-5 text-base font-bold tracking-tight text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Sri Lankan Apparel SME Document Coverage */}
      <section
        aria-labelledby="apparel-docs-heading"
        className="border-t border-border py-12"
      >
        <div className="mb-6 max-w-2xl">
          <p className="font-mono text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
            Built for Sri Lankan SME Apparel Exporters
          </p>
          <h2
            id="apparel-docs-heading"
            className="mt-1 text-2xl font-bold tracking-tight text-foreground"
          >
            Every core export document protected against silent tampering
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Give EU, UK, and US buyers instant, zero-friction verification on
            the exact trade paperwork emailed across every shipment.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {APPAREL_DOCUMENTS.map((doc) => {
            const Icon = doc.icon;
            return (
              <div key={doc.type} className="bg-card p-5">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <h3 className="text-sm font-bold text-foreground">
                    {DOCUMENT_TYPE_LABELS[doc.type]}
                  </h3>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  {doc.buyerCheck}
                </p>
              </div>
            );
          })}

          {/* Fixed high-contrast Ink Black card surface safe in both light and dark modes */}
          <div className="flex flex-col justify-between bg-[#171717] p-5 text-[#F7F7F4]">
            <div>
              <p className="font-mono text-[10px] font-semibold tracking-widest text-[#B9F36A] uppercase">
                Tamper Detection Demo
              </p>
              <h3 className="mt-2 text-sm font-bold text-[#F7F7F4]">
                Even a 1-character PDF edit changes the SHA-256 fingerprint
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#F7F7F4]/80">
                Buyers see an immediate green On-Chain Match for authentic files
                or a red Hash Mismatch alert if anything was modified.
              </p>
            </div>
            <div className="mt-4">
              <Link
                href="/verify"
                className="swiss-interactive inline-flex items-center gap-1.5 rounded-md bg-[#B9F36A] px-3 py-1.5 text-xs font-semibold text-[#171717] focus-visible:ring-2 focus-visible:ring-[#B9F36A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#171717] focus-visible:outline-none"
              >
                Try Buyer Verification
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Privacy & Trust Boundary Band */}
      <section
        aria-label="Privacy and cryptographic trust boundary"
        className="grid gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-2"
      >
        <div className="flex items-start gap-3.5 bg-card p-6">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
            <Lock className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Privacy-First Off-Chain Storage
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              Pricing schedules, buyer agreements, and confidential PDFs never
              touch Cardano. Hashing runs inside the exporter&apos;s browser,
              and only the 64-character SHA-256 fingerprint is anchored.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3.5 bg-card p-6">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
            <Globe className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Explicit Cryptographic Trust Boundary
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              ExportProof cryptographically proves{" "}
              <strong className="font-semibold text-foreground">
                document integrity and timestamped issuance
              </strong>{" "}
              (that a buyer&apos;s file matches what the exporter anchored), not
              that underlying factual claims were audited by a third party.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
