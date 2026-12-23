import { Writable } from "node:stream";

import { trace } from "@opentelemetry/api";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Env } from "@/lib/env";
import {
  CIRCULAR,
  REDACTION_FAILED_EVENT,
  UNREADABLE,
  createLogger,
  MAX_REDACTION_DEPTH,
  REDACTED,
  TRUNCATED,
} from "@/lib/logger";

import packageJson from "../../../package.json" with { type: "json" };

type LogLine = Record<string, unknown>;

function capture(env: Env = { MYJCARD_ENV: "test", LOG_LEVEL: "debug" }) {
  const lines: LogLine[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      for (const line of chunk.toString("utf8").split("\n").filter(Boolean)) {
        lines.push(JSON.parse(line) as LogLine);
      }
      callback();
    },
  });
  return { logger: createLogger({ env, destination }), lines };
}

describe("AC7 pino JSON logs of §9.2 with §9.3 redaction", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("ac7_line_has_the_field_names_of_section_9_2", () => {
    const { logger, lines } = capture();
    logger.info(
      {
        http: {
          method: "GET",
          route: "/decks/[id]",
          status: 200,
          duration_ms: 4,
        },
      },
      "page.rendered",
    );
    const [line] = lines;
    expect(line).toMatchObject({
      level: "info",
      service: "myjcard-web",
      version: packageJson.version,
      env: "test",
      event: "page.rendered",
      http: {
        method: "GET",
        route: "/decks/[id]",
        status: 200,
        duration_ms: 4,
      },
    });
    expect(line?.ts).toEqual(new Date(String(line?.ts)).toISOString());
    expect(line).not.toHaveProperty("msg");
    expect(line).not.toHaveProperty("time");
    expect(line).not.toHaveProperty("pid");
    expect(line).not.toHaveProperty("hostname");
  });

  it("ac7_level_comes_from_log_level", () => {
    const { logger, lines } = capture({ LOG_LEVEL: "warn" });
    logger.info("hidden.event");
    logger.warn("shown.event");
    expect(lines.map((line) => line.event)).toEqual(["shown.event"]);
  });

  it("ac7_active_span_adds_trace_and_span_ids", () => {
    vi.spyOn(trace, "getActiveSpan").mockReturnValue(
      trace.wrapSpanContext({
        traceId: "4bf92f3577b34da6a3ce929d0e0e4736",
        spanId: "00f067aa0ba902b7",
        traceFlags: 1,
      }),
    );
    const { logger, lines } = capture();
    logger.info("traced.event");
    expect(lines[0]).toMatchObject({
      trace_id: "4bf92f3577b34da6a3ce929d0e0e4736",
      span_id: "00f067aa0ba902b7",
    });
  });

  it("ac7_invalid_span_context_adds_no_ids", () => {
    vi.spyOn(trace, "getActiveSpan").mockReturnValue(
      trace.wrapSpanContext({
        traceId: "00000000000000000000000000000000",
        spanId: "0000000000000000",
        traceFlags: 0,
      }),
    );
    const { logger, lines } = capture();
    logger.info("untraced.event");
    expect(lines[0]).not.toHaveProperty("trace_id");
    expect(lines[0]).not.toHaveProperty("span_id");
  });

  it("ac7_no_active_span_adds_no_ids", () => {
    const { logger, lines } = capture();
    logger.info("untraced.event");
    expect(lines[0]).not.toHaveProperty("trace_id");
  });

  it.each([
    ["authorization", { authorization: "Bearer mjc_pat_x_y" }],
    ["cookie", { cookie: "__Host-session=abc" }],
    ["set-cookie", { "set-cookie": "__Host-session=abc" }],
    ["password", { password: "hunter2" }],
    ["token", { token: "abc" }],
    ["access_token", { access_token: "abc" }],
    ["csrf_token", { csrf_token: "abc" }],
    ["x-csrf-token", { "x-csrf-token": "abc" }],
    ["secret", { secret: "abc" }],
    ["fields", { fields: { Front: "猫" } }],
    ["note_fields", { note_fields: { Front: "猫" } }],
    ["session", { session: "abc" }],
    ["session_id", { session_id: "abc" }],
    ["api_key", { api_key: "abc" }],
    ["x-api-key", { "x-api-key": "abc" }],
    ["pat", { pat: "mjc_pat_x_y" }],
    ["Authorization", { Authorization: "Bearer mjc_pat_x_y" }],
    ["Proxy-Authorization", { "Proxy-Authorization": "Basic abc" }],
    ["Cookie", { Cookie: "__Host-session=abc" }],
    ["Set-Cookie", { "Set-Cookie": "__Host-session=abc" }],
    ["X-CSRF-Token", { "X-CSRF-Token": "abc" }],
    ["X-Api-Key", { "X-Api-Key": "abc" }],
    ["PASSWORD", { PASSWORD: "hunter2" }],
    ["refreshToken", { refreshToken: "abc" }],
    ["client_secret", { client_secret: "abc" }],
    ["auth", { auth: "Bearer abc" }],
    ["sid", { sid: "abc" }],
    ["x-csrf", { "x-csrf": "abc" }],
    ["csrfValue", { csrfValue: "abc" }],
    ["bearer", { bearer: "abc" }],
    ["jwt", { jwt: "abc" }],
    ["id_jwt", { id_jwt: "abc" }],
    ["passphrase", { passphrase: "abc" }],
    ["privateKey", { privateKey: "abc" }],
    ["privatekey", { privatekey: "abc" }],
  ])("ac7_redacts_top_level %s", (key, payload) => {
    const { logger, lines } = capture();
    logger.info(payload, "redaction.checked");
    expect(lines[0]?.[key]).toBe(REDACTED);
  });

  it("ac7_redacts_nested_headers", () => {
    const { logger, lines } = capture();
    logger.info(
      {
        http: {
          headers: {
            authorization: "Bearer mjc_pat_x_y",
            cookie: "__Host-session=abc",
            "x-csrf-token": "abc",
            accept: "text/html",
          },
        },
      },
      "redaction.checked",
    );
    expect(lines[0]?.http).toEqual({
      headers: {
        authorization: REDACTED,
        cookie: REDACTED,
        "x-csrf-token": REDACTED,
        accept: "text/html",
      },
    });
  });

  it("ac7_redacts_note_content_and_secrets_in_extra", () => {
    const { logger, lines } = capture();
    logger.info(
      {
        extra: {
          note_id: "0193",
          fields: { Front: "猫" },
          password: "x",
          rating: 3,
        },
      },
      "redaction.checked",
    );
    expect(lines[0]?.extra).toEqual({
      note_id: "0193",
      fields: REDACTED,
      password: REDACTED,
      rating: 3,
    });
  });

  it("ac7_redacts_capitalised_headers_at_any_nesting", () => {
    const { logger, lines } = capture();
    logger.info(
      {
        http: {
          request: {
            headers: {
              Authorization: "Bearer topsecret",
              Cookie: "__Host-session=topsecret",
              "Set-Cookie": "__Host-session=topsecret",
              "X-CSRF-Token": "topsecret",
              Accept: "text/html",
            },
          },
        },
      },
      "redaction.checked",
    );
    expect(lines[0]?.http).toEqual({
      request: {
        headers: {
          Authorization: REDACTED,
          Cookie: REDACTED,
          "Set-Cookie": REDACTED,
          "X-CSRF-Token": REDACTED,
          Accept: "text/html",
        },
      },
    });
  });

  it("ac7_redacts_inside_arrays", () => {
    const { logger, lines } = capture();
    logger.info(
      { extra: { notes: [{ id: "a", fields: { Front: "猫" } }] } },
      "redaction.checked",
    );
    expect(lines[0]?.extra).toEqual({
      notes: [{ id: "a", fields: REDACTED }],
    });
  });

  it("ac7_redacts_child_logger_bindings", () => {
    const { logger, lines } = capture();
    logger
      .child({ headers: { Authorization: "Bearer topsecret" } })
      .info("redaction.checked");
    expect(lines[0]?.headers).toEqual({ Authorization: REDACTED });
  });

  it("ac7_redacts_grandchild_logger_bindings", () => {
    const { logger, lines } = capture();
    logger
      .child({ request_id: "01JF" })
      .child({ Cookie: "__Host-session=topsecret" })
      .info("redaction.checked");
    expect(lines[0]).toMatchObject({ request_id: "01JF", Cookie: REDACTED });
  });

  it("ac7_redaction_depth_is_bounded_and_deeper_values_are_dropped", () => {
    const nested: Record<string, unknown> = { token: "topsecret" };
    let value: Record<string, unknown> = nested;
    for (let depth = 0; depth < MAX_REDACTION_DEPTH + 2; depth += 1) {
      value = { level: value };
    }
    const { logger, lines } = capture();
    logger.info({ extra: value }, "redaction.checked");
    const serialised = JSON.stringify(lines);
    expect(serialised).not.toContain("topsecret");
    expect(serialised).toContain(TRUNCATED);
  });

  it("ac7_redaction_keeps_errors_and_non_plain_values", () => {
    const { logger, lines } = capture();
    logger.info(
      { at: new Date("2026-12-21T00:00:00.000Z"), extra: { rating: 3 } },
      "redaction.checked",
    );
    expect(lines[0]).toMatchObject({
      at: "2026-12-21T00:00:00.000Z",
      extra: { rating: 3 },
    });
  });

  it("ac7_redaction_does_not_mutate_the_logged_object", () => {
    const payload = { headers: { Authorization: "Bearer x" } };
    const { logger } = capture();
    logger.info(payload, "redaction.checked");
    expect(payload.headers.Authorization).toBe("Bearer x");
  });

  it("ac7_redaction_leaves_no_secret_in_the_serialised_line", () => {
    const { logger, lines } = capture();
    logger.info(
      {
        req: {
          headers: {
            authorization: "Bearer topsecret",
            cookie: "__Host-session=topsecret",
          },
        },
      },
      "redaction.checked",
    );
    expect(JSON.stringify(lines)).not.toContain("topsecret");
  });

  it("ac7_redacts_own_properties_of_an_error_under_err", () => {
    const { logger, lines } = capture();
    logger.error(
      {
        err: Object.assign(new Error("boom"), {
          headers: { authorization: "Bearer LEAK1" },
          token: "LEAK2",
        }),
      },
      "request.failed",
    );
    const serialised = JSON.stringify(lines);
    expect(serialised).not.toContain("LEAK1");
    expect(serialised).not.toContain("LEAK2");
    expect(lines[0]?.err).toMatchObject({
      type: "Error",
      message: "boom",
      headers: { authorization: REDACTED },
      token: REDACTED,
    });
    expect(String((lines[0]?.err as { stack?: string }).stack)).toContain(
      "Error: boom",
    );
  });

  it("ac7_redacts_a_top_level_error", () => {
    const { logger, lines } = capture();
    logger.error(
      Object.assign(new Error("boom"), { cookie: "__Host-session=LEAK3" }),
    );
    expect(JSON.stringify(lines)).not.toContain("LEAK3");
    expect(lines[0]?.err).toMatchObject({ message: "boom", cookie: REDACTED });
  });

  it("ac7_redacts_inside_an_error_cause", () => {
    const { logger, lines } = capture();
    const cause = Object.assign(new Error("inner"), {
      headers: { Authorization: "Bearer LEAK4" },
    });
    logger.error({ err: new Error("outer", { cause }) }, "request.failed");
    expect(JSON.stringify(lines)).not.toContain("LEAK4");
    expect(lines[0]?.err).toMatchObject({ message: "outer: inner" });
    expect(String((lines[0]?.err as { stack?: string }).stack)).toContain(
      "caused by: Error: inner",
    );
  });

  it("ac7_redacts_class_instances", () => {
    class Req {
      readonly method = "GET";
      readonly headers = { authorization: "Bearer LEAK5", accept: "*/*" };
    }
    const { logger, lines } = capture();
    logger.info({ req: new Req() }, "redaction.checked");
    expect(JSON.stringify(lines)).not.toContain("LEAK5");
    expect(lines[0]?.req).toEqual({
      method: "GET",
      headers: { authorization: REDACTED, accept: "*/*" },
    });
  });

  it("ac7_redacts_the_result_of_to_json", () => {
    const { logger, lines } = capture();
    const value = { toJSON: () => ({ token: "LEAK6", kept: 1 }) };
    logger.info({ extra: value }, "redaction.checked");
    expect(lines[0]?.extra).toEqual({ token: REDACTED, kept: 1 });
  });

  it("ac7_redacts_bindings_set_after_creation", () => {
    const { logger, lines } = capture();
    const child = logger.child({ request_id: "01JF" });
    child.setBindings({ cookie: "__Host-session=LEAK7" });
    child.info("redaction.checked");
    expect(JSON.stringify(lines)).not.toContain("LEAK7");
    expect(lines[0]).toMatchObject({ request_id: "01JF", cookie: REDACTED });
  });

  it("ac7_redacts_bindings_set_on_the_root_logger", () => {
    const { logger, lines } = capture();
    logger.setBindings({ authorization: "Bearer LEAK8" });
    logger.info("redaction.checked");
    expect(JSON.stringify(lines)).not.toContain("LEAK8");
  });

  it("ac7_a_self_cycle_is_marked_and_stays_bounded", () => {
    const node: Record<string, unknown> = {};
    for (let index = 0; index < 10; index += 1) {
      node[`edge${index}`] = node;
    }
    const { logger, lines } = capture();
    logger.info({ extra: node }, "redaction.checked");
    expect(lines[0]?.extra).toMatchObject({ edge0: CIRCULAR, edge9: CIRCULAR });
  });

  it("ac7_shared_non_cyclic_references_are_kept", () => {
    const shared = { rating: 3 };
    const { logger, lines } = capture();
    logger.info({ extra: { a: shared, b: shared } }, "redaction.checked");
    expect(lines[0]?.extra).toEqual({ a: { rating: 3 }, b: { rating: 3 } });
  });

  it("ac7_a_proto_key_is_kept_as_data", () => {
    const { logger, lines } = capture();
    logger.info(
      JSON.parse('{"extra":{"__proto__":{"rating":3}}}') as object,
      "redaction.checked",
    );
    expect(JSON.stringify(lines[0]?.extra)).toBe('{"__proto__":{"rating":3}}');
  });

  it("ac7_a_throwing_getter_does_not_break_the_log_call", () => {
    const extra = {
      kept: 1,
      get broken(): never {
        throw new Error("getter LEAK9");
      },
    };
    const { logger, lines } = capture();
    expect(() => logger.info({ extra }, "redaction.checked")).not.toThrow();
    expect(lines[0]?.extra).toEqual({ kept: 1, broken: UNREADABLE });
    expect(JSON.stringify(lines)).not.toContain("LEAK9");
  });

  it("ac7_a_throwing_to_json_does_not_break_the_log_call", () => {
    const extra = {
      toJSON(): never {
        throw new Error("toJSON LEAK10");
      },
    };
    const { logger, lines } = capture();
    expect(() => logger.info({ extra }, "redaction.checked")).not.toThrow();
    expect(lines[0]?.extra).toBe(UNREADABLE);
  });
});

function revokedProxy(): object {
  const { proxy, revoke } = Proxy.revocable({ token: "LEAK11" }, {});
  revoke();
  return proxy;
}

function throwingProxy(trap: keyof ProxyHandler<object>): object {
  return new Proxy(
    { token: "LEAK12" },
    {
      [trap]: (): never => {
        throw new Error("trap LEAK13");
      },
    },
  );
}

describe("AC11 hardened logger redaction from WP-004 r3", () => {
  it.each(["passWord", "passPhrase", "passWd", "pass_word"])(
    "ac11_names_split_inside_a_word_are_redacted %s",
    (key) => {
      const { logger, lines } = capture();
      logger.info({ [key]: "LEAK14" }, "redaction.checked");
      expect(lines[0]?.[key]).toBe(REDACTED);
    },
  );

  it.each(["pwd", "accessKey", "auth_key", "x-auth", "X-AUTH"])(
    "ac12_short_credential_names_are_redacted %s",
    (key) => {
      const { logger, lines } = capture();
      logger.info({ extra: { [key]: "LEAK18" } }, "redaction.checked");
      expect(lines[0]?.extra).toEqual({ [key]: REDACTED });
    },
  );

  it("ac11_logged_error_type_is_the_constructor_name", () => {
    class HttpError extends Error {}
    const { logger, lines } = capture();
    logger.error(
      { err: Object.assign(new HttpError("boom"), { type: "spoofed" }) },
      "request.failed",
    );
    expect(lines[0]?.err).toMatchObject({ type: "HttpError", message: "boom" });
  });

  it("ac11_logged_error_type_ignores_an_inherited_name_field", () => {
    class HttpError extends Error {
      override name = "HttpError";
    }
    class NotFoundError extends HttpError {}
    const { logger, lines } = capture();
    logger.error({ err: new NotFoundError("missing") }, "request.failed");
    logger.error(new NotFoundError("missing"));
    expect(lines.map((line) => line.err)).toMatchObject([
      { type: "NotFoundError", name: "HttpError" },
      { type: "NotFoundError", name: "HttpError" },
    ]);
  });

  it("ac11_logged_non_error_err_values_pass_through", () => {
    const { logger, lines } = capture();
    logger.error({ err: "plain text" }, "request.failed");
    logger.error({ err: null }, "request.failed");
    logger.error({ err: { message: "error-like" } }, "request.failed");
    expect(lines.map((line) => line.err)).toMatchObject([
      "plain text",
      null,
      { message: "error-like" },
    ]);
  });

  it("ac11_logged_aggregate_error_keeps_its_errors", () => {
    const { logger, lines } = capture();
    logger.error(
      new AggregateError(
        [Object.assign(new Error("inner"), { cookie: "LEAK15" })],
        "outer",
      ),
    );
    expect(JSON.stringify(lines)).not.toContain("LEAK15");
    expect(lines[0]).toMatchObject({
      event: "outer",
      err: {
        type: "AggregateError",
        aggregateErrors: [
          { type: "Error", message: "inner", cookie: REDACTED },
        ],
      },
    });
  });

  it("ac11_logged_non_error_cause_is_redacted", () => {
    const { logger, lines } = capture();
    logger.error(
      { err: new Error("outer", { cause: { token: "LEAK16", status: 502 } }) },
      "request.failed",
    );
    expect(JSON.stringify(lines)).not.toContain("LEAK16");
    expect(lines[0]?.err).toMatchObject({
      cause: { token: REDACTED, status: 502 },
    });
  });

  it.each([
    ["a revoked proxy", revokedProxy],
    ["a throwing ownKeys trap", () => throwingProxy("ownKeys")],
    ["a throwing get trap", () => throwingProxy("get")],
    ["a throwing getPrototypeOf trap", () => throwingProxy("getPrototypeOf")],
  ])(
    "ac11_proxy_traps_cannot_make_a_nested_log_call_throw %s",
    (_name, build) => {
      const { logger, lines } = capture();
      const extra = build();
      expect(() =>
        logger.info({ extra, rating: 3 }, "redaction.checked"),
      ).not.toThrow();
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatchObject({ event: "redaction.checked", rating: 3 });
      expect(JSON.stringify(lines)).not.toMatch(/LEAK1[123]/);
    },
  );

  it.each([
    ["a revoked proxy", revokedProxy],
    ["a throwing ownKeys trap", () => throwingProxy("ownKeys")],
    ["a throwing get trap", () => throwingProxy("get")],
    ["a throwing getPrototypeOf trap", () => throwingProxy("getPrototypeOf")],
    [
      "a throwing getOwnPropertyDescriptor trap",
      () => throwingProxy("getOwnPropertyDescriptor"),
    ],
  ])(
    "ac11_proxy_traps_cannot_make_a_top_level_log_call_throw %s",
    (_name, build) => {
      const { logger, lines } = capture();
      const payload = build();
      expect(() => logger.warn(payload, "redaction.checked")).not.toThrow();
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatchObject({
        level: "warn",
        service: "myjcard-web",
      });
      expect(typeof lines[0]?.ts).toBe("string");
      expect(JSON.stringify(lines)).not.toMatch(/LEAK1[123]/);
    },
  );

  it("ac11_a_failed_top_level_log_call_logs_the_redaction_failed_event", () => {
    const { logger, lines } = capture();
    logger.error(revokedProxy(), "redaction.checked");
    expect(lines[0]).toMatchObject({
      level: "error",
      event: REDACTION_FAILED_EVENT,
    });
  });

  it("ac11_a_throwing_top_level_getter_cannot_make_a_log_call_throw", () => {
    const payload = {
      get broken(): never {
        throw new Error("getter LEAK17");
      },
    };
    const { logger, lines } = capture();
    expect(() => logger.info(payload, "redaction.checked")).not.toThrow();
    expect(lines).toHaveLength(1);
    expect(JSON.stringify(lines)).not.toContain("LEAK17");
  });
});
