import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { currentUser } from "@/lib/auth";

import { startApi, type ApiServer } from "./api-server";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: "__Host-session=abc" }),
}));

let api: ApiServer;

function answer(status: number, body: object) {
  api.answerWith((_request, response) => {
    response.writeHead(status).end(JSON.stringify(body));
  });
}

beforeEach(async () => {
  api = await startApi();
  vi.stubEnv("MYJCARD_API_INTERNAL_URL", api.url);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await api.close();
});

describe("WP-008 the server asks the API who is logged in", () => {
  it("wp008_it_gives_the_name_and_nothing_else", async () => {
    answer(200, {
      user: { id: "1", username: "ana", timezone: "LEAK" },
      scopes: [],
      csrf_token: "LEAK",
    });
    expect(await currentUser()).toEqual({ id: "1", username: "ana" });
    expect(api.requests[0]).toMatchObject({
      url: "/api/v1/auth/me",
      headers: { cookie: "__Host-session=abc" },
    });
  });

  it("wp008_an_expired_session_goes_to_login", async () => {
    answer(401, { code: "unauthorized" });
    await expect(currentUser()).rejects.toMatchObject({
      digest: "NEXT_REDIRECT;replace;/login;307;",
    });
  });

  it("wp008_another_failure_names_only_the_status", async () => {
    answer(503, { detail: "LEAK" });
    await expect(currentUser()).rejects.toThrow(
      /^the session could not be read: 503$/,
    );
  });
});
