import { CARDANO_NETWORK, EXPORTPROOF_METADATA_LABEL } from "@/types/cardano";

export interface NavItem {
  href: string;
  label: string;
}

export const MAIN_NAV_LINKS: readonly NavItem[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/issue", label: "Issue Proof" },
  { href: "/verify", label: "Verify Document" },
] as const;

function normalizeRoutePath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed) return "";
  return trimmed.replace(/\/+$/, "") || "/";
}

/**
 * Determines whether a navigation route is active for a given pathname.
 * Matches exact routes and nested subroutes (e.g. `/verify/EP-2026-0001` activates `/verify`),
 * while avoiding false prefix matches (e.g. `/dashboard-extra` does not match `/dashboard`).
 */
export function isNavRouteActive(
  pathname: string | null | undefined,
  href: string
): boolean {
  if (!pathname || !href) return false;
  const cleanPath = normalizeRoutePath(pathname);
  const cleanHref = normalizeRoutePath(href);
  if (!cleanPath || !cleanHref) return false;

  if (cleanHref === "/") {
    return cleanPath === "/";
  }
  return cleanPath === cleanHref || cleanPath.startsWith(`${cleanHref}/`);
}

export interface HealthSnapshot {
  status: "ok" | "degraded";
  cardanoNetwork: string;
  metadataLabel: number;
  supabaseConfigured: boolean;
  blockfrostConfigured: boolean;
  isPreprod: boolean;
}

/**
 * Defensively parses the response payload from `GET /api/health`.
 * Rejects non-integer/invalid metadata labels or empty networks, and marks non-Preprod networks as degraded.
 */
export function parseHealthResponse(json: unknown): HealthSnapshot | null {
  if (!json || typeof json !== "object") return null;
  const envelope = json as { ok?: unknown; data?: unknown };
  if (
    envelope.ok !== true ||
    !envelope.data ||
    typeof envelope.data !== "object"
  ) {
    return null;
  }

  const data = envelope.data as {
    status?: unknown;
    cardanoNetwork?: unknown;
    metadataLabel?: unknown;
    integrations?: {
      supabaseConfigured?: unknown;
      blockfrostConfigured?: unknown;
    };
  };

  if (
    typeof data.cardanoNetwork !== "string" ||
    data.cardanoNetwork.trim().length === 0 ||
    typeof data.metadataLabel !== "number" ||
    !Number.isSafeInteger(data.metadataLabel) ||
    data.metadataLabel <= 0
  ) {
    return null;
  }

  const normalizedNetwork = data.cardanoNetwork.trim().toLowerCase();
  const isPreprod = normalizedNetwork === CARDANO_NETWORK;
  const status: "ok" | "degraded" =
    data.status === "ok" && isPreprod ? "ok" : "degraded";

  return {
    status,
    cardanoNetwork: normalizedNetwork,
    metadataLabel: data.metadataLabel,
    supabaseConfigured: Boolean(data.integrations?.supabaseConfigured),
    blockfrostConfigured: Boolean(data.integrations?.blockfrostConfigured),
    isPreprod,
  };
}

export interface HealthDisplaySummary {
  state: "checking" | "online" | "degraded" | "offline";
  badgeStateLabel: string;
  networkLabel: string;
  metadataLabel: number;
  headline: string;
}

export function formatHealthSummary(
  health: HealthSnapshot | null,
  isOffline: boolean
): HealthDisplaySummary {
  const networkLabel = (
    health?.cardanoNetwork ?? CARDANO_NETWORK
  ).toUpperCase();
  const metadataLabel = health?.metadataLabel ?? EXPORTPROOF_METADATA_LABEL;

  if (isOffline) {
    return {
      state: "offline",
      badgeStateLabel: "Offline",
      networkLabel,
      metadataLabel,
      headline: "API health endpoint unreachable",
    };
  }

  if (!health) {
    return {
      state: "checking",
      badgeStateLabel: "Checking",
      networkLabel,
      metadataLabel,
      headline: "Checking Cardano Preprod API status",
    };
  }

  if (health.status === "degraded") {
    return {
      state: "degraded",
      badgeStateLabel: "Degraded",
      networkLabel,
      metadataLabel,
      headline: health.isPreprod
        ? "API degraded on Cardano Preprod"
        : `Unexpected network (${networkLabel}) — Preprod required`,
    };
  }

  return {
    state: "online",
    badgeStateLabel: "Live",
    networkLabel,
    metadataLabel,
    headline: `API online · Cardano ${networkLabel}`,
  };
}
