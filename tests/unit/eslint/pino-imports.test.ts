import { ESLint } from "eslint";
import { beforeAll, describe, expect, it } from "vitest";

const eslint = new ESLint({
  cwd: new URL("../../..", import.meta.url).pathname,
});

async function restrictions(code: string, filePath: string) {
  const [result] = await eslint.lintText(`${code}\n`, { filePath });
  return (result?.messages ?? []).filter(
    ({ ruleId, fatal }) => fatal || ruleId === "no-restricted-syntax",
  );
}

describe("WP-007 only the logger module imports pino", () => {
  beforeAll(async () => {
    await restrictions("export const a = 1;", "src/lib/example.ts");
  }, 60_000);

  it.each([
    'import pino from "pino";\nexport const a = pino;',
    'import { pino as make } from "pino";\nexport const a = make;',
    'import type { Logger } from "pino";\nexport type A = Logger;',
    'import "pino";',
    'import file from "pino/file";\nexport const a = file;',
    'import pretty from "pino-pretty";\nexport const a = pretty;',
    'export { pino } from "pino";',
    'export * from "pino";',
    'export const a = await import("pino");',
    "export const a = await import(`pino`);",
    'export type A = import("pino").Logger;',
    'export const a = require("pino");',
    "export const a = require(`pino`);",
    'export const a = module.require("pino");',
    'import a = require("pino");\nexport const b = a;',
  ])("wp007_refuses %j", async (code) => {
    expect(await restrictions(code, "src/lib/example.ts")).toHaveLength(1);
  });

  it.each([
    "src/app/example.tsx",
    "src/logger.ts",
    "scripts/example.mjs",
    "tests/unit/example.ts",
  ])("wp007_refuses_pino_in %s", async (filePath) => {
    expect(await restrictions('import "pino";', filePath)).toHaveLength(1);
  });

  it("wp007_the_logger_module_imports_pino", async () => {
    expect(await restrictions('import "pino";', "src/lib/logger.ts")).toEqual(
      [],
    );
  });

  it.each([
    'import { logger } from "@/lib/logger";\nexport const a = logger;',
    'import tree from "pinot";\nexport const a = tree;',
    'export const a = await import("./pino");',
    'export const a = "pino";',
    'export const a = new Map([["pino", 1]]).get("pino");',
  ])("wp007_allows %j", async (code) => {
    expect(await restrictions(code, "src/lib/example.ts")).toEqual([]);
  });
});
