import type { Middleware } from "openapi-fetch";

import { sessionPair } from "@/lib/session-cookie";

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
