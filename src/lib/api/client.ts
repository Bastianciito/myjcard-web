import createClient, { type Client, type Middleware } from "openapi-fetch";

import { errorsWithoutResponseText } from "@/lib/api/errors";
import type { paths } from "@/lib/api/schema";
import { apiInternalUrl } from "@/lib/env";

export type ApiClient = Client<paths>;

const SESSION_COOKIE = "__Host-session";

function sessionPair(cookieHeader: string | null): string | undefined {
  return cookieHeader
    ?.split(";")
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(`${SESSION_COOKIE}=`));
}

const forwardSession: Middleware = {
  async onRequest({ request }) {
    const { headers } = await import("next/headers");
    const session = sessionPair((await headers()).get("cookie"));
    if (session !== undefined) {
      request.headers.set("cookie", session);
    }
    return request;
  },
};

function serverClient(): ApiClient {
  const client = createClient<paths>({
    baseUrl: apiInternalUrl(process.env),
    redirect: "error",
  });
  client.use(errorsWithoutResponseText, forwardSession);
  return client;
}

function browserClient(): ApiClient {
  const client = createClient<paths>({ baseUrl: window.location.origin });
  client.use(errorsWithoutResponseText);
  return client;
}

export function apiClient(): ApiClient {
  return typeof window === "undefined" ? serverClient() : browserClient();
}
