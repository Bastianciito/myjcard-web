import { inspect } from "node:util";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/lib/api/client";
import { createLogger } from "@/lib/logger";

import { startApi, type ApiServer } from "./api-server";

const incoming = new Headers();

vi.mock("next/headers", () => ({ headers: () => Promise.resolve(incoming) }));

const NOTE_TEXT = "猫 is cat";

type UncheckedCall = (path: string, init?: unknown) => Promise<unknown>;

function uncheckedGet(): UncheckedCall {
  return apiClient().GET as UncheckedCall;
}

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
  vi.unstubAllGlobals();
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

  it.each([
    "\u00a0__Host-session=evil; __Host-session=good",
    "__Host-session=good; \u00a0__Host-session=evil",
    "__Host-session-old=evil; __Host-session=good",
    "__Host-session =evil;\t __Host-session=good",
  ])("wp010_only_the_exact_session_name_is_forwarded %j", async (cookie) => {
    incoming.set("cookie", cookie);
    await apiClient().GET("/api/v1/healthz");
    expect(api.requests[0]?.headers.cookie).toBe("__Host-session=good");
  });

  it.each([
    "\u00a0__Host-session=evil",
    "__Host-session=one; __Host-session=two",
    "__Host-session=same; __Host-session=same",
  ])("wp010_a_forged_or_repeated_session_is_not_sent %j", async (cookie) => {
    incoming.set("cookie", cookie);
    await apiClient().GET("/api/v1/healthz");
    expect(api.requests).toHaveLength(1);
    expect(api.requests[0]?.headers).not.toHaveProperty("cookie");
  });

  it.each([
    [undefined, undefined],
    ["__Host-session=one; __Host-session=two", undefined],
    ["__Host-session=good", "__Host-session=good"],
  ])(
    "wp010_a_cookie_set_by_the_caller_is_never_sent %j",
    async (received, sent) => {
      if (received !== undefined) {
        incoming.set("cookie", received);
      }
      await apiClient().GET("/api/v1/healthz", {
        headers: { Cookie: "__Host-session=caller; all=1" },
      });
      expect(api.requests[0]?.headers.cookie).toBe(sent);
    },
  );

  it("wp010_a_call_cannot_choose_its_origin_transport_or_redirects", async () => {
    incoming.set("cookie", "__Host-session=good");
    const other = await startApi();
    api.answerWith((_request, response) => {
      response.writeHead(307, { location: other.url }).end();
    });
    const fetch = vi.fn();
    const onRequest = vi.fn();
    await failureOf(
      uncheckedGet()("/api/v1/healthz", {
        baseUrl: other.url,
        fetch,
        Request: fetch,
        middleware: [{ onRequest }],
        redirect: "follow",
      }),
    );
    expect(api.requests).toHaveLength(1);
    expect(other.requests).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
    expect(onRequest).not.toHaveBeenCalled();
    await other.close();
  });

  it("wp010_a_path_that_leads_to_another_origin_is_refused", async () => {
    incoming.set("cookie", "__Host-session=good");
    vi.stubEnv("MYJCARD_API_INTERNAL_URL", api.url.slice(0, -1));
    const error = await failureOf(
      uncheckedGet()(`${api.url.slice(-1)}/api/v1/healthz`),
    );
    expect(error.name).toBe("ApiCallError");
    expect(error.message).toContain("leaves the API origin");
    expect(api.requests).toEqual([]);
  });

  it("wp010_the_types_refuse_the_options_that_the_client_fixes", () => {
    const { GET } = apiClient();
    const calls = [
      // @ts-expect-error the origin is fixed
      () => GET("/api/v1/healthz", { baseUrl: "http://other.test" }),
      // @ts-expect-error the transport is fixed
      () => GET("/api/v1/healthz", { fetch: globalThis.fetch }),
      // @ts-expect-error redirects are refused
      () => GET("/api/v1/healthz", { redirect: "follow" }),
      // @ts-expect-error streams are refused
      () => GET("/api/v1/healthz", { parseAs: "stream" }),
    ];
    expect(calls).toHaveLength(4);
  });

  it.each([".", "..", ["..", "a"], ["a", "."], [["a"], [".."]]])(
    "wp010_a_path_value_that_changes_the_path_is_refused %j",
    async (id) => {
      const error = await failureOf(
        uncheckedGet()("/api/v1/decks/{id}/stats", {
          params: { path: { id } },
        }),
      );
      expect(error.message).toBe(
        "GET /api/v1/decks/{id}/stats has a path value that changes the path",
      );
      expect(api.requests).toEqual([]);
    },
  );

  it.each([
    ["...", "..."],
    ["a..b", "a..b"],
    ["../x", "..%2Fx"],
    ["%2e%2e", "%252e%252e"],
    [["a", "b"], "a,b"],
    [7, "7"],
  ])("wp010_other_path_values_stay_one_segment %j", async (id, segment) => {
    await uncheckedGet()("/api/v1/decks/{id}/stats", {
      params: { path: { id } },
    });
    expect(api.requests[0]?.url).toBe(`/api/v1/decks/${segment}/stats`);
  });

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

  it("wp008_a_401_on_the_server_redirects_to_login", async () => {
    api.answerWith((_request, response) => {
      response.writeHead(401, { "content-type": "application/problem+json" });
      response.end('{"code":"unauthorized"}');
    });
    const failure = await failureOf(apiClient().GET("/api/v1/healthz"));
    expect(failure).toMatchObject({
      digest: "NEXT_REDIRECT;replace;/login;307;",
    });
  });

  it("wp008_the_server_never_keeps_a_csrf_token", async () => {
    const post = apiClient().POST as unknown as UncheckedCall;
    await post("/api/v1/decks", { headers: { "x-csrf-token": "caller" } });
    expect(api.requests.map(({ url }) => url)).toEqual(["/api/v1/decks"]);
    expect(api.requests[0]?.headers).not.toHaveProperty("x-csrf-token");
  });

  it.each([
    [204, {}],
    [200, {}],
    [200, { "content-length": "0" }],
    [202, { "transfer-encoding": "chunked" }],
  ])("wp010_an_empty_%d_has_no_data %j", async (status, headers) => {
    api.answerWith((_request, response) => {
      response.writeHead(status, headers).end();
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
  });
});

describe("WP-010 a failed call reveals no response text", () => {
  it("wp010_a_stream_is_refused_before_the_call", async () => {
    const error = await failureOf(
      uncheckedGet()("/api/v1/healthz", { parseAs: "stream" }),
    );
    expect(error.message).toBe(
      "GET /api/v1/healthz cannot be read as a stream",
    );
    expect(api.requests).toEqual([]);
  });

  it("wp010_a_502_page_is_no_error_value_when_text_is_expected", async () => {
    api.answerWith((_request, response) => {
      response.writeHead(502).end(`<html>${NOTE_TEXT}</html>`);
    });
    const error = await failureOf(
      apiClient().GET("/api/v1/healthz", { parseAs: "text" }),
    );
    expect(error.message).toBe(
      "GET /api/v1/healthz answered 502 with a body that is not JSON",
    );
    expect(everythingLogged(error)).not.toMatch(/猫|cat|html/);
  });

  it.each([
    ["a header", { headers: { "x-csrf-token": "cat\nis" } }],
    ["a header parameter", { params: { header: { "x-csrf": "cat\nis" } } }],
    ["a query", { params: { query: { q: [{ cat: "cat" }] } } }],
    ["a path value", { params: { path: { id: "cat\ud800" } } }],
    ["a body", { body: { cat: 1n } }],
  ])("wp010_a_call_that_cannot_be_built_hides_%s", async (_name, init) => {
    const error = await failureOf(uncheckedGet()("/api/v1/decks/{id}", init));
    expect(error.name).toBe("ApiCallError");
    expect(error.message).toBe("GET /api/v1/decks/{id} could not be built");
    expect(everythingLogged(error)).not.toContain("cat\\n");
    expect(everythingLogged(error)).not.toMatch(/\bcat\b/);
    expect(api.requests).toEqual([]);
  });

  it.each([
    [NOTE_TEXT, ""],
    [`ECONNREFUSED ${NOTE_TEXT}`, ""],
    [`${NOTE_TEXT} ECONNREFUSED`, ""],
    ["ECONNREFUSED\n", ""],
    ["econnrefused", ""],
    [7, ""],
    ["UND_ERR_SOCKET", ": UND_ERR_SOCKET"],
  ])("wp010_only_a_plain_error_code_is_kept %j", async (code, suffix) => {
    const cause = Object.assign(new Error("refused"), { code });
    vi.stubGlobal("fetch", () =>
      Promise.reject(new TypeError("fetch failed", { cause })),
    );
    const error = await failureOf(apiClient().GET("/api/v1/healthz"));
    expect(error.message).toBe(
      `GET /api/v1/healthz got no complete response${suffix}`,
    );
  });

  it("wp010_errors_of_next_headers_reach_next_unchanged", async () => {
    const bailout = Object.assign(new Error("dynamic"), { digest: "BAILOUT" });
    vi.spyOn(incoming, "get").mockImplementationOnce(() => {
      throw bailout;
    });
    await expect(apiClient().GET("/api/v1/healthz")).rejects.toBe(bailout);
  });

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
