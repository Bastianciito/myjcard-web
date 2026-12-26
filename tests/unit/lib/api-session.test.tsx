import { inspect } from "node:util";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/lib/api/client";
import { forgetCsrfToken } from "@/lib/api/csrf";
import { setPageUser } from "@/lib/api/page-user";

const replacePage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/navigation", () => ({ replacePage }));

const LOGIN = "/api/v1/auth/login";
const LOGOUT = "/api/v1/auth/logout";
const ME = "/api/v1/auth/me";

type Answer = (request: Request) => Response | Promise<Response>;
type Call = (path: string, init?: unknown) => Promise<{ response: Response }>;

let session: string;
let answer: Answer;
let requests: Request[];
let isExpired: boolean;
let user: string | undefined;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

function problem(status: number, code: string): Response {
  return json(status, { code, status, title: code, type: "about:blank" });
}

function checkToken(request: Request): Response {
  return request.headers.get("x-csrf-token") === `token-${session}`
    ? new Response(null, { status: 204 })
    : problem(403, "csrf_invalid");
}

function post(path = "/api/v1/decks", init: object = { body: { name: "a" } }) {
  return (apiClient().POST as unknown as Call)(path, init);
}

function paths(): string[] {
  return requests.map(
    ({ method, url }) => `${method} ${new URL(url).pathname}`,
  );
}

beforeEach(() => {
  forgetCsrfToken();
  replacePage.mockClear();
  session = "one";
  answer = checkToken;
  requests = [];
  isExpired = false;
  user = "ana";
  setPageUser("ana");
  vi.stubGlobal("fetch", async (request: Request) => {
    requests.push(request.clone() as Request);
    if (new URL(request.url).pathname !== ME) {
      return answer(request);
    }
    return isExpired
      ? problem(401, "unauthorized")
      : json(200, {
          user: { id: user, username: user },
          csrf_token: `token-${session}`,
        });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WP-008 the CSRF token lives in memory", () => {
  it("wp008_a_change_reads_the_token_once_and_keeps_it", async () => {
    expect((await post()).response.status).toBe(204);
    expect((await post()).response.status).toBe(204);
    expect(paths()).toEqual([
      `GET ${ME}`,
      "POST /api/v1/decks",
      "POST /api/v1/decks",
    ]);
    expect(requests[2]?.headers.get("x-csrf-token")).toBe("token-one");
  });

  it.each(["PUT", "PATCH", "DELETE"] as const)(
    "wp008_every_unsafe_method_carries_the_token %s",
    async (method) => {
      const call = apiClient()[method] as unknown as Call;
      expect((await call("/api/v1/decks")).response.status).toBe(204);
    },
  );

  it("wp008_a_read_and_the_login_carry_no_token", async () => {
    await post();
    answer = () => json(200, {});
    await apiClient().GET("/api/v1/healthz", {
      headers: { "X-CSRF-Token": "caller" },
    });
    await post(LOGIN);
    expect(paths()).toHaveLength(4);
    for (const request of requests.slice(2)) {
      expect(request.headers.has("x-csrf-token")).toBe(false);
    }
  });

  it("wp008_a_caller_cannot_choose_the_token", async () => {
    const headers = { "x-csrf-token": "caller" };
    expect((await post("/api/v1/decks", { headers })).response.status).toBe(
      204,
    );
  });

  it("wp008_the_token_is_nowhere_else", async () => {
    await post();
    expect(document.cookie).toBe("");
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
    answer = () => new Response("token-one", { status: 500 });
    const failure: unknown = await post().catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    expect(inspect(failure, { depth: null, showHidden: true })).not.toContain(
      "token-one",
    );
  });
});

describe("WP-008 a token of another session is renewed once", () => {
  it("wp008_a_second_tab_that_logged_in_again_keeps_working", async () => {
    await post();
    session = "two";
    requests = [];
    expect((await post()).response.status).toBe(204);
    expect(paths()).toEqual([
      "POST /api/v1/decks",
      `GET ${ME}`,
      "POST /api/v1/decks",
    ]);
    expect(await requests[2]?.json()).toEqual({ name: "a" });
    expect((await post()).response.status).toBe(204);
    expect(requests).toHaveLength(4);
  });

  it("wp008_a_token_that_is_always_refused_never_loops", async () => {
    answer = () => problem(403, "csrf_invalid");
    expect((await post()).response.status).toBe(403);
    expect(paths()).toEqual([
      `GET ${ME}`,
      "POST /api/v1/decks",
      `GET ${ME}`,
      "POST /api/v1/decks",
    ]);
    expect(replacePage).not.toHaveBeenCalled();
  });

  it("wp008_several_requests_at_once_share_one_read", async () => {
    await Promise.all([post(), post(), post()]);
    expect(paths().filter((path) => path === `GET ${ME}`)).toHaveLength(1);
    session = "two";
    requests = [];
    const results = await Promise.all([post(), post(), post()]);
    expect(results.map(({ response }) => response.status)).toEqual([
      204, 204, 204,
    ]);
    expect(paths().filter((path) => path === `GET ${ME}`)).toHaveLength(1);
    expect(requests).toHaveLength(7);
  });

  it("wp008_a_late_refusal_uses_the_token_already_renewed", async () => {
    await post();
    session = "two";
    requests = [];
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let isFirst = true;
    answer = async (request) => {
      if (isFirst) {
        isFirst = false;
        await held;
      }
      return checkToken(request);
    };
    const late = post();
    expect((await post()).response.status).toBe(204);
    release();
    expect((await late).response.status).toBe(204);
    expect(paths().filter((path) => path === `GET ${ME}`)).toHaveLength(1);
  });

  it.each([
    [403, "origin_rejected"],
    [403, "insufficient_scope"],
    [409, "csrf_invalid"],
    [422, "validation_error"],
  ])("wp008_any_other_refusal_is_not_repeated %d %s", async (status, code) => {
    answer = () => problem(status, code);
    const { response } = await post();
    expect(response.status).toBe(status);
    expect(requests).toHaveLength(2);
  });

  it("wp008_a_session_that_cannot_be_read_sends_nothing", async () => {
    vi.stubGlobal("fetch", async (request: Request) => {
      requests.push(request);
      return problem(503, "not_ready");
    });
    expect((await post()).response.status).toBe(503);
    expect(paths()).toEqual([`GET ${ME}`]);
  });

  it("wp008_a_failed_read_is_tried_again_by_the_next_call", async () => {
    const working = globalThis.fetch;
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
    await expect(post()).rejects.toThrow("got no complete response");
    vi.stubGlobal("fetch", working);
    expect((await post()).response.status).toBe(204);
  });
});

describe("WP-008 a session read that ends after the token was forgotten", () => {
  let releases: (() => void)[];

  const reads = () => paths().filter((path) => path === `GET ${ME}`).length;
  const tokens = () =>
    requests
      .filter(({ method }) => method === "POST")
      .map(({ headers }) => headers.get("x-csrf-token"));

  beforeEach(() => {
    releases = [];
    vi.stubGlobal("fetch", async (request: Request) => {
      requests.push(request);
      if (new URL(request.url).pathname !== ME) {
        return new Response(null, { status: 204 });
      }
      const access = json(200, {
        user: { id: "ana" },
        csrf_token: `token-${session}`,
      });
      await new Promise<void>((resolve) => releases.push(resolve));
      return access;
    });
  });

  it("wp008_its_token_serves_only_the_call_that_waited_for_it", async () => {
    const waiting = post();
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    forgetCsrfToken();
    session = "two";
    releases[0]?.();
    await waiting;
    const next = post();
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases[1]?.();
    await next;
    expect(tokens()).toEqual(["token-one", "token-two"]);
  });

  it("wp008_it_neither_serves_nor_ends_a_newer_read", async () => {
    const old = post();
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    forgetCsrfToken();
    session = "two";
    const second = post();
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases[0]?.();
    await old;
    const third = post();
    await new Promise((resolve) => setTimeout(resolve));
    expect(reads()).toBe(2);
    releases[1]?.();
    await Promise.all([second, third]);
    expect(tokens()).toEqual(["token-one", "token-two", "token-two"]);
  });
});

describe("WP-008 an expired session leads to the login", () => {
  it("wp008_a_401_forgets_the_token_and_replaces_the_page", async () => {
    await post();
    answer = () => problem(401, "unauthorized");
    isExpired = true;
    expect((await post(LOGOUT, {})).response.status).toBe(401);
    expect(replacePage.mock.calls).toEqual([["/login"]]);
    answer = checkToken;
    isExpired = false;
    requests = [];
    await post();
    expect(paths()[0]).toBe(`GET ${ME}`);
  });

  it("wp008_a_401_of_a_read_leads_to_the_login", async () => {
    answer = () => problem(401, "unauthorized");
    isExpired = true;
    await apiClient().GET("/api/v1/healthz");
    expect(replacePage.mock.calls).toEqual([["/login"]]);
  });

  it("wp008_a_401_while_the_token_is_read_sends_nothing_else", async () => {
    vi.stubGlobal("fetch", async (request: Request) => {
      requests.push(request);
      return problem(401, "unauthorized");
    });
    await post();
    expect(paths()).toEqual([`GET ${ME}`]);
    expect(replacePage.mock.calls).toEqual([["/login"]]);
  });

  it("wp008_wrong_credentials_are_no_expired_session", async () => {
    await post();
    answer = () => problem(401, "invalid_credentials");
    expect((await post(LOGIN)).response.status).toBe(401);
    expect(replacePage).not.toHaveBeenCalled();
    answer = checkToken;
    requests = [];
    await post();
    expect(paths()).toEqual(["POST /api/v1/decks"]);
  });
});

describe("WP-110 AC7 a 401 of a session that is still good", () => {
  it("wp110_ac7_checks_the_session_once_and_stays", async () => {
    await post();
    answer = () => problem(401, "unauthorized");
    requests = [];
    expect((await post()).response.status).toBe(401);
    expect(paths()).toEqual(["POST /api/v1/decks", `GET ${ME}`]);
    expect(replacePage).not.toHaveBeenCalled();
  });

  it("wp110_ac7_the_repeated_change_reads_the_new_token", async () => {
    await post();
    session = "two";
    answer = () => problem(401, "unauthorized");
    await post();
    answer = checkToken;
    requests = [];
    expect((await post()).response.status).toBe(204);
    expect(paths()).toEqual([`GET ${ME}`, "POST /api/v1/decks"]);
  });

  it.each([
    ["the session is gone", () => Promise.resolve(problem(401, "x"))],
    ["the check fails", () => Promise.resolve(problem(503, "not_ready"))],
    ["the check gets no answer", () => Promise.reject(new TypeError("off"))],
  ])("wp110_ac7_leaves_when %s", async (_name, check) => {
    vi.stubGlobal("fetch", async (request: Request) =>
      new URL(request.url).pathname === ME
        ? check()
        : problem(401, "unauthorized"),
    );
    await apiClient().GET("/api/v1/healthz");
    expect(replacePage.mock.calls).toEqual([["/login"]]);
  });
});

describe("WP-110 AC7 a 401 keeps the page only for its own user", () => {
  const unauthorized = () => problem(401, "unauthorized");
  const changes = () => paths().filter((path) => !path.endsWith(ME));
  const left = () => expect(replacePage).toHaveBeenCalledWith("/login");

  it("wp110_ac7_another_user_leads_to_the_login", async () => {
    await post();
    user = "berta";
    answer = unauthorized;
    requests = [];
    await post();
    expect(paths()).toEqual(["POST /api/v1/decks", `GET ${ME}`]);
    left();
  });

  it.each([
    ["the page has no user", () => setPageUser(undefined)],
    ["the answer has no user", () => (user = undefined)],
  ])(
    "wp110_ac7_an_unknown_user_leads_to_the_login when %s",
    async (_n, lose) => {
      lose();
      answer = unauthorized;
      await apiClient().GET("/api/v1/healthz");
      left();
    },
  );

  it("wp110_ac7_a_token_of_another_user_is_never_used_to_send_again", async () => {
    await post();
    user = "berta";
    session = "two";
    requests = [];
    expect((await post()).response.status).toBe(401);
    expect(paths()).toEqual(["POST /api/v1/decks", `GET ${ME}`]);
    left();
  });

  it("wp110_ac7_nothing_is_sent_for_another_user_without_a_token", async () => {
    user = "berta";
    expect((await post()).response.status).toBe(401);
    expect(changes()).toEqual([]);
    left();
    requests = [];
    await post();
    expect(changes()).toEqual([]);
  });
});
