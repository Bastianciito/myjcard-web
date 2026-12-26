import { ApiCallError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

export type FieldError = components["schemas"]["FieldError"];

export type Failure = { status: number; code: string; errors: FieldError[] };

export type Outcome<Data> =
  { ok: true; data: Data } | { ok: false; failure: Failure };

type Answer<Data> = { data?: Data; error?: unknown; response: Response };

const OFFLINE: Failure = { status: 0, code: "offline", errors: [] };

function failureOf(status: number, error: unknown): Failure {
  const problem = (error ?? {}) as Partial<components["schemas"]["Problem"]>;
  return {
    status,
    code: typeof problem.code === "string" ? problem.code : "unknown",
    errors: problem.errors ?? [],
  };
}

export async function attempt<Data>(
  call: () => Promise<Answer<Data>>,
): Promise<Outcome<Data>> {
  try {
    const { data, error, response } = await call();
    return response.ok
      ? { ok: true, data: data as Data }
      : { ok: false, failure: failureOf(response.status, error) };
  } catch (error) {
    if (error instanceof ApiCallError) {
      return { ok: false, failure: OFFLINE };
    }
    throw error;
  }
}
