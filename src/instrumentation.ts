import type { Instrumentation } from "next";

import { otelEnabled, validateServerEnv } from "@/lib/env";
import { SERVICE_NAME } from "@/lib/service";

export async function register(): Promise<void> {
  validateServerEnv(process.env);
  if (!otelEnabled(process.env)) {
    return;
  }
  delete process.env.OTEL_SDK_DISABLED;
  const { registerOTel } = await import("@vercel/otel");
  const { propagateOnlyToApi, queryRemovingSpanProcessor } =
    await import("@/lib/telemetry");
  registerOTel({
    serviceName: SERVICE_NAME,
    instrumentationConfig: { fetch: propagateOnlyToApi(process.env) },
    spanProcessors: [queryRemovingSpanProcessor, "auto"],
  });
}

function errorDetails(error: unknown): Record<string, string> {
  if (!(error instanceof Error)) {
    return { error: typeof error };
  }
  const digest =
    "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;
  return digest === undefined
    ? { error: error.name }
    : { error: error.name, digest };
}

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }
  const { logger } = await import("@/lib/logger");
  logger.error(
    {
      http: { method: request.method, route: context.routePath },
      extra: { ...errorDetails(error), route_type: context.routeType },
    },
    "http.request_failed",
  );
};
