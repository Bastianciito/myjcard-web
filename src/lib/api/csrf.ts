export type ApiResult = {
  data?: unknown;
  error?: unknown;
  response: Response;
};

type Send = (csrfToken: string) => Promise<ApiResult>;
type ReadSession = () => Promise<ApiResult>;

export const CSRF_HEADER = "X-CSRF-Token";

const CSRF_INVALID = "csrf_invalid";

let token: string | undefined;
let reading: Promise<ApiResult> | undefined;

function stringField(value: unknown, name: string): string | undefined {
  const field =
    typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)[name]
      : undefined;
  return typeof field === "string" && field !== "" ? field : undefined;
}

export function forgetCsrfToken(): void {
  token = undefined;
  reading = undefined;
}

function readOnce(readSession: ReadSession): Promise<ApiResult> {
  if (reading === undefined) {
    const current = readSession()
      .then((session) => {
        if (reading === current) {
          token = stringField(session.data, "csrf_token");
        }
        return session;
      })
      .finally(() => {
        if (reading === current) {
          reading = undefined;
        }
      });
    reading = current;
  }
  return reading;
}

async function sendWithToken(
  send: Send,
  readSession: ReadSession,
): Promise<{ result: ApiResult; sent?: string }> {
  const session = token === undefined ? await readOnce(readSession) : undefined;
  if (session !== undefined && !session.response.ok) {
    return { result: session };
  }
  const sent = token ?? stringField(session?.data, "csrf_token") ?? "";
  return { result: await send(sent), sent };
}

export async function sendWithCsrf(
  send: Send,
  readSession: ReadSession,
): Promise<ApiResult> {
  const { result, sent } = await sendWithToken(send, readSession);
  const isRefused =
    result.response.status === 403 &&
    stringField(result.error, "code") === CSRF_INVALID;
  if (!isRefused) {
    return result;
  }
  if (token === sent) {
    token = undefined;
  }
  return (await sendWithToken(send, readSession)).result;
}
