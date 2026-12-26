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

const SESSION = "__Host-session=abc";

function requestWithSession(
  path: string,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(`https://localhost:3000${path}`, {
    headers: { cookie: SESSION, ...headers },
  });
}

describe("AC9 proxy sets a per-request nonce CSP", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("ac9_response_carries_the_csp_with_a_nonce", () => {
    const response = proxy(requestWithSession("/"));
    const policy = response.headers.get("content-security-policy");
    expect(policy).toMatch(/^default-src 'self'; script-src 'self' 'nonce-/);
    expect(nonceOf(policy)).toBeDefined();
  });

  it("ac9_nonce_differs_between_requests", () => {
    const first = proxy(requestWithSession("/"));
    const second = proxy(requestWithSession("/"));
    expect(nonceOf(first.headers.get("content-security-policy"))).not.toBe(
      nonceOf(second.headers.get("content-security-policy")),
    );
  });

  it("ac9_request_forwards_the_same_nonce_and_policy_to_next", () => {
    const response = proxy(requestWithSession("/"));
    const policy = response.headers.get("content-security-policy");
    expect(forwardedRequestHeader(response, "content-security-policy")).toBe(
      policy,
    );
    expect(forwardedRequestHeader(response, "x-nonce")).toBe(nonceOf(policy));
  });

  it("ac9_client_supplied_nonce_is_overwritten", () => {
    const request = new NextRequest("https://localhost:3000/", {
      headers: {
        cookie: SESSION,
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
    const response = proxy(requestWithSession("/"));
    expect(response.headers.get("content-security-policy")).not.toMatch(
      /unsafe/,
    );
  });

  it("ac9_proxy_sets_no_static_headers_left_to_caddy", () => {
    const response = proxy(requestWithSession("/"));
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
    const response = proxy(requestWithSession("/decks"));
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
    const response = proxy(requestWithSession("/decks", headers));
    const policy = response.headers.get("content-security-policy");
    expect(nonceOf(policy)).toBeDefined();
    expect(forwardedRequestHeader(response, "content-security-policy")).toBe(
      policy,
    );
  });

  it("ac9_client_csp_request_header_never_yields_its_nonce", () => {
    const request = new NextRequest("https://localhost:3000/decks", {
      headers: {
        cookie: SESSION,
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

describe("WP-008 proxy sends a visitor without a session to the login", () => {
  function visit(
    path: string,
    init?: ConstructorParameters<typeof NextRequest>[1],
  ) {
    return proxy(new NextRequest(`https://localhost:3000${path}`, init));
  }

  it.each([
    "/",
    "/decks",
    "/decks/0193",
    "/missing",
    "/apiary",
    "/login/x",
    "/LOGIN",
  ])("wp008_a_page_without_the_cookie_redirects_to_login %s", (path) => {
    const response = visit(path);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "https://localhost:3000/login",
    );
    expect(
      nonceOf(response.headers.get("content-security-policy")),
    ).toBeDefined();
  });

  it("wp008_the_redirect_carries_no_return_address", () => {
    const response = visit("/decks?next=https://evil.example/&q=cat");
    expect(response.headers.get("location")).toBe(
      "https://localhost:3000/login",
    );
  });

  it("wp008_the_redirect_never_sends_a_body_again", () => {
    const response = visit("/decks", { method: "POST", body: "a=1" });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "https://localhost:3000/login",
    );
  });

  it("wp008_a_post_to_the_api_passes_in_development", () => {
    const response = visit("/api/v1/auth/login", {
      method: "POST",
      body: "{}",
    });
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it.each([
    ["no cookie", undefined],
    ["a session", SESSION],
    ["an expired session", "__Host-session=expired"],
  ])("wp008_nobody_is_taken_away_from_login with %s", (_name, cookie) => {
    for (const path of ["/login", "/login/", "/login?a=1"]) {
      const response = visit(path, {
        headers: cookie === undefined ? {} : { cookie },
      });
      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(response.headers.get("location")).toBeNull();
    }
  });

  it.each([undefined, SESSION])(
    "wp008_a_form_sent_before_react_loads_comes_back_as_a_page %j",
    (cookie) => {
      const response = visit("/login?password=a", {
        method: "POST",
        body: "username=ana&password=SECRET",
        headers: cookie === undefined ? {} : { cookie },
      });
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe(
        "https://localhost:3000/login?sent=early",
      );
    },
  );

  it.each(["/api", "/api/v1/auth/login", "/favicon.ico", "/_next/webpack-hmr"])(
    "wp008_what_is_not_a_page_is_not_redirected %s",
    (path) => {
      expect(visit(path).headers.get("x-middleware-next")).toBe("1");
    },
  );

  it.each([
    "theme=dark",
    "__Host-session=",
    "\u00a0__Host-session=forged",
    "__Host-session-old=abc",
    "__Host-session=one; __Host-session=two",
  ])(
    "wp008_a_cookie_that_the_api_would_not_read_is_no_session %j",
    (cookie) => {
      expect(visit("/", { headers: { cookie } }).status).toBe(303);
    },
  );

  it("wp008_a_session_reaches_the_page", () => {
    const response = visit("/", {
      headers: { cookie: `theme=dark; ${SESSION}` },
    });
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});

describe("WP-110 AC7 a path that cannot be decoded", () => {
  const ask = (path: string) =>
    proxy(
      new NextRequest(`https://localhost${path}`, {
        headers: { cookie: "__Host-session=x" },
      }),
    );

  it.each(["/decks/%ff", "/decks/%E0%A4%A", "/decks/%"])(
    "wp110_ac7_%s_is_not_found",
    (path) => {
      const response = ask(path);
      expect(response.status).toBe(404);
      expect(response.headers.get("content-security-policy")).not.toBeNull();
    },
  );

  it.each(["/decks/%25ff", "/decks/%C3%A1", "/decks/abc"])(
    "wp110_ac7_%s_goes_on",
    (path) => {
      expect(ask(path).headers.get("x-middleware-next")).toBe("1");
    },
  );
});
