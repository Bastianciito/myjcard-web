import { afterEach, describe, expect, it, vi } from "vitest";

import {
  REDACTED,
  REDACTION_FAILED_EVENT,
  SENSITIVE_KEYS,
  SENSITIVE_KEY_PARTS,
  UNREADABLE,
  isSensitiveKey,
  redactFields,
  redactLine,
} from "@/lib/redact";
import { SERVICE_NAME } from "@/lib/service";

describe("AC7 redaction helpers", () => {
  it("ac7_redact_line_redacts_a_serialised_log_line", () => {
    expect(redactLine('{"event":"x","Cookie":"a","n":1}\n')).toBe(
      `{"event":"x","Cookie":"${REDACTED}","n":1}\n`,
    );
  });

  it("ac7_redact_line_never_passes_through_an_unparseable_line", () => {
    const line = redactLine("token=LEAK not json\n");
    expect(line).not.toContain("LEAK");
    expect(JSON.parse(line)).toMatchObject({ event: REDACTION_FAILED_EVENT });
  });

  it("ac7_redact_fields_wraps_a_non_object_result", () => {
    expect(redactFields({ toJSON: () => "plain" })).toEqual({ value: "plain" });
  });

  it("ac7_error_with_unreadable_message_is_still_logged", () => {
    const error = new Error("boom");
    Object.defineProperty(error, "message", {
      get(): never {
        throw new Error("nope");
      },
    });
    expect(redactFields({ err: error }).err).toMatchObject({
      type: "Error",
      message: UNREADABLE,
    });
  });

  it.each(["study_session_id", "tokens_used", "session_count"])(
    "ac7_over_redaction_is_accepted_as_fail_safe %s",
    (key) => {
      expect(isSensitiveKey(key)).toBe(true);
    },
  );

  it.each([
    "rating",
    "interval_days",
    "path",
    "route",
    "status",
    "note_id",
    "authored_by",
  ])("ac7_ordinary_keys_are_kept %s", (key) => {
    expect(isSensitiveKey(key)).toBe(false);
  });
});

function revokedProxy(): object {
  const { proxy, revoke } = Proxy.revocable({ token: "LEAK" }, {});
  revoke();
  return proxy;
}

function throwingTrap(trap: keyof ProxyHandler<object>, target: object = {}) {
  return new Proxy(target, {
    [trap]: (): never => {
      throw new Error("trap LEAK");
    },
  });
}

describe("AC11 hardened redaction from WP-004 r3", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    "passWord",
    "passPhrase",
    "passWd",
    "pass_word",
    "pass_phrase",
    "pass-word",
    "PASS_WORD",
    "userPassWord",
    "api-key",
    "private-Key",
    "csrf_Token",
    "note-fields",
  ])("ac11_names_split_inside_a_word_match %s", (key) => {
    expect(isSensitiveKey(key)).toBe(true);
  });

  it.each([
    "pwd",
    "userPwd",
    "user_pwd",
    "user-pwd",
    "PWD",
    "accessKey",
    "access_key",
    "access-key",
    "ACCESS_KEY",
    "authKey",
    "auth_key",
    "auth-key",
    "AUTH_KEY",
    "xAuth",
    "x_auth",
    "x-auth",
    "X-AUTH",
  ])("ac12_short_credential_names_match %s", (key) => {
    expect(isSensitiveKey(key)).toBe(true);
  });

  it.each(["inputValue", "input_value", "input-value", "INPUT_VALUE"])(
    "ac12_validation_input_names_match %s",
    (key) => {
      expect(isSensitiveKey(key)).toBe(true);
    },
  );

  it.each([
    "access.key",
    "access key",
    "x auth",
    "x.auth",
    "X:Auth",
    "private/key",
    "api\u00a0key",
    "note.fields",
    "p.a.t",
    "$pwd",
    "pass\u200bword",
  ])("r2_names_match_without_their_non_alphanumeric_characters %j", (key) => {
    expect(isSensitiveKey(key)).toBe(true);
    expect(redactFields({ [key]: "LEAK" })).toEqual({ [key]: REDACTED });
  });

  it.each(["note.id", "http.route", "pat\u00e9", "a\u00f1o.auth", "..."])(
    "r2_names_keep_their_letters_when_compared %j",
    (key) => {
      expect(isSensitiveKey(key)).toBe(false);
    },
  );

  it("ac12_sensitive_name_set_matches_the_api_exactly", () => {
    expect([...SENSITIVE_KEYS].sort()).toEqual(
      ["pat", "auth", "sid", "fields", "notefields"].sort(),
    );
    expect([...SENSITIVE_KEY_PARTS].sort()).toEqual(
      [
        "authorization",
        "cookie",
        "password",
        "passwd",
        "pwd",
        "passphrase",
        "secret",
        "token",
        "apikey",
        "accesskey",
        "authkey",
        "xauth",
        "session",
        "credential",
        "privatekey",
        "csrf",
        "bearer",
        "jwt",
        "inputvalue",
      ].sort(),
    );
  });

  it("ac12_short_credential_names_are_redacted_in_a_line", () => {
    expect(
      JSON.parse(
        redactLine(
          '{"pwd":"LEAK","accessKey":"LEAK","auth_key":"LEAK","X-Auth":"LEAK","n":1}',
        ),
      ),
    ).toEqual({
      pwd: REDACTED,
      accessKey: REDACTED,
      auth_key: REDACTED,
      "X-Auth": REDACTED,
      n: 1,
    });
  });

  it.each(["passed", "pass_count", "word", "authored_by", "note_id"])(
    "ac11_names_without_a_sensitive_part_are_kept %s",
    (key) => {
      expect(isSensitiveKey(key)).toBe(false);
    },
  );

  it("ac11_names_split_inside_a_word_are_redacted_in_a_line", () => {
    expect(
      JSON.parse(redactLine('{"passWord":"LEAK","pass_word":"LEAK","n":1}')),
    ).toEqual({ passWord: REDACTED, pass_word: REDACTED, n: 1 });
  });

  it("ac11_error_type_is_the_constructor_name", () => {
    class HttpError extends Error {}
    expect(redactFields({ err: new HttpError("boom") }).err).toMatchObject({
      type: "HttpError",
      message: "boom",
    });
  });

  it("ac11_error_type_is_set_after_own_props", () => {
    class HttpError extends Error {}
    const error = Object.assign(new HttpError("boom"), { type: "spoofed" });
    expect(redactFields({ err: error }).err).toMatchObject({
      type: "HttpError",
    });
  });

  it("ac11_error_type_falls_back_to_the_name_without_a_constructor", () => {
    const error = Object.assign(new Error("boom"), { name: "Named" });
    Object.defineProperty(error, "constructor", { value: "not a function" });
    expect(redactFields({ err: error }).err).toMatchObject({ type: "Named" });
  });

  it("ac11_aggregate_error_keeps_its_errors_redacted", () => {
    const inner = Object.assign(new TypeError("inner"), { token: "LEAK" });
    const error = new AggregateError([inner, "plain"], "outer");
    const result = redactFields({ err: error });
    expect(result.err).toMatchObject({
      type: "AggregateError",
      message: "outer",
      aggregateErrors: [
        { type: "TypeError", message: "inner", token: REDACTED },
        "plain",
      ],
    });
    expect(JSON.stringify(result)).not.toContain("LEAK");
  });

  it("ac11_error_errors_are_kept_only_when_they_are_an_array", () => {
    const error = Object.assign(new Error("boom"), { errors: "one" });
    const result = redactFields({ err: error }).err;
    expect(result).toMatchObject({ errors: "one" });
    expect(result).not.toHaveProperty("aggregateErrors");
  });

  it("ac11_aggregate_errors_follow_the_pino_key", () => {
    const error = Object.assign(new Error("boom"), { errors: [1] });
    expect(redactFields({ err: error }).err).toMatchObject({
      errors: [1],
      aggregateErrors: [1],
    });
  });

  it("ac11_a_non_error_cause_is_redacted", () => {
    const error = new Error("outer", {
      cause: { token: "LEAK", headers: { Cookie: "LEAK" }, status: 502 },
    });
    const result = redactFields({ err: error });
    expect(result.err).toMatchObject({
      cause: { token: REDACTED, headers: { Cookie: REDACTED }, status: 502 },
    });
    expect(JSON.stringify(result)).not.toContain("LEAK");
  });

  it("ac11_a_primitive_cause_is_kept", () => {
    expect(
      redactFields({ err: new Error("outer", { cause: "timeout" }) }).err,
    ).toMatchObject({ cause: "timeout" });
  });

  it("ac11_fallback_line_carries_level_ts_and_service", () => {
    vi.useFakeTimers({ now: new Date("2026-12-22T10:00:00.000Z") });
    const line = redactLine("token=LEAK not json\n");
    expect(line.endsWith("\n")).toBe(true);
    expect(JSON.parse(line)).toEqual({
      ts: "2026-12-22T10:00:00.000Z",
      level: "error",
      service: SERVICE_NAME,
      event: REDACTION_FAILED_EVENT,
    });
  });

  it.each([
    ["a revoked proxy", revokedProxy],
    ["a throwing ownKeys trap", () => throwingTrap("ownKeys")],
    ["a throwing getPrototypeOf trap", () => throwingTrap("getPrototypeOf")],
    ["a throwing get trap", () => throwingTrap("get", { token: "LEAK" })],
    [
      "a throwing getOwnPropertyDescriptor trap",
      () => throwingTrap("getOwnPropertyDescriptor", { kept: 1 }),
    ],
    ["a throwing get trap on an array", () => throwingTrap("get", [1, 2])],
    ["a throwing has trap on an error", () => throwingTrap("has", new Error())],
  ])("ac11_proxy_traps_cannot_make_redaction_throw %s", (_name, build) => {
    let result: Record<string, unknown> = {};
    expect(() => {
      result = redactFields({ extra: build(), kept: 1 });
    }).not.toThrow();
    expect(result.kept).toBe(1);
    expect(JSON.stringify(result)).not.toContain("LEAK");
  });

  it("ac11_a_revoked_proxy_is_unreadable", () => {
    expect(redactFields({ extra: revokedProxy() }).extra).toBe(UNREADABLE);
  });

  it("ac11_a_top_level_revoked_proxy_is_unreadable", () => {
    expect(redactFields(revokedProxy())).toEqual({ value: UNREADABLE });
  });
});
