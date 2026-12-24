import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readdirSync,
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

  function generate(...extra: string[]) {
    const [command, script, ...args] =
      packageJson.scripts["gen:api"].split(" ");
    expect(command).toBe("node");
    return spawnSync(
      process.execPath,
      [join(repoRoot, script ?? ""), ...args, ...extra],
      { cwd: project, encoding: "utf8" },
    );
  }

  function text(path: string): string {
    return readFileSync(join(project, path), "utf8");
  }

  function edit(path: string, from: string, to: string): void {
    expect(text(path)).toContain(from);
    writeFileSync(join(project, path), text(path).replace(from, to));
  }

  it("wp010_the_committed_types_match_the_contract", () => {
    expect(generate("--check").status).toBe(0);
  });

  it("wp010_a_changed_contract_makes_the_types_stale", () => {
    const before = text(TYPES);
    edit(CONTRACT, '"/api/v1/healthz"', '"/api/v1/alive"');
    const { status, stderr } = generate("--check");
    expect(status).toBe(1);
    expect(stderr).toContain("pnpm gen:api");
    expect(text(TYPES)).toBe(before);
  });

  it.each([
    ["a type", 'status: "ok"', "status: string"],
    ["a space", "export interface paths {", "export interface  paths {"],
    ["a line ending", "{\n", "{\r\n"],
  ])("wp010_types_edited_by_hand_are_stale %s", (_name, from, to) => {
    edit(TYPES, from, to);
    expect(generate("--check").status).toBe(1);
  });

  it("wp010_a_byte_order_mark_or_a_missing_last_line_is_stale", () => {
    const types = text(TYPES);
    for (const changed of [`\ufeff${types}`, types.slice(0, -1)]) {
      writeFileSync(join(project, TYPES), changed);
      expect(generate("--check").status).toBe(1);
    }
  });

  it("wp010_missing_types_fail_the_check_and_are_written_again", () => {
    const types = text(TYPES);
    rmSync(join(project, TYPES));
    expect(generate("--check").status).toBe(1);
    expect(generate().status).toBe(0);
    expect(text(TYPES)).toBe(types);
  });

  it("wp010_a_refused_contract_names_the_place_and_writes_nothing", () => {
    const types = text(TYPES);
    edit(CONTRACT, '"const": "ok"', '"not": {}');
    const { status, stderr } = generate();
    expect(status).toBe(1);
    expect(stderr).toBe(
      '"#/components/schemas/HealthStatus/properties/status/not": this part of OpenAPI is not supported\n',
    );
    expect(text(TYPES)).toBe(types);
  });

  it("wp010_an_unknown_argument_is_refused", () => {
    expect(generate("--chek").status).toBe(1);
  });

  it("wp010_the_generator_and_its_modules_import_only_node", () => {
    const files = [
      "scripts/generate-api-types.mjs",
      ...readdirSync(join(repoRoot, "scripts/api-types"))
        .filter((name) => name.endsWith(".mjs"))
        .map((name) => `scripts/api-types/${name}`),
    ];
    expect(files.length).toBeGreaterThan(4);
    for (const file of files) {
      const source = readFileSync(join(repoRoot, file), "utf8");
      const imports = [...source.matchAll(/\bfrom "([^"]+)"/g)];
      for (const [, specifier] of imports) {
        expect(specifier, file).toMatch(/^(?:node:|\.\/)/);
      }
    }
  });
});
