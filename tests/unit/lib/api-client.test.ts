import { inspect } from "node:util";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/lib/api/client";
import { createLogger } from "@/lib/logger";

import { startApi, type ApiServer } from "./api-server";

const incoming = new Headers();

vi.mock("next/headers", () => ({ headers: () => Promise.resolve(incoming) }));

const NOTE_TEXT = "猫 is cat";

async function failureOf(call: Promise<unknown>): Promise<Error> {
  const outcome = await call.then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(outcome).toBeInstanceOf(Error);
  return outcome as Error;
}

function everythingLogged(error: unknown): string {
  const lines: string[] = [];
  const logger = createLogger({
    env: {},
    destination: { write: (line) => void lines.push(line) },
  });
  logger.error({ err: error }, "api.call_failed");
  return `${lines.join("")}${inspect(error, { depth: null, showHidden: true })}`;
}

let api: ApiServer;

beforeEach(async () => {
  api = await startApi();
  vi.stubEnv("MYJCARD_API_INTERNAL_URL", api.url);
});

afterEach(async () => {
  incoming.delete("cookie");
  vi.unstubAllEnvs();
  await api.close();
});

describe("WP-010 one openapi-fetch client on the server", () => {
  it("wp010_server_calls_the_contract_path_and_never_api_api_v1", async () => {
    const { data, response } = await apiClient().GET("/api/v1/healthz");
    expect(response.status).toBe(200);
    expect(data).toEqual({ status: "ok" });
    expect(api.requests.map(({ url }) => url)).toEqual(["/api/v1/healthz"]);
  });

  it("wp010_server_without_an_api_origin_fails_loudly", () => {
    vi.stubEnv("MYJCARD_API_INTERNAL_URL", undefined);
    expect(() => apiClient()).toThrow(/MYJCARD_API_INTERNAL_URL/);
  });

  it("wp010_server_forwards_only_the_session_cookie_unchanged", async () => {
    incoming.set("cookie", "theme=dark; __Host-session=a%2Bb=c==; other=1");
    await apiClient().GET("/api/v1/healthz");
    expect(api.requests[0]?.headers.cookie).toBe("__Host-session=a%2Bb=c==");
  });

  it.each([undefined, "theme=dark; x__Host-session=abc"])(
    "wp010_server_sends_no_cookie_without_a_session %j",
    async (cookie) => {
      if (cookie !== undefined) {
        incoming.set("cookie", cookie);
      }
      await apiClient().GET("/api/v1/healthz");
      expect(api.requests[0]?.headers).not.toHaveProperty("cookie");
    },
  );

  it("wp010_server_follows_no_redirect_out_of_the_api", async () => {
    const other = await startApi();
    api.answerWith((_request, response) => {
      response.writeHead(307, { location: `${other.url}/?q=cat` });
      response.end();
    });
    await failureOf(apiClient().GET("/api/v1/healthz"));
    expect(other.requests).toEqual([]);
    await other.close();
  });

  it("wp010_a_problem_is_returned_as_the_error", async () => {
    const problem = { title: "Not ready", status: 503, code: "not_ready" };
    api.answerWith((_request, response) => {
      response.writeHead(503, { "content-type": "application/problem+json" });
      response.end(JSON.stringify(problem));
    });
    const { data, error, response } = await apiClient().GET("/api/v1/readyz");
    expect(data).toBeUndefined();
    expect(error).toEqual(problem);
    expect(response.status).toBe(503);
    expect(response.headers.get("content-type")).toBe(
      "application/problem+json",
    );
  });

  it("wp010_an_empty_success_has_no_data", async () => {
    api.answerWith((_request, response) => {
      response.writeHead(204).end();
    });
    const { data, error } = await apiClient().GET("/api/v1/healthz");
    expect([data, error]).toEqual([undefined, undefined]);
  });

  it("wp010_other_formats_are_not_parsed_as_json", async () => {
    api.answerWith((_request, response) => {
      response.end("plain");
    });
    const text = await apiClient().GET("/api/v1/healthz", { parseAs: "text" });
    expect(text.data).toBe("plain");
    const stream = await apiClient().GET("/api/v1/healthz", {
      parseAs: "stream",
    });
    expect(await new Response(stream.data).text()).toBe("plain");
  });
});

describe("WP-010 a failed call reveals no response text", () => {
  it.each([
    [200, NOTE_TEXT],
    [200, `{"front":"${NOTE_TEXT}`],
    [502, `<html>${NOTE_TEXT}</html>`],
    [500, ""],
  ])("wp010_a_%d_body_that_is_not_json %j", async (status, body) => {
    api.answerWith((_request, response) => {
      response.writeHead(status).end(body);
    });
    const error = await failureOf(apiClient().GET("/api/v1/healthz"));
    expect(error.message).toBe(
      `GET /api/v1/healthz answered ${status} with a body that is not JSON`,
    );
    expect(error.name).toBe("ApiCallError");
    expect(everythingLogged(error)).not.toMatch(/猫|cat|html/);
  });

  it("wp010_a_response_that_is_not_http", async () => {
    api.answerWith((_request, response) => {
      response.socket?.end(`HTTP/1.1 200 OK\r\n${NOTE_TEXT}\r\n\r\n`);
    });
    const error = await failureOf(apiClient().GET("/api/v1/healthz"));
    expect(error.message).toBe("GET /api/v1/healthz got no complete response");
    expect(everythingLogged(error)).not.toMatch(/猫|cat/);
  });

  it.each(["json", "text"] as const)(
    "wp010_a_%s_body_that_breaks_halfway",
    async (parseAs) => {
      api.answerWith((_request, response) => {
        response.write(`"${NOTE_TEXT}`, () => {
          response.socket?.end(`${NOTE_TEXT}\r\n${NOTE_TEXT}`);
        });
      });
      const error = await failureOf(
        apiClient().GET("/api/v1/healthz", { parseAs }),
      );
      expect(error.message).toMatch(
        /^GET \/api\/v1\/healthz got no complete response/,
      );
      expect(everythingLogged(error)).not.toMatch(/猫|cat/);
    },
  );

  it("wp010_an_unreachable_api_keeps_its_error_code", async () => {
    await api.close();
    const error = await failureOf(apiClient().GET("/api/v1/healthz"));
    expect(error.message).toBe(
      "GET /api/v1/healthz got no complete response: ECONNREFUSED",
    );
    api = await startApi();
  });

  it("wp010_a_cancelled_call_rejects_with_the_reason_of_the_caller", async () => {
    const reason = new Error("left the page");
    const call = apiClient().GET("/api/v1/healthz", {
      signal: AbortSignal.abort(reason),
    });
    await expect(call).rejects.toBe(reason);
  });

  it("wp010_a_call_cancelled_during_the_body_rejects_with_that_reason", async () => {
    const reason = new Error("left the page");
    const controller = new AbortController();
    api.answerWith((_request, response) => {
      response.write('{"status"', () => {
        setTimeout(() => controller.abort(reason), 20);
      });
    });
    const call = apiClient().GET("/api/v1/healthz", {
      signal: controller.signal,
    });
    await expect(call).rejects.toBe(reason);
  });
});
