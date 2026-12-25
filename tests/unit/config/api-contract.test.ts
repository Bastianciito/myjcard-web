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
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import prettier from "prettier";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import packageJson from "../../../package.json" with { type: "json" };

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const CONTRACT = "openapi/openapi.json";
const TYPES = "src/lib/api/schema.d.ts";

const GENERATOR_FILES = [
  "scripts/generate-api-types.mjs",
  ...readdirSync(join(repoRoot, "scripts/api-types"), { recursive: true })
    .map(String)
    .filter((name) => name.endsWith(".mjs"))
    .map((name) => `scripts/api-types/${name}`),
];
const NODE_MODULES = ["node:fs", "node:util"];
const MODULE_LOADERS = ["require", "getBuiltinModule"];

function isAllowedImport(
  file: string,
  node: ts.ImportDeclaration | ts.ExportDeclaration,
): boolean {
  if (ts.isImportDeclaration(node) && node.importClause === undefined) {
    return false;
  }
  if (node.moduleSpecifier === undefined) {
    return true;
  }
  const specifier = (node.moduleSpecifier as ts.StringLiteral).text;
  return (
    NODE_MODULES.includes(specifier) ||
    (specifier.startsWith("./") &&
      GENERATOR_FILES.includes(join(dirname(file), specifier)))
  );
}

function forbiddenImports(file: string, text: string): string[] {
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  function visit(node: ts.Node): string[] {
    const isForbidden =
      ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
        ? !isAllowedImport(file, node)
        : (ts.isCallExpression(node) &&
            node.getFirstToken(source)?.kind === ts.SyntaxKind.ImportKeyword) ||
          ((ts.isIdentifier(node) || ts.isStringLiteralLike(node)) &&
            MODULE_LOADERS.includes(node.text));
    return isForbidden
      ? [node.getText(source)]
      : node.getChildren(source).flatMap(visit);
  }
  return visit(source);
}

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

  it.each([TYPES, "tests/unit/api-types/fastapi.schema.ts"])(
    "wp008_prettier_leaves_the_generated_types_alone %s",
    async (path) => {
      const { ignored } = await prettier.getFileInfo(join(repoRoot, path), {
        ignorePath: join(repoRoot, ".prettierignore"),
      });
      expect(ignored).toBe(true);
    },
  );

  it("wp010_an_unknown_argument_is_refused", () => {
    expect(generate("--chek").status).toBe(1);
  });

  it("wp010_the_generator_and_its_modules_import_only_node", () => {
    expect(GENERATOR_FILES.length).toBeGreaterThan(4);
    for (const file of GENERATOR_FILES) {
      const source = readFileSync(join(repoRoot, file), "utf8");
      expect(forbiddenImports(file, source), file).toEqual([]);
    }
  });

  it.each([
    'import "node:fs";',
    'import "some-package";',
    'import { spawn } from "node:child_process";',
    'import { readFileSync } from "fs";',
    'import { readFileSync } from "node:fs/promises";',
    'import type { A } from "some-package";',
    'import * as all from "some-package";',
    'import { a } from "./missing.mjs";',
    'import { a } from "../check-lockfiles.mjs";',
    'export { a } from "some-package";',
    'export * from "some-package";',
    'await import("node:fs");',
    'await import("./layout.mjs");',
    "await import(name);",
    'await import.defer("./layout.mjs");',
    'require("node:fs");',
    "const load = require;",
    'import { createRequire } from "node:module";',
    'process.getBuiltinModule("child_process");',
    'process["getBuiltinModule"]("child_process");',
  ])("wp008_the_import_test_refuses %s", (source) => {
    expect(forbiddenImports("scripts/api-types/a.mjs", source)).toHaveLength(1);
  });

  it.each([
    'import { readFileSync } from "node:fs";',
    'import { parseArgs } from "node:util";',
    'import { at } from "./reading.mjs";',
    'export { at } from "./reading.mjs";',
    "export const name = import.meta.url;",
  ])("wp008_the_import_test_accepts %s", (source) => {
    expect(forbiddenImports("scripts/api-types/a.mjs", source)).toEqual([]);
  });
});
