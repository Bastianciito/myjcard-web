import { ESLint, RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import noComments from "../../../eslint-rules/no-comments.mjs";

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
