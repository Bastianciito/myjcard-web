import type { Middleware } from "openapi-fetch";

const ERROR_CODE = /^[A-Z][A-Z0-9_]*$/;

export type Call = { method: string; schemaPath: string };

export class ApiCallError extends Error {
  override readonly name = "ApiCallError";

  constructor({ method, schemaPath }: Call, problem: string) {
    super(`${method} ${schemaPath} ${problem}`);
  }
}

function errorCode(error: unknown): string | undefined {
  const cause = error instanceof Error ? error.cause : undefined;
  const code =
    typeof cause === "object" && cause !== null && "code" in cause
      ? cause.code
      : undefined;
  return typeof code === "string" && ERROR_CODE.test(code) ? code : undefined;
}

function incompleteResponse(call: Call, error: unknown): ApiCallError {
  const code = errorCode(error);
  const suffix = code === undefined ? "" : `: ${code}`;
  return new ApiCallError(call, `got no complete response${suffix}`);
}

function isJson(body: ArrayBuffer): boolean {
  try {
    JSON.parse(new TextDecoder().decode(body));
    return true;
  } catch {
    return false;
  }
}

export function errorsWithoutResponseText(call: Call): Middleware {
  async function readBody(
    response: Response,
    signal: AbortSignal,
  ): Promise<ArrayBuffer> {
    try {
      return await response.arrayBuffer();
    } catch (error) {
      throw signal.aborted ? signal.reason : incompleteResponse(call, error);
    }
  }

  return {
    onError({ request, error }) {
      return request.signal.aborted
        ? undefined
        : incompleteResponse(call, error);
    },
    async onResponse({ request, response, options }) {
      if (response.body === null) {
        return undefined;
      }
      const body = await readBody(response, request.signal);
      const isEmptySuccess = response.ok && body.byteLength === 0;
      const needsJson = !response.ok || options.parseAs === "json";
      if (needsJson && !isEmptySuccess && !isJson(body)) {
        throw new ApiCallError(
          call,
          `answered ${response.status} with a body that is not JSON`,
        );
      }
      const { status, headers } = response;
      return new Response(body.byteLength === 0 ? null : body, {
        status,
        headers,
      });
    },
  };
}
