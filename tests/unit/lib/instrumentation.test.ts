import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const registerOTel = vi.fn();
const error = vi.fn();

vi.mock("@vercel/otel", () => ({ registerOTel }));
vi.mock("@/lib/logger", () => ({ logger: { error } }));

const { onRequestError, register } = await import("@/instrumentation");

const failure = Object.assign(new Error("boom with note text 猫"), {
  digest: "1234567",
});
const request = {
  path: "/decks/0193?q=secret",
  method: "GET",
  headers: { cookie: "__Host-session=abc" },
};
const context = {
  routerKind: "App Router",
  routePath: "/decks/[id]",
  routeType: "render",
  renderSource: "react-server-components",
  revalidateReason: undefined,
} as const;

describe("AC8 instrumentation.ts", () => {
  beforeEach(() => {
    vi.stubEnv("MYJCARD_API_INTERNAL_URL", "http://api:8000");
    registerOTel.mockClear();
    error.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("ac8_registers_vercel_otel_when_the_sdk_is_enabled", async () => {
    vi.stubEnv("OTEL_SDK_DISABLED", "false");
    await register();
    expect(registerOTel).toHaveBeenCalledWith(
      expect.objectContaining({ serviceName: "myjcard-web" }),
    );
  });

  it("ac8_registers_vercel_otel_when_the_variable_is_unset", async () => {
    vi.stubEnv("OTEL_SDK_DISABLED", undefined);
    await register();
    expect(registerOTel).toHaveBeenCalledOnce();
  });

  it("ac8_register_fails_fast_on_an_invalid_log_level", async () => {
    vi.stubEnv("OTEL_SDK_DISABLED", "true");
    vi.stubEnv("LOG_LEVEL", "verbose");
    await expect(register()).rejects.toThrow(/LOG_LEVEL/);
  });

  it("ac8_register_validates_before_starting_otel", async () => {
    vi.stubEnv("OTEL_SDK_DISABLED", "false");
    vi.stubEnv("LOG_LEVEL", "verbose");
    await expect(register()).rejects.toThrow(/LOG_LEVEL/);
    expect(registerOTel).not.toHaveBeenCalled();
  });

  it("ac8_skips_otel_when_otel_sdk_disabled_is_true", async () => {
    vi.stubEnv("OTEL_SDK_DISABLED", "true");
    await register();
    expect(registerOTel).not.toHaveBeenCalled();
  });

  it("ac8_request_errors_are_logged_with_the_route_template", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    await onRequestError(failure, request, context);
    expect(error).toHaveBeenCalledWith(
      {
        http: { method: "GET", route: "/decks/[id]" },
        extra: { error: "Error", digest: "1234567", route_type: "render" },
      },
      "http.request_failed",
    );
  });

  it("ac8_request_error_log_has_no_url_message_or_headers", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    await onRequestError(failure, request, context);
    const logged = JSON.stringify(error.mock.calls);
    expect(logged).not.toContain("0193");
    expect(logged).not.toContain("猫");
    expect(logged).not.toContain("__Host-session");
  });

  it("ac8_errors_without_digest_are_logged_by_name", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    await onRequestError(new TypeError("no digest"), request, context);
    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({
        extra: { error: "TypeError", route_type: "render" },
      }),
      "http.request_failed",
    );
  });

  it("ac8_non_error_values_are_logged_by_type_only", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    await onRequestError("raw string thrown", request, context);
    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({
        extra: { error: "string", route_type: "render" },
      }),
      "http.request_failed",
    );
  });

  it("ac8_request_errors_outside_node_are_not_logged_with_pino", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    await onRequestError(failure, request, context);
    expect(error).not.toHaveBeenCalled();
  });
});
