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

  it.each(["/", "/decks", "/study/0193"])(
    "ac9_proxy_runs_on_page %s",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
    },
  );

  it.each([
    "/api/v1/healthz",
    "/api",
    "/_next/static/chunk.js",
    "/_next/image",
    "/favicon.ico",
    "/robots.txt",
  ])("ac9_proxy_skips %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  });

  it("ac9_proxy_skips_router_prefetches", () => {
    expect(
      unstable_doesMiddlewareMatch({
        config,
        url: "/decks",
        headers: { "next-router-prefetch": "1" },
      }),
    ).toBe(false);
  });
});
