import { Writable } from "node:stream";

import { trace } from "@opentelemetry/api";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Env } from "@/lib/env";
import {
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
});
