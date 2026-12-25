import { isSpanContextValid, trace } from "@opentelemetry/api";
import pino, { type DestinationStream, type LogFn, type Logger } from "pino";

import { deploymentEnv, logLevel, type Env } from "@/lib/env";
import {
  principalText,
  REDACTION_FAILED_EVENT,
  redactFields,
  redactLine,
} from "@/lib/redact";
import { SERVICE_NAME } from "@/lib/service";

import packageJson from "../../package.json" with { type: "json" };

export {
  CIRCULAR,
  MAX_REDACTION_DEPTH,
  REDACTED,
  REDACTION_FAILED_EVENT,
  TRUNCATED,
  UNREADABLE,
} from "@/lib/redact";

function traceContext(): Record<string, string> {
  const spanContext = trace.getActiveSpan()?.spanContext();
  if (spanContext === undefined || !isSpanContextValid(spanContext)) {
    return {};
  }
  return { trace_id: spanContext.traceId, span_id: spanContext.spanId };
}

function serializeRedactedError(value: unknown): unknown {
  const serialised = pino.stdSerializers.err(value as Error);
  const type = (value as { type?: unknown } | null)?.type;
  if (serialised !== value && typeof type === "string") {
    serialised.type = type;
  }
  return serialised;
}

function logOrReportFailure(
  this: Logger,
  args: Parameters<LogFn>,
  method: LogFn,
): void {
  try {
    method.apply(this, args);
  } catch {
    method.call(this, REDACTION_FAILED_EVENT);
  }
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
    formatters: {
      level: (label: string) => ({ level: label }),
      log: redactFields,
    },
    serializers: {
      err: serializeRedactedError,
      principal: principalText,
    },
    mixin: traceContext,
    hooks: { logMethod: logOrReportFailure, streamWrite: redactLine },
  };
  return destination === undefined ? pino(options) : pino(options, destination);
}

export const logger = createLogger();
