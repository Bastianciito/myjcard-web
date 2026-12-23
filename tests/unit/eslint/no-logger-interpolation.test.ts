import { ESLint, RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import noLoggerInterpolation from "../../../eslint-rules/no-logger-interpolation.mjs";
import projectConfig from "../../../eslint.config.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const typescript = projectConfig.find(
  (entry) => entry.name === "typescript-eslint/base",
);

const ruleTester = new RuleTester({
  languageOptions: { parser: typescript?.languageOptions?.parser },
});

const interpolation = [{ messageId: "interpolation" }];

function valid(name: string, code: string) {
  return { name: `wp007_allows_${name}`, code };
}

function invalid(name: string, code: string) {
  return { name: `wp007_bans_${name}`, code, errors: interpolation };
}

describe("WP-007 local eslint rule no-logger-interpolation", () => {
  ruleTester.run("no-logger-interpolation", noLoggerInterpolation, {
    valid: [
      valid("an_event", 'logger.info("deck.opened");'),
      valid("no_arguments", "logger.info();"),
      valid(
        "fields_and_event",
        'logger.info({ extra: { count } }, "deck.opened");',
      ),
      valid("fields_in_a_variable", 'logger.info(fields, "deck.opened");'),
      valid("an_error_and_an_event", 'logger.error(error, "deck.failed");'),
      valid("literal_fields_and_a_named_event", "logger.info({ a }, EVENT);"),
      valid(
        "constant_event",
        'const EVENT = "deck.opened"; logger.info(fields, EVENT);',
      ),
      valid("null_fields_and_an_event", 'logger.info(null, "deck.opened");'),
      valid(
        "receivers_from_an_import_assignment",
        'import tool = require("tool"); tool.info("text", value);',
      ),
      valid("child_bindings", 'logger.child({ a }, { msgPrefix: "x" });'),
      valid("other_receivers", 'toast.error("No se guardó", { id }, extra);'),
      valid(
        "names_that_end_like_log",
        'dialog.info("a", b); blog.info("a", b);',
      ),
      valid("other_logger_methods", 'logger.on("level-change", handler);'),
      valid(
        "cyclic_variables",
        'let a = b; let b = a; a.info("text %s", value);',
      ),
    ],
    invalid: [
      invalid("a_string_placeholder", 'logger.info("deck %s", name);'),
      invalid("a_json_placeholder", 'logger.info("%j", { authorization });'),
      invalid("an_argument_without_placeholder", 'logger.info("deck", name);'),
      invalid("a_literal_argument", 'logger.info("deck %s", "x");'),
      invalid("a_template_message", "logger.info(`deck ${id} %s`, 'x');"),
      invalid("a_concatenated_message", "logger.info('deck' + ' %s', 'x');"),
      invalid(
        "arguments_after_fields_and_event",
        'logger.info({ a }, "deck %s", name);',
      ),
      invalid("arguments_after_null", 'logger.info(null, "deck %s", name);'),
      invalid("an_unknown_message", "logger.info(message, name);"),
      invalid(
        "a_constant_message",
        "const text = 'deck %s'; logger.info(text, 'x');",
      ),
      invalid("spread_arguments", "logger.info(...values);"),
      invalid(
        "spread_arguments_after_an_event",
        'logger.info("deck %s", ...values);',
      ),
      ...["trace", "debug", "warn", "error", "fatal", "silent"].map((level) =>
        invalid(`level_${level}`, `logger.${level}("deck %s", name);`),
      ),
      invalid("a_quoted_level", 'logger["info"]("deck %s", name);'),
      invalid("a_dynamic_level", 'logger[level]("deck %s", name);'),
      invalid("an_optional_call", 'logger?.info?.("deck %s", name);'),
      invalid("a_non_null_logger", 'logger!.info("deck %s", name);'),
      invalid("a_cast_logger", '(logger as Logger).info("deck %s", name);'),
      invalid("a_logger_property", 'this.logger.info("deck %s", name);'),
      invalid("a_log_property", 'request.log.info("deck %s", name);'),
      invalid("a_suffixed_name", 'requestLogger.info("deck %s", name);'),
      invalid("a_child_call", 'logger.child({ a }).info("deck %s", name);'),
      invalid(
        "a_child_variable",
        'const scoped = logger.child({ a }); scoped.info("deck %s", name);',
      ),
      invalid(
        "a_later_assignment",
        'let scoped; scoped = logger; scoped.info("deck %s", name);',
      ),
      invalid(
        "a_created_logger",
        'const out = createLogger(); out.info("deck %s", name);',
      ),
      invalid(
        "a_default_pino_import",
        'import make from "pino"; const out = make(); out.info("deck %s", name);',
      ),
      invalid(
        "a_named_pino_import",
        'import { pino as make } from "pino"; make().info("deck %s", name);',
      ),
      invalid(
        "a_renamed_import",
        'import { logger as out } from "@/lib/logger"; out.info("deck %s", name);',
      ),
      invalid(
        "a_renamed_dynamic_import",
        'const { logger: out } = await import("@/lib/logger"); out.info("deck %s", name);',
      ),
      invalid(
        "a_dynamic_import_member",
        '(await import("@/lib/logger")).logger.info("deck %s", name);',
      ),
      invalid(
        "a_typed_parameter",
        'function run(out: Logger) { out.info("deck %s", name); }',
      ),
      invalid(
        "a_namespaced_type",
        'function run(out: pino.Logger) { out.info("deck %s", name); }',
      ),
      invalid(
        "a_conditional_logger",
        '(quiet ? other : logger).info("deck %s", name);',
      ),
      invalid("a_fallback_logger", '(custom ?? logger).info("deck %s", name);'),
    ],
  });
});

describe("WP-007 no-logger-interpolation runs inside pnpm lint", () => {
  const eslint = new ESLint({
    cwd: new URL("../../..", import.meta.url).pathname,
  });

  it.each(["src/example.ts", "src/example.tsx", "scripts/example.mjs"])(
    "wp007_project_config_bans_interpolation_in %s",
    async (filePath) => {
      const [result] = await eslint.lintText(
        'import { logger } from "@/lib/logger";\n\nlogger.info("%j", { authorization: "x" });\n',
        { filePath },
      );
      expect(result?.messages.map((message) => message.ruleId)).toContain(
        "local/no-logger-interpolation",
      );
    },
  );
});
