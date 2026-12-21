import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

const script = fileURLToPath(
  new URL("../../../scripts/check-lockfiles.mjs", import.meta.url),
);
const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

function check(directory: string) {
  return spawnSync(process.execPath, [script, directory], { encoding: "utf8" });
}

describe("AC2 just check fails on foreign lockfiles", () => {
  let directory: string;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "myjcard-web-lockfiles-"));
    writeFileSync(
      join(directory, "pnpm-lock.yaml"),
      "lockfileVersion: '9.0'\n",
    );
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it("ac2_passes_with_only_pnpm_lock", () => {
    expect(check(directory).status).toBe(0);
  });

  it.each([
    "package-lock.json",
    "npm-shrinkwrap.json",
    "yarn.lock",
    "bun.lock",
    "bun.lockb",
  ])("ac2_fails_when_%s_exists", (lockfile) => {
    writeFileSync(join(directory, lockfile), "{}\n");
    const result = check(directory);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(lockfile);
  });

  it("ac2_fails_when_pnpm_lock_is_missing", () => {
    rmSync(join(directory, "pnpm-lock.yaml"));
    const result = check(directory);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("pnpm-lock.yaml");
  });

  it("ac2_repository_itself_passes", () => {
    expect(check(repoRoot).status).toBe(0);
  });
});
