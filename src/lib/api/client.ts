import createClient, {
  defaultPathSerializer,
  type Client,
  type ClientPathsWithMethod,
  type FetchResponse,
  type MaybeOptionalInit,
  type Middleware,
  type ParseAs,
} from "openapi-fetch";

import { redirect } from "next/navigation";

import {
  CSRF_HEADER,
  forgetCsrfToken,
  sendWithCsrf,
  type ApiResult,
} from "@/lib/api/csrf";
import {
  ApiCallError,
  errorsWithoutResponseText,
  type Call,
} from "@/lib/api/errors";
import { isPageUser } from "@/lib/api/page-user";
import type { paths } from "@/lib/api/schema";
import { forwardSession } from "@/lib/api/session";
import { apiInternalUrl } from "@/lib/env";
import { replacePage } from "@/lib/navigation";
import { LOGIN_PATH } from "@/lib/paths";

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

type Destination = {
  origin: string;
  middleware: Middleware[];
  needsCsrfToken: boolean;
  leaveExpiredSession: (answered: Response) => void | Promise<void>;
};

type UncheckedInit = { parseAs?: unknown } & Record<string, unknown>;

type UncheckedRequest = (
  method: string,
  path: string,
  init: Record<string, unknown>,
) => Promise<ApiResult>;

const LOGIN_CALL_PATH = "/api/v1/auth/login";
const SESSION_CALL: Call = { method: "GET", schemaPath: "/api/v1/auth/me" };

const sessionReads = new WeakSet<Response>();

const keptSessions = new WeakSet<Response>();

export function isSessionKept(answered: Response): boolean {
  return keptSessions.has(answered);
}

function noSession(): ApiResult {
  return {
    error: { code: "unauthorized", status: 401 },
    response: new Response(null, { status: 401 }),
  };
}

async function readSession(to: Destination): Promise<ApiResult> {
  const read = await sendOnce(to, SESSION_CALL, {});
  const session =
    read.response.ok && !isPageUser(read.data) ? noSession() : read;
  sessionReads.add(session.response);
  return session;
}

async function isSessionGood(): Promise<boolean> {
  try {
    return (await readSession(destination())).response.ok;
  } catch {
    return false;
  }
}

function destination(): Destination {
  return typeof window === "undefined"
    ? {
        origin: apiInternalUrl(process.env),
        middleware: [forwardSession],
        needsCsrfToken: false,
        leaveExpiredSession: () => redirect(LOGIN_PATH),
      }
    : {
        origin: window.location.origin,
        middleware: [],
        needsCsrfToken: true,
        leaveExpiredSession: async (answered) => {
          forgetCsrfToken();
          if (!sessionReads.has(answered) && (await isSessionGood())) {
            keptSessions.add(answered);
          } else {
            replacePage(LOGIN_PATH);
          }
        },
      };
}

function onlyOwnCsrfToken(token: string | undefined): Middleware {
  return {
    onRequest({ request }) {
      request.headers.delete(CSRF_HEADER);
      if (token !== undefined) {
        request.headers.set(CSRF_HEADER, token);
      }
      return request;
    },
  };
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

async function sendOnce(
  { origin, middleware }: Destination,
  call: Call,
  init: UncheckedInit,
  csrfToken?: string,
): Promise<ApiResult> {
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
        onlyOwnCsrfToken(csrfToken),
        ...middleware,
      ],
    });
  } catch (error) {
    throw isBuilt || error instanceof ApiCallError
      ? error
      : new ApiCallError(call, "could not be built");
  }
}

async function send(
  to: Destination,
  call: Call,
  init: UncheckedInit = {},
): Promise<ApiResult> {
  const isLogin = call.schemaPath === LOGIN_CALL_PATH;
  const isUnsafe = call.method !== "GET";
  const result =
    to.needsCsrfToken && isUnsafe && !isLogin
      ? await sendWithCsrf(
          (csrfToken) => sendOnce(to, call, init, csrfToken),
          () => readSession(to),
        )
      : await sendOnce(to, call, init);
  if (result.response.status === 401 && !isLogin) {
    await to.leaveExpiredSession(result.response);
  }
  return result;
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
