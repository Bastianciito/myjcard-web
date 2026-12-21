export type Env = Readonly<Record<string, string | undefined>>;

export const LOG_LEVELS = [
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
  "silent",
] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

function isLogLevel(value: string): value is LogLevel {
  return (LOG_LEVELS as readonly string[]).includes(value);
}

function parseHttpUrl(value: string): URL | undefined {
  if (!URL.canParse(value)) {
    return undefined;
  }
  const url = new URL(value);
  const isHttp = url.protocol === "http:" || url.protocol === "https:";
  const hasCredentials = url.username !== "" || url.password !== "";
  return isHttp && !hasCredentials ? url : undefined;
}

export function apiInternalUrl(env: Env): string {
  const url = parseHttpUrl(env.MYJCARD_API_INTERNAL_URL ?? "");
  if (url === undefined) {
    throw new Error(
      "MYJCARD_API_INTERNAL_URL must be an http(s) URL without credentials",
    );
  }
  return url.href.replace(/\/+$/, "");
}

export function deploymentEnv(env: Env): string {
  return env.MYJCARD_ENV || "unknown";
}

export function logLevel(env: Env): LogLevel {
  const level = env.LOG_LEVEL ?? "info";
  if (!isLogLevel(level)) {
    throw new Error(`LOG_LEVEL must be one of ${LOG_LEVELS.join(", ")}`);
  }
  return level;
}

export function otelEnabled(env: Env): boolean {
  return env.OTEL_SDK_DISABLED !== "true";
}
