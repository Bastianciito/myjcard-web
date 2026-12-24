import type { Middleware } from "openapi-fetch";

const ERROR_CODE = /^[A-Z][A-Z0-9_]*$/;

type Call = { request: Request; schemaPath: string };

export class ApiCallError extends Error {
  override readonly name = "ApiCallError";

  constructor({ request, schemaPath }: Call, problem: string) {
    super(`${request.method} ${schemaPath} ${problem}`);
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

async function readBody(call: Call, response: Response): Promise<ArrayBuffer> {
  try {
    return await response.arrayBuffer();
  } catch (error) {
    throw call.request.signal.aborted
      ? call.request.signal.reason
      : incompleteResponse(call, error);
  }
}

export const errorsWithoutResponseText: Middleware = {
  onError({ request, schemaPath, error }) {
    return request.signal.aborted
      ? undefined
      : incompleteResponse({ request, schemaPath }, error);
  },
  async onResponse({ request, schemaPath, response, options }) {
    const isStream = response.ok && options.parseAs === "stream";
    if (response.body === null || isStream) {
      return undefined;
    }
    const call = { request, schemaPath };
    const body = await readBody(call, response);
    const isEmptySuccess = response.ok && body.byteLength === 0;
    const needsJson = !response.ok || options.parseAs === "json";
    if (needsJson && !isEmptySuccess && !isJson(body)) {
      throw new ApiCallError(
        call,
        `answered ${response.status} with a body that is not JSON`,
      );
    }
    return new Response(body, response);
  },
};
