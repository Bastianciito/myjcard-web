import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import packageJson from "../../../package.json" with { type: "json" };

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const generator = join(repoRoot, "node_modules/openapi-typescript/bin/cli.js");
const CONTRACT = "openapi/openapi.json";
const TYPES = "src/lib/api/schema.d.ts";

describe("WP-010 types generated from the committed contract", () => {
  let project: string;

  beforeEach(() => {
    project = mkdtempSync(join(tmpdir(), "myjcard-web-contract-"));
    for (const path of [CONTRACT, TYPES]) {
      cpSync(join(repoRoot, path), join(project, path));
    }
  });

  afterEach(() => {
    rmSync(project, { recursive: true, force: true });
  });

  function checkExitCode(): number | null {
    const [command, ...args] = packageJson.scripts["gen:api"].split(" ");
    expect(command).toBe("openapi-typescript");
    return spawnSync(process.execPath, [generator, ...args, "--check"], {
      cwd: project,
    }).status;
  }

  function edit(path: string, from: string, to: string): void {
    const text = readFileSync(join(project, path), "utf8");
    expect(text).toContain(from);
    writeFileSync(join(project, path), text.replace(from, to));
  }

  it("wp010_the_committed_types_match_the_contract", () => {
    expect(checkExitCode()).toBe(0);
  });

  it("wp010_a_changed_contract_makes_the_types_stale", () => {
    edit(CONTRACT, '"/api/v1/healthz"', '"/api/v1/alive"');
    expect(checkExitCode()).toBe(1);
  });

  it("wp010_types_edited_by_hand_are_stale", () => {
    edit(TYPES, 'status: "ok"', "status: string");
    expect(checkExitCode()).toBe(1);
  });

  it("wp010_missing_types_fail_the_check", () => {
    rmSync(join(project, TYPES));
    expect(checkExitCode()).not.toBe(0);
  });
});
