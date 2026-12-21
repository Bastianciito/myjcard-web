import { isSpanContextValid, trace } from "@opentelemetry/api";
import pino, { type DestinationStream, type Logger } from "pino";

import { deploymentEnv, logLevel, type Env } from "@/lib/env";
import { SERVICE_NAME } from "@/lib/service";

import packageJson from "../../package.json" with { type: "json" };

export const REDACTED = "[REDACTED]";

const SENSITIVE_KEYS = [
  "authorization",
  "proxy-authorization",
  "cookie",
  "set-cookie",
  "password",
  "token",
  "access_token",
  "refresh_token",
  "csrf_token",
  "x-csrf-token",
  "secret",
  "fields",
  "note_fields",
];

const MAX_NESTING = 3;

function keyPath(key: string): string {
  return /^[A-Za-z_]\w*$/.test(key) ? key : `["${key}"]`;
}

function joinPath(prefix: string, key: string): string {
  const path = keyPath(key);
  return path.startsWith("[") ? `${prefix}${path}` : `${prefix}.${path}`;
}

function pathsAtEveryDepth(key: string): string[] {
  return Array.from({ length: MAX_NESTING + 1 }, (_, depth) => {
    if (depth === 0) {
      return keyPath(key);
    }
    return joinPath(Array.from({ length: depth }, () => "*").join("."), key);
  });
}

export const REDACT_PATHS = SENSITIVE_KEYS.flatMap(pathsAtEveryDepth);

function traceContext(): Record<string, string> {
  const spanContext = trace.getActiveSpan()?.spanContext();
  if (spanContext === undefined || !isSpanContextValid(spanContext)) {
    return {};
  }
  return { trace_id: spanContext.traceId, span_id: spanContext.spanId };
}

export type LoggerOptions = {
  env?: Env;
  destination?: DestinationStream;
};

export function createLogger({
  env = process.env,
  destination,
}: LoggerOptions = {}): Logger {
  const options = {
    level: logLevel(env),
    messageKey: "event",
    base: {
      service: SERVICE_NAME,
      version: packageJson.version,
      env: deploymentEnv(env),
    },
    timestamp: () => `,"ts":"${new Date().toISOString()}"`,
    formatters: { level: (label: string) => ({ level: label }) },
    mixin: traceContext,
    redact: { paths: REDACT_PATHS, censor: REDACTED },
  };
  return destination === undefined ? pino(options) : pino(options, destination);
}

export const logger = createLogger();
