import { apiClient, isSessionKept } from "@/lib/api/client";

export type LoginOutcome =
  | "accepted"
  | "wrong_credentials"
  | "rejected_origin"
  | "invalid_input"
  | "unavailable"
  | { retryAfterSeconds: number | undefined };

export type LogoutOutcome = "done" | "kept" | "refused" | "unavailable";

type Credentials = { username: string; password: string };

const WHOLE_SECONDS = /^[1-9]\d{0,5}$/;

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

export async function logOut(): Promise<LogoutOutcome> {
  try {
    const { response } = await apiClient().POST("/api/v1/auth/logout");
    if (isSessionKept(response)) {
      return "kept";
    }
    if (response.ok || response.status === 401) {
      return "done";
    }
    return response.status < 500 ? "refused" : "unavailable";
  } catch {
    return "unavailable";
  }
}

export async function currentUser(): Promise<{
  id: string;
  username: string;
}> {
  const { data, response } = await apiClient().GET("/api/v1/auth/me");
  if (data === undefined) {
    throw new Error(`the session could not be read: ${response.status}`);
  }
  return { id: data.user.id, username: data.user.username };
}

export async function studyClock(): Promise<{
  timezone: string;
  dayStartHour: number;
}> {
  const { data, response } = await apiClient().GET("/api/v1/auth/me");
  if (data === undefined) {
    throw new Error(`the session could not be read: ${response.status}`);
  }
  const { timezone, day_start_hour } = data.user;
  return { timezone, dayStartHour: day_start_hour };
}
