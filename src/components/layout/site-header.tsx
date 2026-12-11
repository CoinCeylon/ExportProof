"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Menu, Plus, ShieldCheck, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  isNavRouteActive,
  MAIN_NAV_LINKS,
  parseHealthResponse,
  type HealthSnapshot,
} from "@/components/layout/nav-utils";
import { NetworkStatusPill } from "@/components/layout/network-status-pill";

export function SiteHeader() {
  const pathname = usePathname();
  const mobileNavId = useId();
  const headerRef = useRef<HTMLElement>(null);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [health, setHealth] = useState<HealthSnapshot | null>(null);
  const [isHealthOffline, setIsHealthOffline] = useState(false);

  // Single shared `/api/health` check for both desktop and mobile status pills
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    fetch("/api/health", {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          if (!cancelled) setIsHealthOffline(true);
          return;
        }
        let json: unknown = null;
        try {
          json = await res.json();
        } catch {
          json = null;
        }
        if (cancelled) return;
        const parsed = parseHealthResponse(json);
        if (parsed) {
          setHealth(parsed);
          setIsHealthOffline(false);
        } else {
          setIsHealthOffline(true);
        }
      })
      .catch((err) => {
        if (
          cancelled ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        setIsHealthOffline(true);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  // Dismiss mobile menu on Escape (restoring focus), outside pointerdown, or browser back/forward
  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMobileMenuOpen(false);
        mobileToggleRef.current?.focus();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (
        headerRef.current &&
        !headerRef.current.contains(event.target as Node)
      ) {
        setIsMobileMenuOpen(false);
      }
    };

    const handlePopState = () => {
      setIsMobileMenuOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [isMobileMenuOpen]);

  const closeMobileMenu = () => {
    setIsMobileMenuOpen(false);
  };

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-xs"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:border focus:border-foreground focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-foreground focus:ring-2 focus:ring-ring focus:outline-none"
      >
        Skip to main content
      </a>

      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex h-full min-w-0 items-center gap-6">
          <Link
            href="/"
            onClick={closeMobileMenu}
            className="flex shrink-0 items-center gap-2.5 rounded-md font-semibold tracking-tight text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <span className="flex size-8 items-center justify-center rounded-md border border-foreground bg-foreground text-background">
              <ShieldCheck className="size-4" aria-hidden="true" />
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-sm font-bold tracking-tight">
                ExportProof
              </span>
              <span className="font-mono text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
                Trade Integrity
              </span>
            </span>
          </Link>

          <nav
            aria-label="Main navigation"
            className="hidden h-full items-center gap-1 md:flex"
          >
            {MAIN_NAV_LINKS.map((item) => {
              const active = isNavRouteActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={[
                    "relative flex h-full items-center px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                    active
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "rounded-md px-2 py-1",
                      active ? "bg-card ring-1 ring-border" : "",
                    ].join(" ")}
                  >
                    {item.label}
                  </span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 bottom-0 h-0.5 bg-foreground"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block">
            <NetworkStatusPill
              health={health}
              isOffline={isHealthOffline}
              align="right"
            />
          </div>

          <Link
            href="/issue"
            onClick={closeMobileMenu}
            className={buttonVariants({
              variant: "default",
              size: "default",
              className: "swiss-interactive hidden sm:inline-flex",
            })}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            New Proof
          </Link>

          <Button
            ref={mobileToggleRef}
            type="button"
            variant="outline"
            size="icon-lg"
            aria-expanded={isMobileMenuOpen}
            aria-controls={mobileNavId}
            aria-label={
              isMobileMenuOpen
                ? "Close navigation menu"
                : "Open navigation menu"
            }
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            className="md:hidden"
          >
            {isMobileMenuOpen ? (
              <X className="size-4" aria-hidden="true" />
            ) : (
              <Menu className="size-4" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      {isMobileMenuOpen && (
        <div
          id={mobileNavId}
          className="border-t border-border bg-card px-4 py-4 md:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {MAIN_NAV_LINKS.map((item) => {
              const active = isNavRouteActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={closeMobileMenu}
                  aria-current={active ? "page" : undefined}
                  className={[
                    "flex items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    active
                      ? "border border-border bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
                  ].join(" ")}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span className="rounded bg-brand-accent px-1.5 py-0.5 font-mono text-[10px] font-semibold text-brand-accent-foreground uppercase">
                      Active
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 sm:hidden">
            <NetworkStatusPill
              health={health}
              isOffline={isHealthOffline}
              compact
              align="left"
            />
            <Link
              href="/issue"
              onClick={closeMobileMenu}
              className={buttonVariants({
                variant: "default",
                size: "sm",
                className: "swiss-interactive",
              })}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Issue New Proof
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
