import { describe, expect, it } from "vitest";

import {
  apiInternalUrl,
  deploymentEnv,
  logLevel,
  otelEnabled,
  validateServerEnv,
} from "@/lib/env";

describe("AC4 environment variables of §16.7", () => {
  it("ac4_api_internal_url_is_read_without_trailing_slash", () => {
    expect(
      apiInternalUrl({ MYJCARD_API_INTERNAL_URL: "http://127.0.0.1:8000/" }),
    ).toBe("http://127.0.0.1:8000");
  });

  it("ac4_api_internal_url_is_required", () => {
    expect(() => apiInternalUrl({})).toThrow(/MYJCARD_API_INTERNAL_URL/);
  });

  it.each(["not a url", "ftp://127.0.0.1:8000", "javascript:alert(1)"])(
    "ac4_api_internal_url_rejects %s",
    (value) => {
      expect(() => apiInternalUrl({ MYJCARD_API_INTERNAL_URL: value })).toThrow(
        /MYJCARD_API_INTERNAL_URL/,
      );
    },
  );

  it("ac4_api_internal_url_rejects_credentials", () => {
    expect(() =>
      apiInternalUrl({
        MYJCARD_API_INTERNAL_URL: "http://user:secret@127.0.0.1:8000",
      }),
    ).toThrow(/MYJCARD_API_INTERNAL_URL/);
  });

  it("ac4_api_internal_url_error_does_not_echo_the_value", () => {
    expect(() =>
      apiInternalUrl({
        MYJCARD_API_INTERNAL_URL: "http://user:secret@127.0.0.1:8000",
      }),
    ).not.toThrow(/secret/);
  });

  it("ac4_deployment_env_labels_logs", () => {
    expect(deploymentEnv({ MYJCARD_ENV: "prod" })).toBe("prod");
  });

  it("ac4_deployment_env_defaults_to_unknown", () => {
    expect(deploymentEnv({})).toBe("unknown");
  });

  it.each(["fatal", "error", "warn", "info", "debug", "trace", "silent"])(
    "ac4_log_level_accepts %s",
    (level) => {
      expect(logLevel({ LOG_LEVEL: level })).toBe(level);
    },
  );

  it("ac4_log_level_defaults_to_info", () => {
    expect(logLevel({})).toBe("info");
  });

  it("ac4_log_level_rejects_unknown_levels", () => {
    expect(() => logLevel({ LOG_LEVEL: "verbose" })).toThrow(/LOG_LEVEL/);
  });

  it.each(["", "   "])("ac4_blank_log_level_counts_as_unset %j", (level) => {
    expect(logLevel({ LOG_LEVEL: level })).toBe("info");
  });

  it.each([
    ["INFO", "info"],
    ["Debug", "debug"],
    [" warn ", "warn"],
  ])("ac4_log_level_ignores_case_and_spaces %j", (level, expected) => {
    expect(logLevel({ LOG_LEVEL: level })).toBe(expected);
  });

  it("ac4_blank_deployment_env_counts_as_unset", () => {
    expect(deploymentEnv({ MYJCARD_ENV: "  " })).toBe("unknown");
  });

  it.each([
    ["true", false],
    ["TRUE", false],
    [" True ", false],
    ["false", true],
    ["1", true],
    ["", true],
  ])("ac4_otel_sdk_disabled_%j_enables_otel_%s", (value, enabled) => {
    expect(otelEnabled({ OTEL_SDK_DISABLED: value })).toBe(enabled);
  });

  it("ac4_otel_is_enabled_when_unset", () => {
    expect(otelEnabled({})).toBe(true);
  });

  it.each([
    "http://127.0.0.1:8000?x=1",
    "http://127.0.0.1:8000/#frag",
    "http://127.0.0.1:8000/api",
    "http://127.0.0.1:8000/api/v1/",
    "http://127.0.0.1:8000/?",
    "http://127.0.0.1:8000#",
  ])("ac4_api_internal_url_must_be_an_origin %s", (value) => {
    expect(() => apiInternalUrl({ MYJCARD_API_INTERNAL_URL: value })).toThrow(
      /MYJCARD_API_INTERNAL_URL/,
    );
  });

  it("ac4_api_internal_url_accepts_https_and_a_root_slash", () => {
    expect(
      apiInternalUrl({ MYJCARD_API_INTERNAL_URL: "https://api:8000/" }),
    ).toBe("https://api:8000");
  });

  it("ac4_server_env_is_validated_eagerly", () => {
    const env = { MYJCARD_API_INTERNAL_URL: "http://api:8000" };
    expect(() => validateServerEnv({ ...env, LOG_LEVEL: "verbose" })).toThrow(
      /LOG_LEVEL/,
    );
    expect(() => validateServerEnv(env)).not.toThrow();
  });

  it.each([undefined, "", "api:8000", "http://api:8000/api"])(
    "wp008_the_api_address_is_validated_at_start %j",
    (value) => {
      expect(() =>
        validateServerEnv({ MYJCARD_API_INTERNAL_URL: value }),
      ).toThrow(/^MYJCARD_API_INTERNAL_URL must be/);
    },
  );
});
