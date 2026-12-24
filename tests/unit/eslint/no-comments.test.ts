import { ESLint, RuleTester, type Linter } from "eslint";
import { describe, expect, it } from "vitest";

import { commentsGate } from "../../../eslint-rules/comments-gate.mjs";
import noComments from "../../../eslint-rules/no-comments.mjs";
import gateConfig from "../../../eslint.comments.config.mjs";
import projectConfig from "../../../eslint.config.mjs";

const META_KEYS = new Set(["ignores", "name", "basePath"]);

function globalIgnores(config: readonly Linter.Config[]): string[][] {
  return config
    .filter((entry) => Object.keys(entry).every((key) => META_KEYS.has(key)))
    .flatMap((entry) => (entry.ignores ? [entry.ignores.map(String)] : []));
}

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const ruleTester = new RuleTester({
  languageOptions: {
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const comment = [{ messageId: "comment" }];

describe("AC12 local eslint rule no-comments", () => {
  ruleTester.run("no-comments", noComments, {
    valid: [
      { name: "ac12_code_without_comments", code: "const answer = 42;" },
      { name: "ac12_shebang", code: "#!/usr/bin/env node\nconst answer = 42;" },
      {
        name: "ac12_eslint_disable_next_line_with_reason",
        code: "// eslint-disable-next-line no-console -- cli output\nconsole.error('x');",
      },
      {
        name: "ac12_eslint_disable_next_line_with_several_rules_and_reason",
        code: "// eslint-disable-next-line no-console, no-unused-vars -- cli\nconsole.error(1);",
      },
      {
        name: "ac12_ts_expect_error_with_reason",
        code: "// @ts-expect-error untyped third-party export\nimport x from 'y';",
      },
      {
        name: "ac12_comment_markers_inside_strings",
        code: "const url = 'https://x/*y*/';",
      },
      {
        name: "ac12_comment_markers_inside_templates",
        code: "const t = `// not a comment`;",
      },
    ],
    invalid: [
      {
        name: "ac12_line_comment",
        code: "// explain\nconst a = 1;",
        errors: comment,
      },
      {
        name: "ac12_trailing_comment",
        code: "const a = 1; // explain",
        errors: comment,
      },
      {
        name: "ac12_block_comment",
        code: "/* explain */\nconst a = 1;",
        errors: comment,
      },
      {
        name: "ac12_jsdoc",
        code: "/**\n * Adds.\n */\nfunction add() {}",
        errors: comment,
      },
      {
        name: "ac12_spec_citation",
        code: "// §8.6 nonce per request\nconst a = 1;",
        errors: comment,
      },
      {
        name: "ac12_todo",
        code: "// TODO: later\nconst a = 1;",
        errors: comment,
      },
      {
        name: "ac12_commented_out_code",
        code: "// const old = 1;\nconst a = 1;",
        errors: comment,
      },
      {
        name: "ac12_jsx_comment",
        code: "const v = <div>{/* hidden */}</div>;",
        errors: comment,
      },
      {
        name: "ac12_eslint_disable_next_line_without_reason",
        code: "// eslint-disable-next-line no-console\nconsole.error('x');",
        errors: comment,
      },
      {
        name: "ac12_eslint_disable_file_wide",
        code: "/* eslint-disable no-console */\nconsole.error('x');",
        errors: comment,
      },
      {
        name: "ac12_eslint_disable_line",
        code: "console.error('x'); // eslint-disable-line no-console -- cli",
        errors: comment,
      },
      {
        name: "ac12_ts_expect_error_without_reason",
        code: "// @ts-expect-error\nimport x from 'y';",
        errors: comment,
      },
      {
        name: "ac12_ts_ignore",
        code: "// @ts-ignore because\nimport x from 'y';",
        errors: comment,
      },
      {
        name: "ac12_ts_nocheck",
        code: "// @ts-nocheck whole file\nconst a = 1;",
        errors: comment,
      },
      {
        name: "ac12_triple_slash_reference",
        code: '/// <reference types="node" />\nconst a = 1;',
        errors: comment,
      },
      {
        name: "ac12_block_pragma",
        code: "/* @ts-expect-error reason */\nconst a = 1;",
        errors: comment,
      },
      {
        name: "ac12_every_comment_is_reported",
        code: "// one\nconst a = 1; // two\n/* three */",
        errors: [...comment, ...comment, ...comment],
      },
    ],
  });
});

describe("AC12 no-comments runs inside pnpm lint", () => {
  const eslint = new ESLint({
    cwd: new URL("../../..", import.meta.url).pathname,
  });

  it.each(["src/example.ts", "src/example.tsx", "scripts/example.mjs"])(
    "ac12_project_config_reports_comments_in %s",
    async (filePath) => {
      const [result] = await eslint.lintText(
        "// explain\nexport const a = 1;\n",
        { filePath },
      );
      expect(result?.messages.map((message) => message.ruleId)).toContain(
        "local/no-comments",
      );
    },
  );

  it("ac12_project_config_accepts_a_pragma_with_reason", async () => {
    const [result] = await eslint.lintText(
      "// @ts-expect-error untyped module\nexport const a: number = 'x';\n",
      { filePath: "src/example.ts" },
    );
    expect(
      result?.messages.filter(
        (message) => message.ruleId === "local/no-comments",
      ),
    ).toEqual([]);
  });
});

describe("AC12 directive comments cannot switch the gate off", () => {
  const cwd = new URL("../../..", import.meta.url).pathname;
  const gate = new ESLint({
    cwd,
    overrideConfigFile: "eslint.comments.config.mjs",
    allowInlineConfig: false,
  });

  async function gateErrors(code: string, filePath = "src/example.ts") {
    const [result] = await gate.lintText(code, { filePath });
    return (result?.messages ?? []).filter(
      (message) =>
        message.ruleId === "local/no-comments" && message.severity === 2,
    );
  }

  it.each([
    [
      "file_wide_disable",
      "/* eslint-disable */\n/** JSDoc */\nexport const a = 1;\n",
    ],
    [
      "rule_disable",
      "/* eslint-disable local/no-comments */\n// explain\nexport const a = 1;\n",
    ],
    [
      "rule_off_config",
      '/* eslint local/no-comments: "off" */\n// explain\nexport const a = 1;\n',
    ],
    [
      "disable_line",
      "export const a = 1; // eslint-disable-line local/no-comments\n",
    ],
    [
      "disable_next_line_targeting_the_gate",
      "// eslint-disable-next-line local/no-comments -- x\n// explain\nexport const a = 1;\n",
    ],
    [
      "disable_next_line_listing_the_gate_with_others",
      "// eslint-disable-next-line no-console, local/no-comments -- x\nexport const a = 1; // explain\n",
    ],
  ])("ac12_gate_reports_comments_despite_%s", async (_name, code) => {
    expect((await gateErrors(code)).length).toBeGreaterThanOrEqual(1);
  });

  it("ac12_gate_reports_the_directive_itself", async () => {
    const errors = await gateErrors(
      "/* eslint-disable */\nexport const a = 1;\n",
    );
    expect(errors.map((error) => error.line)).toEqual([1]);
  });

  it("ac12_gate_accepts_a_pragma_for_another_rule", async () => {
    expect(
      await gateErrors(
        "// eslint-disable-next-line no-console -- cli output\nconsole.error('x');\n",
      ),
    ).toEqual([]);
  });

  it.each(["src/example.tsx", "scripts/example.mjs", "eslint.config.mjs"])(
    "ac12_gate_parses %s",
    async (filePath) => {
      const [result] = await gate.lintText(
        "// explain\nexport const a = 1;\n",
        { filePath },
      );
      expect(result?.messages.map((message) => message.ruleId)).toEqual([
        "local/no-comments",
      ]);
    },
  );

  it("ac12_gate_runs_only_the_no_comments_rule", async () => {
    const config = (await gate.calculateConfigForFile("src/example.ts")) as {
      rules: Record<string, unknown>;
    };
    expect(Object.keys(config.rules)).toEqual(["local/no-comments"]);
  });

  it("ac12_legit_pragmas_produce_no_gate_warning", async () => {
    const [result] = await gate.lintText(
      "// eslint-disable-next-line no-console -- cli output\nconsole.error('x');\n",
      { filePath: "scripts/example.mjs" },
    );
    expect(result?.messages).toEqual([]);
  });

  it("ac12_gate_ignores_exactly_the_project_global_ignores", () => {
    expect(globalIgnores(gateConfig)).toEqual(globalIgnores(projectConfig));
  });

  it("wp010_the_generated_api_types_are_not_exempt", async () => {
    const filePath = "src/lib/api/schema.d.ts";
    expect(await gate.isPathIgnored(filePath)).toBe(false);
    const [result] = await gate.lintText("/** note */\nexport type A = 1;\n", {
      filePath,
    });
    expect(result?.messages.map(({ ruleId }) => ruleId)).toEqual([
      "local/no-comments",
    ]);
  });

  it("ac12_gate_lints_every_file_the_project_lints", async () => {
    const project = new ESLint({ cwd });
    for (const filePath of [
      "src/example.ts",
      "scripts/example.mjs",
      "eslint.config.mjs",
      "next-env.d.ts",
      ".next/server/app.js",
      "coverage/index.js",
    ]) {
      expect(await gate.isPathIgnored(filePath), filePath).toBe(
        await project.isPathIgnored(filePath),
      );
    }
  });
});

describe("AC12 comments gate builder", () => {
  const fixture: Linter.Config[] = [
    { ignores: ["dist/**"] },
    { name: "named-global", ignores: ["out/**"] },
    { basePath: "packages", ignores: ["gen/**"] },
    { basePath: "src", ignores: ["old/**"], rules: { "no-console": "off" } },
    { basePath: "src", rules: { "no-alert": "off" } },
    { ignores: ["src/legacy/**"], rules: { "no-console": "off" } },
    { files: ["**/*.ts"], ignores: ["**/*.d.ts"], rules: { semi: "error" } },
    { files: ["**/*.ts"], languageOptions: { sourceType: "module" } },
    { linterOptions: { reportUnusedDisableDirectives: "error" } },
  ];

  it("ac12_scoped_ignores_never_become_global_ignores", () => {
    expect(globalIgnores(commentsGate(fixture))).toEqual([
      ["dist/**"],
      ["out/**"],
      ["gen/**"],
    ]);
  });

  it("wp007_base_path_is_a_meta_key_like_name", () => {
    const built = commentsGate(fixture);
    expect(built).toContainEqual({ basePath: "packages", ignores: ["gen/**"] });
    expect(built.filter((entry) => entry.basePath === "src")).toEqual([]);
  });

  it("wp007_gate_ignores_the_same_paths_as_a_config_with_base_path", async () => {
    const cwd = new URL("../../..", import.meta.url).pathname;
    const linterFor = (overrideConfig: Linter.Config[]) =>
      new ESLint({ cwd, overrideConfigFile: true, overrideConfig });
    const project = linterFor(fixture);
    const gate = linterFor(
      commentsGate(fixture).map((entry) =>
        entry.rules
          ? {
              ...entry,
              plugins: { local: { rules: { "no-comments": noComments } } },
            }
          : entry,
      ),
    );
    const paths = {
      "src/old/a.js": false,
      "src/legacy/a.js": false,
      "packages/gen/a.js": true,
      "packages/src/a.js": false,
      "dist/a.js": true,
    };
    for (const [path, ignored] of Object.entries(paths)) {
      expect(await project.isPathIgnored(path), path).toBe(ignored);
      expect(await gate.isPathIgnored(path), path).toBe(ignored);
    }
  });

  it("ac12_builder_strips_rules_and_keeps_parsing_settings", () => {
    const built = commentsGate(fixture);
    expect(
      built.some((entry) => "rules" in entry && entry.rules?.["semi"]),
    ).toBe(false);
    expect(built).toContainEqual({
      files: ["**/*.ts"],
      languageOptions: { sourceType: "module" },
    });
    expect(built).toContainEqual({
      files: ["**/*.ts"],
      ignores: ["**/*.d.ts"],
    });
    expect(built.at(-1)).toEqual({
      rules: { "local/no-comments": "error" },
      linterOptions: {
        reportUnusedDisableDirectives: "off",
        reportUnusedInlineConfigs: "off",
      },
    });
  });
});
