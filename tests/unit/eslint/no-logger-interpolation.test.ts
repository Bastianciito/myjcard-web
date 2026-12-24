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
      valid("a_new_error_as_fields", 'logger.error(new Error("x"), EVENT);'),
      valid("an_array_as_fields", "logger.info([first, second], EVENT);"),
      valid(
        "a_child_of_something_else",
        'family.child({ a }).info("text %s", value);',
      ),
      valid(
        "an_error_field_and_a_named_event",
        "logger.error({ err: error }, EVENT);",
      ),
      valid(
        "a_method_called_with_an_event",
        'logger.info.call(logger, "deck.opened");',
      ),
      valid(
        "a_method_called_with_fields_and_an_event",
        'logger.info.call(logger, fields, "deck.opened");',
      ),
      valid(
        "a_method_applied_to_fields_and_an_event",
        'logger.info.apply(logger, [fields, "deck.opened"]);',
      ),
      valid("a_method_applied_to_nothing", "logger.info.apply(logger);"),
      valid(
        "a_bound_method_with_an_event",
        'const write = logger.info.bind(logger); write("deck.opened"); write(fields, "deck.opened");',
      ),
      valid(
        "a_bound_event",
        'const write = logger.info.bind(logger, "deck.opened"); write();',
      ),
      valid(
        "a_method_alias_with_an_event",
        'const write = logger.info; write("deck.opened");',
      ),
      valid(
        "a_destructured_method_with_an_event",
        'const { info } = logger; info("deck.opened");',
      ),
      valid(
        "methods_of_other_objects",
        'const { error } = toast; error("text", value); const { info: tell } = useToast(); tell("text", value);',
      ),
      valid(
        "other_functions_called_indirectly",
        'format.call(null, "text %s", value); toast.error.apply(toast, values); handler.bind(null, "a", b)();',
      ),
      valid(
        "functions_named_like_a_level",
        'function error(text, value) {} error("text", value); info("text", value);',
      ),
      valid(
        "results_of_a_logger_method",
        'const enabled = logger.isLevelEnabled("info"); enabled.info("text", value);',
      ),
      valid(
        "other_types_in_a_union",
        'function run(out: Toast | undefined) { out?.info("text", value); }',
      ),
      valid(
        "other_destructured_parameters",
        'function run({ toast: out, dialog }) { out.info("text", value); dialog.info("text", value); }',
      ),
      valid(
        "other_destructured_types",
        'function run({ out }: { out: Toast; other: Logger }) { out.info("text", value); }',
      ),
      valid(
        "other_class_fields",
        'class Deck { out: Toast; other: Logger; #other: Toast; run() { this.out.info("text", value); this.#other.info("text", value); this.missing.info("text", value); } }',
      ),
      valid(
        "fields_of_another_class",
        'class Deck { out: Logger; } class Card { run() { this.out.info("text", value); } }',
      ),
      valid(
        "fields_outside_a_class",
        'function run() { this.out.info("text", value); }',
      ),
      valid(
        "cyclic_fields_and_methods",
        'class Deck { out = this.out; run() { this.out.info("text", value); } } let a = b; let b = a; a("text", value);',
      ),
      valid(
        "factories_of_other_objects",
        'getToaster().info("text", value); openDialog().info("text", value); make()("text", value);',
      ),
      valid(
        "upper_case_names_that_end_like_log",
        'CATALOG.info("text", value); DIALOG.error("text", value);',
      ),
      valid(
        "computed_keys",
        'const { [key]: out } = source; out.info("text", value); logger["child"]("text", value);',
      ),
      valid(
        "functions_that_end_in_log",
        'const { error } = useAuditLog(); error("a", b); const res = await fetchLog(id); res.error("a", b); tools.openLog().info("a", b); log("x").info("a", b);',
      ),
    ],
    invalid: [
      invalid(
        "a_logger_from_a_hook",
        'const { info } = useLogger(); info("deck %s", name);',
      ),
      invalid("a_called_method", 'logger.info.call(logger, "deck %s", name);'),
      invalid("a_called_method_with_spread", "logger.info.call(...values);"),
      invalid(
        "an_optional_called_method",
        'logger?.info?.call(logger, "deck %s", name);',
      ),
      invalid(
        "an_applied_method",
        'logger.info.apply(logger, ["deck %s", name]);',
      ),
      invalid(
        "an_applied_method_with_unknown_arguments",
        "logger.info.apply(logger, values);",
      ),
      invalid("an_applied_method_with_spread", "logger.info.apply(...values);"),
      invalid(
        "a_bound_method_call",
        'logger.info.bind(logger)("deck %s", name);',
      ),
      invalid(
        "a_bound_method_variable",
        'const write = logger.info.bind(logger); write("deck %s", name);',
      ),
      invalid(
        "arguments_bound_early",
        'logger.info.bind(logger, "deck %s", name);',
      ),
      invalid(
        "a_value_after_a_bound_message",
        'const write = logger.info.bind(logger, "deck %s"); write(name);',
      ),
      invalid(
        "a_called_alias",
        'const write = logger.info; write.call(logger, "deck %s", name);',
      ),
      invalid(
        "a_method_alias",
        'const write = logger.info; write("deck %s", name);',
      ),
      invalid(
        "a_child_method_alias",
        'const write = logger.child({ a }).info; write("deck %s", name);',
      ),
      invalid(
        "an_alias_of_an_alias",
        'const write = logger.info; const again = write; again("deck %s", name);',
      ),
      invalid(
        "a_conditional_method",
        'const write = quiet ? logger.debug : logger.info; write("deck %s", name);',
      ),
      invalid(
        "a_fallback_method",
        'const write = custom ?? logger.info; write("deck %s", name);',
      ),
      invalid(
        "a_destructured_method",
        'const { info } = logger; info("deck %s", name);',
      ),
      invalid(
        "a_renamed_destructured_method",
        'const { info: write } = logger; write("deck %s", name);',
      ),
      invalid(
        "a_nested_destructured_method",
        'const { logger: { info } } = tools; info("deck %s", name);',
      ),
      invalid(
        "a_method_assigned_by_destructuring",
        'let info; ({ info } = logger); info("deck %s", name);',
      ),
      invalid(
        "a_method_destructured_from_a_typed_parameter",
        'function run({ info }: Logger) { info("deck %s", name); }',
      ),
      invalid(
        "a_renamed_destructured_parameter",
        'function run({ logger: out }) { out.info("deck %s", name); }',
      ),
      invalid(
        "a_renamed_destructured_parameter_with_default",
        'const run = ({ logger: out = fallback }: Tools = {}) => out.info("deck %s", name);',
      ),
      invalid(
        "a_destructured_parameter_typed_inline",
        'function run({ out }: { out: Logger }) { out.info("deck %s", name); }',
      ),
      invalid(
        "a_parameter_that_defaults_to_a_logger",
        'function run(out = logger) { out.info("deck %s", name); }',
      ),
      invalid(
        "an_optional_logger_type",
        'function run(out?: Logger) { out?.info("deck %s", name); }',
      ),
      invalid(
        "a_union_type",
        'let out: Logger | undefined; out?.info("deck %s", name);',
      ),
      invalid(
        "an_intersection_type",
        'function run(out: Logger & Extra) { out.info("deck %s", name); }',
      ),
      invalid(
        "a_renamed_logger_type",
        'import type { Logger as Out } from "pino"; function run(out: Out) { out.info("deck %s", name); }',
      ),
      invalid(
        "a_typed_class_field",
        'class Deck { out: Logger; run() { this.out.info("deck %s", name); } }',
      ),
      invalid(
        "a_typed_private_field",
        'class Deck { #out: Logger | undefined; run() { this.#out?.info("deck %s", name); } }',
      ),
      invalid(
        "an_initialised_class_field",
        'class Deck { out = logger.child({ a }); run() { this.out.info("deck %s", name); } }',
      ),
      invalid(
        "a_parameter_property",
        'class Deck { constructor(private out: Logger) {} run() { this.out.info("deck %s", name); } }',
      ),
      invalid("a_logger_getter_function", 'getLogger().info("deck %s", name);'),
      invalid(
        "a_logger_getter_variable",
        'const out = getLogger("deck"); out.info("deck %s", name);',
      ),
      invalid(
        "an_awaited_logger_getter",
        '(await getLogger()).info("deck %s", name);',
      ),
      invalid(
        "a_logger_getter_method",
        'tools.getLogger().info("deck %s", name);',
      ),
      invalid("an_upper_case_logger", 'LOGGER.info("deck %s", name);'),
      invalid(
        "a_suffixed_upper_case_logger",
        'APP_LOGGER.info("deck %s", name);',
      ),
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
