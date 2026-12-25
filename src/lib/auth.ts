import { apiClient } from "@/lib/api/client";

export type LoginOutcome =
  | "accepted"
  | "wrong_credentials"
  | "rejected_origin"
  | "invalid_input"
  | "unavailable"
  | { retryAfterSeconds: number | undefined };

type Credentials = { username: string; password: string };

const WHOLE_SECONDS = /^\d{1,6}$/;

const OUTCOMES: ReadonlyMap<number, LoginOutcome> = new Map([
  [200, "accepted"],
  [401, "wrong_credentials"],
  [403, "rejected_origin"],
  [413, "invalid_input"],
  [422, "invalid_input"],
]);

function retryAfter(response: Response): number | undefined {
  const value = response.headers.get("Retry-After") ?? "";
  return WHOLE_SECONDS.test(value) ? Number(value) : undefined;
}

export async function logIn(credentials: Credentials): Promise<LoginOutcome> {
  try {
    const { response } = await apiClient().POST("/api/v1/auth/login", {
      body: credentials,
    });
    return response.status === 429
      ? { retryAfterSeconds: retryAfter(response) }
      : (OUTCOMES.get(response.status) ?? "unavailable");
  } catch {
    return "unavailable";
  }
}

export async function logOut(): Promise<boolean> {
  try {
    const { response } = await apiClient().POST("/api/v1/auth/logout");
    return response.ok || response.status === 401;
  } catch {
    return false;
  }
}

export async function currentUsername(): Promise<string> {
  const { data, response } = await apiClient().GET("/api/v1/auth/me");
  if (data === undefined) {
    throw new Error(`the session could not be read: ${response.status}`);
  }
  return data.user.username;
}
