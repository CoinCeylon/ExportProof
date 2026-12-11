import type { Metadata } from "next";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: "ExportProof — Verifiable Exports. Trusted Trade.",
  description:
    "Blockchain-powered export document integrity verification for Sri Lankan SME exporters and international buyers on Cardano Preprod.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-background font-sans text-foreground">
        <SiteHeader />
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 scroll-mt-16 focus:outline-none"
        >
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
