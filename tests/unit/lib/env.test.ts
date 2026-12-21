import { describe, expect, it } from "vitest";

import {
  apiInternalUrl,
  deploymentEnv,
  logLevel,
  otelEnabled,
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

  it("ac4_otel_is_disabled_only_by_the_literal_true", () => {
    expect(otelEnabled({ OTEL_SDK_DISABLED: "true" })).toBe(false);
    expect(otelEnabled({ OTEL_SDK_DISABLED: "false" })).toBe(true);
    expect(otelEnabled({})).toBe(true);
  });
});
