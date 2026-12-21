import { isSpanContextValid, trace } from "@opentelemetry/api";
import pino, { type DestinationStream, type Logger } from "pino";

import { deploymentEnv, logLevel, type Env } from "@/lib/env";
import { redactFields } from "@/lib/redact";
import { SERVICE_NAME } from "@/lib/service";

import packageJson from "../../package.json" with { type: "json" };

export { MAX_REDACTION_DEPTH, REDACTED, TRUNCATED } from "@/lib/redact";

function traceContext(): Record<string, string> {
  const spanContext = trace.getActiveSpan()?.spanContext();
  if (spanContext === undefined || !isSpanContextValid(spanContext)) {
    return {};
  }
  return { trace_id: spanContext.traceId, span_id: spanContext.spanId };
}

function redactChildBindings(logger: Logger): Logger {
  const createChild = logger.child;
  logger.child = function child(this: Logger, bindings, options) {
    return createChild.call(this, redactFields(bindings), options);
  } as Logger["child"];
  return logger;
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
    mixin: traceContext,
  };
  return redactChildBindings(
    destination === undefined ? pino(options) : pino(options, destination),
  );
}

export const logger = createLogger();
