import type { Middleware } from "openapi-fetch";

const SESSION_PREFIX = "__Host-session=";
const LEADING_COOKIE_SPACE = /^[ \t]+/;

function sessionPair(cookieHeader: string | null): string | undefined {
  const pairs = (cookieHeader ?? "")
    .split(";")
    .map((pair) => pair.replace(LEADING_COOKIE_SPACE, ""))
    .filter((pair) => pair.startsWith(SESSION_PREFIX));
  return pairs.length === 1 ? pairs[0] : undefined;
}

export const forwardSession: Middleware = {
  async onRequest({ request }) {
    const { headers } = await import("next/headers");
    const session = sessionPair((await headers()).get("cookie"));
    request.headers.delete("cookie");
    if (session !== undefined) {
      request.headers.set("cookie", session);
    }
    return request;
  },
};
