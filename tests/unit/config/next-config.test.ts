import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import nextConfig from "../../../next.config";
import packageJson from "../../../package.json" with { type: "json" };

function installedNextMajor(): number {
  const installed = JSON.parse(
    readFileSync(
      new URL("../../../node_modules/next/package.json", import.meta.url),
      "utf8",
    ),
  ) as { version: string };
  return Number(installed.version.split(".")[0]);
}

async function rewrites() {
  const result = await nextConfig.rewrites?.();
  return Array.isArray(result) ? result : [];
}

describe("AC1 Next ≥ 16 App Router with standalone output", () => {
  it("ac1_next_dependency_is_at_least_16", () => {
    expect(
      Number(packageJson.dependencies.next.split(".")[0]),
    ).toBeGreaterThanOrEqual(16);
    expect(installedNextMajor()).toBeGreaterThanOrEqual(16);
  });

  it("ac1_output_is_standalone", () => {
    expect(nextConfig.output).toBe("standalone");
  });

  it("ac1_app_router_is_used_without_pages_router", () => {
    expect(() =>
      readFileSync(new URL("../../../src/app/layout.tsx", import.meta.url)),
    ).not.toThrow();
    expect(() =>
      readFileSync(new URL("../../../src/pages", import.meta.url)),
    ).toThrow();
  });

  it("ac1_next_dev_writes_no_agent_files_into_the_public_repo", () => {
    expect(nextConfig.agentRules).toBe(false);
    expect(nextConfig.experimental?.agentUpgrade).toBe(false);
  });

  it("ac1_powered_by_header_is_off", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});

describe("AC5 dev-only /api rewrite of §16.8", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("ac5_development_rewrites_api_to_the_internal_url", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("MYJCARD_API_INTERNAL_URL", "http://127.0.0.1:8000");
    expect(await rewrites()).toEqual([
      {
        source: "/api/:path*",
        destination: "http://127.0.0.1:8000/api/:path*",
      },
    ]);
  });

  it("ac5_development_without_internal_url_fails_loudly", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("MYJCARD_API_INTERNAL_URL", undefined);
    await expect(rewrites()).rejects.toThrow(/MYJCARD_API_INTERNAL_URL/);
  });

  it.each(["production", "test"])("ac5_%s_has_no_rewrite", async (nodeEnv) => {
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("MYJCARD_API_INTERNAL_URL", "http://127.0.0.1:8000");
    expect(await rewrites()).toEqual([]);
  });

  it("ac5_dev_script_serves_local_https_on_port_3000", () => {
    expect(packageJson.scripts.dev).toBe(
      "next dev --experimental-https --port 3000",
    );
  });

  it("ac5_no_next_public_variables_are_used", () => {
    const sources = [
      "next.config.ts",
      "src/proxy.ts",
      "src/instrumentation.ts",
      "src/lib/env.ts",
    ];
    for (const source of sources) {
      expect(
        readFileSync(new URL(`../../../${source}`, import.meta.url), "utf8"),
      ).not.toContain("NEXT_PUBLIC_");
    }
  });
});
