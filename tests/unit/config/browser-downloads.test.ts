import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const root = new URL("../../../", import.meta.url);
const script = new URL("scripts/check-browser-downloads.mjs", root).pathname;

function run(env: Record<string, string>) {
  try {
    execFileSync(process.execPath, [script], {
      env: { NODE_ENV: "test", PATH: process.env.PATH, ...env },
      stdio: "pipe",
    });
    return "";
  } catch (error) {
    return String((error as { stderr: Buffer }).stderr);
  }
}

const HOSTS = [
  "PLAYWRIGHT_DOWNLOAD_HOST",
  "PLAYWRIGHT_CHROMIUM_DOWNLOAD_HOST",
  "PLAYWRIGHT_FIREFOX_DOWNLOAD_HOST",
  "PLAYWRIGHT_WEBKIT_DOWNLOAD_HOST",
];

describe("WP-110 AC8 browsers come only from the hosts of Playwright", () => {
  it.each(
    HOSTS.flatMap((name) => [
      name,
      `npm_config_${name.toLowerCase()}`,
      `npm_package_config_${name.toLowerCase()}`,
    ]),
  )("wp110_ac8_refuses_%s", (name) => {
    expect(run({ [name]: "https://example.test" })).toContain(name);
  });

  it("wp110_ac8_refuses_a_download_without_tls_checks", () => {
    expect(run({ NODE_TLS_REJECT_UNAUTHORIZED: "0" })).toContain(
      "NODE_TLS_REJECT_UNAUTHORIZED",
    );
  });

  it("wp110_ac8_accepts_empty_variables", () => {
    expect(run({ PLAYWRIGHT_DOWNLOAD_HOST: "" })).toBe("");
  });

  it("wp110_ac8_the_recipe_checks_before_it_downloads", () => {
    const lines = readFileSync(new URL("justfile", root), "utf8").split("\n");
    const start = lines.findIndex((line) => line.startsWith("browsers:"));
    expect(lines.slice(start + 1, start + 3)).toEqual([
      "    node scripts/check-browser-downloads.mjs",
      "    pnpm exec playwright install chromium webkit",
    ]);
  });
});
