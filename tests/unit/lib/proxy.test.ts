import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { config, proxy } from "@/proxy";

const NONCE_SOURCE = /script-src 'self' 'nonce-([A-Za-z0-9+/=]+)'/;

function nonceOf(policy: string | null): string | undefined {
  return policy?.match(NONCE_SOURCE)?.[1];
}

function forwardedRequestHeader(
  response: Response,
  name: string,
): string | null {
  return response.headers.get(`x-middleware-request-${name}`);
}

describe("AC9 proxy sets a per-request nonce CSP", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("ac9_response_carries_the_csp_with_a_nonce", () => {
    const response = proxy(new NextRequest("https://localhost:3000/"));
    const policy = response.headers.get("content-security-policy");
    expect(policy).toMatch(/^default-src 'self'; script-src 'self' 'nonce-/);
    expect(nonceOf(policy)).toBeDefined();
  });

  it("ac9_nonce_differs_between_requests", () => {
    const first = proxy(new NextRequest("https://localhost:3000/"));
    const second = proxy(new NextRequest("https://localhost:3000/"));
    expect(nonceOf(first.headers.get("content-security-policy"))).not.toBe(
      nonceOf(second.headers.get("content-security-policy")),
    );
  });

  it("ac9_request_forwards_the_same_nonce_and_policy_to_next", () => {
    const response = proxy(new NextRequest("https://localhost:3000/"));
    const policy = response.headers.get("content-security-policy");
    expect(forwardedRequestHeader(response, "content-security-policy")).toBe(
      policy,
    );
    expect(forwardedRequestHeader(response, "x-nonce")).toBe(nonceOf(policy));
  });

  it("ac9_client_supplied_nonce_is_overwritten", () => {
    const request = new NextRequest("https://localhost:3000/", {
      headers: {
        "x-nonce": "attacker",
        "content-security-policy": "default-src *",
      },
    });
    const response = proxy(request);
    expect(forwardedRequestHeader(response, "x-nonce")).not.toBe("attacker");
    expect(
      forwardedRequestHeader(response, "content-security-policy"),
    ).not.toBe("default-src *");
  });

  it("ac9_production_response_has_no_unsafe_source", () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = proxy(new NextRequest("https://localhost:3000/"));
    expect(response.headers.get("content-security-policy")).not.toMatch(
      /unsafe/,
    );
  });

  it("ac9_proxy_sets_no_static_headers_left_to_caddy", () => {
    const response = proxy(new NextRequest("https://localhost:3000/"));
    for (const header of [
      "strict-transport-security",
      "referrer-policy",
      "permissions-policy",
      "cross-origin-opener-policy",
      "x-content-type-options",
    ]) {
      expect(response.headers.has(header)).toBe(false);
    }
  });

  it.each([
    "/",
    "/decks",
    "/study/0193",
    "/favicon.ico",
    "/api",
    "/api/v1/decks",
    "/_next/image",
    "/apiary",
  ])("ac9_proxy_runs_on %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
  });

  it.each(["/_next/image", "/_next/image/"])(
    "ac9_image_optimizer_route_is_refused_with_csp %s",
    (pathname) => {
      const response = proxy(
        new NextRequest(
          `https://localhost:3000${pathname}?url=%2Frobots.txt&w=64&q=75`,
        ),
      );
      expect(response.status).toBe(404);
      expect(
        nonceOf(response.headers.get("content-security-policy")),
      ).toBeDefined();
      expect(response.headers.get("x-middleware-next")).toBeNull();
    },
  );

  it("ac9_pages_continue_to_next", () => {
    const response = proxy(new NextRequest("https://localhost:3000/decks"));
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it.each(["/_next/static/chunk.js", "/robots.txt"])(
    "ac9_proxy_skips_static_file %s",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
    },
  );

  it.each([
    { "next-router-prefetch": "1" },
    { purpose: "prefetch" },
    { "sec-purpose": "prefetch" },
  ])("ac9_proxy_runs_on_prefetch_requests %o", (headers) => {
    expect(
      unstable_doesMiddlewareMatch({ config, url: "/decks", headers }),
    ).toBe(true);
  });

  it.each<Record<string, string>>([
    { "next-router-prefetch": "1" },
    { purpose: "prefetch" },
  ])("ac9_prefetch_response_gets_the_csp_and_a_server_nonce %o", (headers) => {
    const response = proxy(
      new NextRequest("https://localhost:3000/decks", { headers }),
    );
    const policy = response.headers.get("content-security-policy");
    expect(nonceOf(policy)).toBeDefined();
    expect(forwardedRequestHeader(response, "content-security-policy")).toBe(
      policy,
    );
  });

  it("ac9_client_csp_request_header_never_yields_its_nonce", () => {
    const request = new NextRequest("https://localhost:3000/decks", {
      headers: {
        purpose: "prefetch",
        "next-router-prefetch": "1",
        "content-security-policy": "script-src 'nonce-attacker'",
        "x-nonce": "attacker",
      },
    });
    const response = proxy(request);
    const forwarded = forwardedRequestHeader(
      response,
      "content-security-policy",
    );
    expect(forwarded).not.toContain("attacker");
    expect(response.headers.get("content-security-policy")).not.toContain(
      "attacker",
    );
    expect(forwardedRequestHeader(response, "x-nonce")).toBe(
      nonceOf(forwarded),
    );
  });
});
