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

function setting(env: Env, name: string): string | undefined {
  const value = env[name]?.trim();
  return value === "" ? undefined : value;
}

function parseHttpOrigin(value: string): URL | undefined {
  if (!URL.canParse(value)) {
    return undefined;
  }
  const url = new URL(value);
  const isHttp = url.protocol === "http:" || url.protocol === "https:";
  const hasCredentials = url.username !== "" || url.password !== "";
  const isOrigin = url.pathname === "/" && !/[?#]/.test(value);
  return isHttp && !hasCredentials && isOrigin ? url : undefined;
}

export function apiInternalUrl(env: Env): string {
  const url = parseHttpOrigin(setting(env, "MYJCARD_API_INTERNAL_URL") ?? "");
  if (url === undefined) {
    throw new Error(
      "MYJCARD_API_INTERNAL_URL must be an http(s) origin without credentials, path, query or fragment",
    );
  }
  return url.origin;
}

export function hasApiInternalUrl(env: Env): boolean {
  return setting(env, "MYJCARD_API_INTERNAL_URL") !== undefined;
}

export function deploymentEnv(env: Env): string {
  return setting(env, "MYJCARD_ENV") ?? "unknown";
}

export function logLevel(env: Env): LogLevel {
  const level = setting(env, "LOG_LEVEL")?.toLowerCase() ?? "info";
  if (!isLogLevel(level)) {
    throw new Error(`LOG_LEVEL must be one of ${LOG_LEVELS.join(", ")}`);
  }
  return level;
}

export function otelEnabled(env: Env): boolean {
  return setting(env, "OTEL_SDK_DISABLED")?.toLowerCase() !== "true";
}

export function validateServerEnv(env: Env): void {
  logLevel(env);
  apiInternalUrl(env);
}
