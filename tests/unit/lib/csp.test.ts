import { describe, expect, it } from "vitest";

import { contentSecurityPolicy, createNonce } from "@/lib/csp";

const PRODUCTION_POLICY =
  "default-src 'self'; script-src 'self' 'nonce-abc123'; img-src 'self' blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";

describe("AC9 nonce CSP", () => {
  it("ac9_production_policy_matches_spec_exactly", () => {
    expect(contentSecurityPolicy("abc123", "production")).toBe(
      PRODUCTION_POLICY,
    );
  });

  it("ac9_test_environment_has_no_relaxation", () => {
    expect(contentSecurityPolicy("abc123", "test")).toBe(PRODUCTION_POLICY);
  });

  it("ac9_unknown_environment_has_no_relaxation", () => {
    expect(contentSecurityPolicy("abc123", undefined)).toBe(PRODUCTION_POLICY);
  });

  it("ac9_production_policy_never_contains_unsafe_sources", () => {
    expect(contentSecurityPolicy("abc123", "production")).not.toMatch(/unsafe/);
  });

  it("ac9_development_relaxes_only_what_next_dev_needs", () => {
    const policy = contentSecurityPolicy("abc123", "development");
    expect(policy).toContain("script-src 'self' 'nonce-abc123' 'unsafe-eval'");
    expect(policy).not.toContain("'unsafe-inline'");
  });

  it("ac9_nonce_is_base64_of_128_random_bits", () => {
    const nonce = createNonce();
    expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(Buffer.from(nonce, "base64")).toHaveLength(16);
  });

  it("ac9_nonce_is_fresh_on_every_call", () => {
    const nonces = new Set(Array.from({ length: 64 }, () => createNonce()));
    expect(nonces.size).toBe(64);
  });
});
