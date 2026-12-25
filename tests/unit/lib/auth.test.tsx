import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { forgetCsrfToken } from "@/lib/api/csrf";
import { logIn, logOut } from "@/lib/auth";

const replacePage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/navigation", () => ({ replacePage }));

const CREDENTIALS = { username: "ana", password: "una contraseña larga" };

let requests: Request[];

function answerWith(...answers: Response[]) {
  vi.stubGlobal("fetch", async (request: Request) => {
    requests.push(request);
    return answers.shift() ?? Promise.reject(new TypeError("offline"));
  });
}

function problem(status: number, code: string, headers?: HeadersInit) {
  return new Response(JSON.stringify({ code, status, title: code }), {
    status,
    headers,
  });
}

const access = () =>
  new Response(JSON.stringify({ user: {}, scopes: [], csrf_token: "t" }));

beforeEach(() => {
  requests = [];
  forgetCsrfToken();
  replacePage.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WP-008 the login call", () => {
  it("wp008_the_credentials_travel_as_json_in_the_body", async () => {
    answerWith(access());
    expect(await logIn(CREDENTIALS)).toBe("accepted");
    const [request] = requests;
    expect(request?.url).toBe(`${window.location.origin}/api/v1/auth/login`);
    expect(request?.method).toBe("POST");
    expect(request?.headers.get("content-type")).toBe("application/json");
    expect(await request?.json()).toEqual(CREDENTIALS);
  });

  it.each([
    [401, "invalid_credentials", "wrong_credentials"],
    [403, "origin_rejected", "rejected_origin"],
    [413, "content_too_large", "invalid_input"],
    [422, "validation_error", "invalid_input"],
    [500, "internal_error", "unavailable"],
    [503, "not_ready", "unavailable"],
  ])(
    "wp008_each_refusal_has_its_outcome %d %s",
    async (status, code, outcome) => {
      answerWith(problem(status, code));
      expect(await logIn(CREDENTIALS)).toBe(outcome);
      expect(requests).toHaveLength(1);
      expect(replacePage).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["60", 60],
    ["1", 1],
    ["999999", 999999],
    ["0", undefined],
    ["1000000", undefined],
    ["60, 120", undefined],
    ["x60", undefined],
    ["1.5", undefined],
    ["Wed, 21 Oct 2026 07:28:00 GMT", undefined],
    ["-5", undefined],
    [undefined, undefined],
  ])("wp008_a_429_tells_how_long_to_wait %j", async (header, seconds) => {
    answerWith(
      problem(
        429,
        "rate_limited",
        header === undefined ? {} : { "Retry-After": header },
      ),
    );
    expect(await logIn(CREDENTIALS)).toEqual({ retryAfterSeconds: seconds });
  });

  it("wp008_a_lost_connection_or_a_page_of_a_proxy_is_unavailable", async () => {
    answerWith(new Response("<html>", { status: 502 }));
    expect(await logIn(CREDENTIALS)).toBe("unavailable");
    expect(await logIn(CREDENTIALS)).toBe("unavailable");
  });
});

describe("WP-008 the logout call", () => {
  it("wp008_logout_sends_the_token_and_no_body", async () => {
    answerWith(access(), new Response(null, { status: 204 }));
    expect(await logOut()).toBe("done");
    expect(requests[1]?.url).toMatch(/\/api\/v1\/auth\/logout$/);
    expect(requests[1]?.headers.get("x-csrf-token")).toBe("t");
    expect(await requests[1]?.text()).toBe("");
  });

  it("wp008_a_204_whose_body_is_an_empty_stream_is_a_logout", async () => {
    const asInChrome = new Response(null, { status: 204 });
    Object.defineProperty(asInChrome, "body", { value: new ReadableStream() });
    answerWith(access(), asInChrome);
    expect(await logOut()).toBe("done");
  });

  it("wp008_a_session_that_had_expired_is_logged_out", async () => {
    answerWith(problem(401, "unauthorized"));
    expect(await logOut()).toBe("done");
  });

  it("wp008_a_failed_logout_is_reported", async () => {
    answerWith(
      access(),
      problem(403, "origin_rejected"),
      problem(500, "internal_error"),
    );
    expect(await logOut()).toBe("refused");
    expect(await logOut()).toBe("unavailable");
    expect(await logOut()).toBe("unavailable");
  });
});
