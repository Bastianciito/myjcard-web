import { afterEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/lib/api/client";

vi.mock("next/headers", () => {
  throw new Error("next/headers reached the browser");
});

function stubFetch(body: string) {
  const fetch = vi.fn<(request: Request) => Promise<Response>>(() =>
    Promise.resolve(new Response(body)),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("WP-010 one openapi-fetch client in the browser", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("wp010_browser_calls_its_own_origin_and_never_api_api_v1", async () => {
    vi.stubEnv("MYJCARD_API_INTERNAL_URL", "http://api:8000");
    const fetch = stubFetch('{"status":"ok"}');
    const { data } = await apiClient().GET("/api/v1/healthz");
    expect(data).toEqual({ status: "ok" });
    expect(fetch.mock.calls.map(([request]) => request.url)).toEqual([
      `${window.location.origin}/api/v1/healthz`,
    ]);
  });

  it("wp010_browser_refuses_redirects_and_other_origins", async () => {
    const fetch = stubFetch('{"status":"ok"}');
    await apiClient().GET("/api/v1/healthz");
    expect(fetch.mock.calls[0]?.[0].redirect).toBe("error");
    await expect(
      apiClient().GET("0/api/v1/healthz" as "/api/v1/healthz"),
    ).rejects.toThrow("leaves the API origin");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("wp010_browser_errors_hold_no_response_text", async () => {
    stubFetch("猫 is cat");
    await expect(apiClient().GET("/api/v1/healthz")).rejects.toThrow(
      /^GET \/api\/v1\/healthz answered 200 with a body that is not JSON$/,
    );
  });
});
