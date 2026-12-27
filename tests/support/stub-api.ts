import { vi } from "vitest";

import { forgetCsrfToken } from "@/lib/api/csrf";
import { setPageUser } from "@/lib/api/page-user";

import { answer, uuid, type FakeAnswer, type FakeState } from "./fake-api";

export type Sent = {
  method: string;
  path: string;
  ifMatch: string | null;
  body: unknown;
};

export function response({ status, body }: FakeAnswer): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
  });
}

export function stubApi(state: FakeState) {
  const sent: Sent[] = [];
  const control = { isOffline: false };
  const queries: { path: string; search: URLSearchParams }[] = [];
  forgetCsrfToken();
  setPageUser(uuid(999));
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url);
    const text = await request.text();
    const call = {
      method: request.method,
      path: url.pathname,
      ifMatch: request.headers.get("if-match"),
      body: text === "" ? undefined : (JSON.parse(text) as unknown),
    };
    if (control.isOffline) {
      throw new TypeError("offline");
    }
    sent.push(call);
    queries.push({ path: url.pathname, search: url.searchParams });
    return response(answer(state, { ...call, search: url.searchParams }));
  });
  const changes = () =>
    sent.filter(({ method }) => method !== "GET" && method !== "HEAD");
  const asked = (path: string) =>
    queries.findLast((query) => query.path === path)?.search;
  return { sent, changes, control, asked };
}
