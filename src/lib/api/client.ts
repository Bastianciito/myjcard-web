import createClient, {
  defaultPathSerializer,
  type Client,
  type ClientPathsWithMethod,
  type FetchResponse,
  type MaybeOptionalInit,
  type Middleware,
  type ParseAs,
} from "openapi-fetch";

import {
  ApiCallError,
  errorsWithoutResponseText,
  type Call,
} from "@/lib/api/errors";
import type { paths } from "@/lib/api/schema";
import { forwardSession } from "@/lib/api/session";
import { apiInternalUrl } from "@/lib/env";

type HttpMethod = "get" | "post" | "put" | "patch" | "delete";
type MediaType = `${string}/${string}`;

type FixedOptions = {
  baseUrl?: never;
  fetch?: never;
  middleware?: never;
  pathSerializer?: never;
  redirect?: never;
  parseAs?: Exclude<ParseAs, "stream">;
};

type OptionalWhenEmpty<Init> =
  Record<never, never> extends Init ? [init?: Init] : [init: Init];

type ApiMethod<Method extends HttpMethod> = <
  Path extends ClientPathsWithMethod<Client<paths>, Method>,
  Init extends NonNullable<MaybeOptionalInit<paths[Path], Method>> &
    FixedOptions,
>(
  path: Path,
  ...init: OptionalWhenEmpty<Init>
) => Promise<
  FetchResponse<
    paths[Path][Method] & Record<string | number, unknown>,
    Init,
    MediaType
  >
>;

export type ApiClient = {
  [Method in HttpMethod as Uppercase<Method>]: ApiMethod<Method>;
};

type Destination = { origin: string; middleware: Middleware[] };

type UncheckedInit = { parseAs?: unknown } & Record<string, unknown>;

type UncheckedRequest = (
  method: string,
  path: string,
  init: Record<string, unknown>,
) => Promise<unknown>;

function destination(): Destination {
  return typeof window === "undefined"
    ? { origin: apiInternalUrl(process.env), middleware: [forwardSession] }
    : { origin: window.location.origin, middleware: [] };
}

function onlyToOrigin(origin: string, call: Call): Middleware {
  return {
    onRequest({ request }) {
      if (new URL(request.url).origin !== origin) {
        throw new ApiCallError(call, "leaves the API origin");
      }
      return undefined;
    },
  };
}

function isDotSegment(value: unknown): boolean {
  return Array.isArray(value)
    ? value.some(isDotSegment)
    : value === "." || value === "..";
}

function safePathSerializer(call: Call): typeof defaultPathSerializer {
  return (path, values) => {
    if (Object.values(values).some(isDotSegment)) {
      throw new ApiCallError(call, "has a path value that changes the path");
    }
    return defaultPathSerializer(path, values);
  };
}

async function send(
  { origin, middleware }: Destination,
  call: Call,
  init: UncheckedInit = {},
): Promise<unknown> {
  if (init.parseAs === "stream") {
    throw new ApiCallError(call, "cannot be read as a stream");
  }
  let isBuilt = false;
  const markBuilt: Middleware = {
    onRequest() {
      isBuilt = true;
    },
  };
  const request = createClient<paths>({ baseUrl: origin })
    .request as UncheckedRequest;
  try {
    return await request(call.method, call.schemaPath, {
      ...init,
      baseUrl: undefined,
      fetch: undefined,
      Request: undefined,
      redirect: "error",
      pathSerializer: safePathSerializer(call),
      middleware: [
        markBuilt,
        errorsWithoutResponseText(call),
        onlyToOrigin(origin, call),
        ...middleware,
      ],
    });
  } catch (error) {
    throw isBuilt || error instanceof ApiCallError
      ? error
      : new ApiCallError(call, "could not be built");
  }
}

function method<Method extends HttpMethod>(
  to: Destination,
  name: Uppercase<Method>,
): ApiMethod<Method> {
  const callMethod = (schemaPath: string, init?: UncheckedInit) =>
    send(to, { method: name, schemaPath }, init);
  return callMethod as ApiMethod<Method>;
}

export function apiClient(): ApiClient {
  const to = destination();
  return {
    GET: method<"get">(to, "GET"),
    POST: method<"post">(to, "POST"),
    PUT: method<"put">(to, "PUT"),
    PATCH: method<"patch">(to, "PATCH"),
    DELETE: method<"delete">(to, "DELETE"),
  };
}
