import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatHealthSummary,
  isNavRouteActive,
  MAIN_NAV_LINKS,
  parseHealthResponse,
} from "@/components/layout/nav-utils";

describe("Issue #3 navigation and health helpers", () => {
  it("matches exact routes and nested subroutes while guarding edge-case paths", () => {
    assert.equal(isNavRouteActive("/dashboard", "/dashboard"), true);
    assert.equal(isNavRouteActive("/dashboard/", "/dashboard"), true);
    assert.equal(isNavRouteActive("/dashboard/settings", "/dashboard"), true);
    assert.equal(isNavRouteActive("/dashboard-extra", "/dashboard"), false);

    assert.equal(isNavRouteActive("/verify", "/verify/"), true);
    assert.equal(isNavRouteActive("/verify/EP-2026-0001", "/verify"), true);
    assert.equal(isNavRouteActive("/issue", "/verify"), false);

    assert.equal(isNavRouteActive("/", "/"), true);
    assert.equal(isNavRouteActive("///", "/"), true);
    assert.equal(isNavRouteActive("/dashboard", "/"), false);
    assert.equal(isNavRouteActive(null, "/dashboard"), false);
    assert.equal(isNavRouteActive(undefined, "/dashboard"), false);
    assert.equal(isNavRouteActive("", "/dashboard"), false);
    assert.equal(isNavRouteActive("/dashboard", ""), false);
  });

  it("exposes all 3 core application navigation links", () => {
    const hrefs = MAIN_NAV_LINKS.map((link) => link.href);
    assert.deepEqual(hrefs, ["/dashboard", "/issue", "/verify"]);
  });

  it("defensively parses GET /api/health envelopes and enforces Preprod + integer label", () => {
    const parsed = parseHealthResponse({
      ok: true,
      data: {
        status: "ok",
        service: "exportproof",
        cardanoNetwork: "preprod",
        metadataLabel: 84720,
        integrations: {
          supabaseConfigured: true,
          blockfrostConfigured: false,
        },
      },
    });

    assert.deepEqual(parsed, {
      status: "ok",
      cardanoNetwork: "preprod",
      metadataLabel: 84720,
      supabaseConfigured: true,
      blockfrostConfigured: false,
      isPreprod: true,
    });

    // Non-Preprod network is flagged degraded
    const mainnetHealth = parseHealthResponse({
      ok: true,
      data: {
        status: "ok",
        cardanoNetwork: "mainnet",
        metadataLabel: 84720,
      },
    });
    assert.equal(mainnetHealth?.status, "degraded");
    assert.equal(mainnetHealth?.isPreprod, false);

    // Invalid payloads rejected
    assert.equal(parseHealthResponse(null), null);
    assert.equal(parseHealthResponse("ok"), null);
    assert.equal(parseHealthResponse({ ok: false }), null);
    assert.equal(parseHealthResponse({ ok: true, data: {} }), null);
    assert.equal(
      parseHealthResponse({
        ok: true,
        data: { status: "ok", cardanoNetwork: "  ", metadataLabel: 84720 },
      }),
      null
    );
    assert.equal(
      parseHealthResponse({
        ok: true,
        data: { status: "ok", cardanoNetwork: "preprod", metadataLabel: NaN },
      }),
      null
    );
    assert.equal(
      parseHealthResponse({
        ok: true,
        data: { status: "ok", cardanoNetwork: "preprod", metadataLabel: -1 },
      }),
      null
    );
  });

  it("formats health summaries accurately across checking, online, degraded, and offline states", () => {
    const checking = formatHealthSummary(null, false);
    assert.equal(checking.state, "checking");
    assert.equal(checking.badgeStateLabel, "Checking");

    const offline = formatHealthSummary(null, true);
    assert.equal(offline.state, "offline");
    assert.equal(offline.badgeStateLabel, "Offline");

    const online = formatHealthSummary(
      {
        status: "ok",
        cardanoNetwork: "preprod",
        metadataLabel: 84720,
        supabaseConfigured: true,
        blockfrostConfigured: true,
        isPreprod: true,
      },
      false
    );
    assert.equal(online.state, "online");
    assert.equal(online.badgeStateLabel, "Live");

    const degraded = formatHealthSummary(
      {
        status: "degraded",
        cardanoNetwork: "preprod",
        metadataLabel: 84720,
        supabaseConfigured: false,
        blockfrostConfigured: false,
        isPreprod: true,
      },
      false
    );
    assert.equal(degraded.state, "degraded");
    assert.equal(degraded.badgeStateLabel, "Degraded");
    assert.ok(!degraded.headline.toLowerCase().includes("online"));
  });
});
