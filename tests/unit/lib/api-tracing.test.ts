import {
  context,
  propagation,
  ROOT_CONTEXT,
  SpanStatusCode,
  trace,
} from "@opentelemetry/api";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
} from "@opentelemetry/sdk-trace-base";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { register } from "@/instrumentation";
import { apiClient } from "@/lib/api/client";
import { propagateOnlyToApi } from "@/lib/telemetry";

import { answerOk, startApi, type ApiServer } from "./api-server";
import {
  flushSpans,
  startReceiver,
  type OtlpSpan,
  type Receiver,
} from "./otlp-receiver";

vi.mock("next/headers", () => ({
  headers: () => Promise.resolve(new Headers()),
}));

const TRACEPARENT = /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/;

function inPageSpan<T>(work: () => Promise<T>): Promise<T> {
  return trace
    .getTracer("next.js")
    .startActiveSpan("GET /decks", async (span) => {
      try {
        return await work();
      } catch (error) {
        span.recordException(error as Error);
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: (error as Error).message,
        });
        throw error;
      } finally {
        span.end();
      }
    });
}

describe("WP-010 traces from web to api", () => {
  let receiver: Receiver;
  let api: ApiServer;
  let other: ApiServer;

  beforeAll(async () => {
    [receiver, api, other] = await Promise.all([
      startReceiver(),
      startApi(),
      startApi(),
    ]);
    vi.stubEnv("MYJCARD_API_INTERNAL_URL", api.url);
    vi.stubEnv("OTEL_SDK_DISABLED", "false");
    vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", receiver.url);
    vi.stubEnv("OTEL_EXPORTER_OTLP_PROTOCOL", "http/json");
    await register();
  });

  beforeEach(() => {
    receiver.bodies.length = 0;
    api.requests.length = 0;
    other.requests.length = 0;
    api.answerWith(answerOk);
  });

  afterAll(async () => {
    trace.disable();
    context.disable();
    propagation.disable();
    vi.unstubAllEnvs();
    await Promise.all([receiver.close(), api.close(), other.close()]);
  });

  async function exportedSpans(count: number): Promise<OtlpSpan[]> {
    await vi.waitFor(async () => {
      await flushSpans();
      expect(receiver.spans()).toHaveLength(count);
    });
    return receiver.spans();
  }

  it("wp010_one_trace_holds_a_web_span_and_an_api_span", async () => {
    const exporter = new InMemorySpanExporter();
    const apiTracer = new BasicTracerProvider({
      resource: resourceFromAttributes({ "service.name": "myjcard-api" }),
      spanProcessors: [new SimpleSpanProcessor(exporter)],
    }).getTracer("api");
    api.answerWith((request, response) => {
      const parent = propagation.extract(ROOT_CONTEXT, request.headers);
      apiTracer.startSpan("GET /api/v1/healthz", {}, parent).end();
      answerOk(request, response);
    });

    await inPageSpan(() => apiClient().GET("/api/v1/healthz"));

    const spans = await exportedSpans(2);
    const page = spans.find(({ name }) => name === "GET /decks");
    const call = spans.find(({ name }) => name.startsWith("fetch"));
    const [apiSpan] = exporter.getFinishedSpans();
    expect(call?.traceId).toBe(page?.traceId);
    expect(call?.parentSpanId).toBe(page?.spanId);
    expect(apiSpan?.resource.attributes["service.name"]).toBe("myjcard-api");
    expect(apiSpan?.spanContext().traceId).toBe(call?.traceId);
    expect(apiSpan?.parentSpanContext?.spanId).toBe(call?.spanId);
  });

  it("wp010_traceparent_goes_to_the_api_origin_only", async () => {
    const localhost = other.url.replace("127.0.0.1", "localhost");
    await inPageSpan(async () => {
      await fetch(`${api.url}/api/v1/healthz`);
      await fetch(`${other.url}/api/v1/healthz`);
      await fetch(`${other.url}/?next=${api.url}/`);
      await fetch(`${localhost}/api/v1/healthz`);
    });
    await exportedSpans(5);
    expect(api.requests[0]?.headers.traceparent).toMatch(TRACEPARENT);
    expect(other.requests).toHaveLength(3);
    for (const { headers } of other.requests) {
      expect(headers).not.toHaveProperty("traceparent");
    }
  });

  it.each([
    ["not JSON", "猫 is cat"],
    ["an HTML page", "<html>猫 is cat</html>"],
  ])("wp010_no_span_quotes_a_response_that_is_%s", async (_name, body) => {
    api.answerWith((_request, response) => {
      response.end(body);
    });
    await expect(
      inPageSpan(() => apiClient().GET("/api/v1/healthz")),
    ).rejects.toThrow("not JSON");
    await exportedSpans(2);
    const exported = Buffer.concat(receiver.bodies).toString("utf8");
    expect(exported).toContain("ApiCallError");
    expect(exported).not.toMatch(/猫|is cat/);
  });

  it.each(["猫", "why? cat", "cat (is) cat"])(
    "wp010_no_span_quotes_the_reason_phrase %j",
    async (reason) => {
      api.answerWith((_request, response) => {
        const phrase = Buffer.from(reason).toString("latin1");
        response.socket?.end(
          Buffer.from(
            `HTTP/1.1 500 ${phrase}\r\ncontent-length: 2\r\n\r\n{}`,
            "latin1",
          ),
        );
      });
      const { response } = await inPageSpan(() =>
        apiClient().GET("/api/v1/healthz"),
      );
      expect(response.status).toBe(500);
      const spans = await exportedSpans(2);
      const call = spans.find(({ name }) => name.startsWith("fetch"));
      expect(call?.status.message).toBe("Status: 500");
      expect(Buffer.concat(receiver.bodies).toString("utf8")).not.toMatch(
        /cat|猫|ç\u008c/,
      );
    },
  );
});

describe("WP-010 origins that receive the trace context", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function receives(origin: string | undefined, url: string): boolean {
    const { propagateContextUrls, dontPropagateContextUrls } =
      propagateOnlyToApi({ MYJCARD_API_INTERNAL_URL: origin });
    return (
      propagateContextUrls.some((pattern) => pattern.test(url)) &&
      !dontPropagateContextUrls.some((pattern) => pattern.test(url))
    );
  }

  it.each([
    ["http://backend:8000", "http://backend:8000/api/v1/healthz", true],
    ["http://backend:8000", "http://backend:80001/", false],
    ["http://backend:8000", "http://backend/", false],
    ["http://backend:8000", "https://backend:8000/", false],
    ["http://backend:8000", "http://localhost:4318/", false],
    ["http://backend:8000", "http://evil.test/http://backend:8000/", false],
    ["http://api.test", "http://api.test/api/v1/healthz", true],
    ["http://api.test", "http://api.test.evil.test/", false],
    ["http://api.test", "http://apixtest/", false],
    [undefined, "http://localhost:8000/", false],
    ["", "http://localhost:8000/", false],
  ])(
    "wp010_with_api_%j_the_url_%s_receives_it: %s",
    (origin, url, expected) => {
      expect(receives(origin, url)).toBe(expected);
    },
  );

  it("wp010_every_other_url_is_refused_explicitly", () => {
    for (const origin of ["http://backend:8000", undefined]) {
      const { dontPropagateContextUrls } = propagateOnlyToApi({
        MYJCARD_API_INTERNAL_URL: origin,
      });
      expect(
        dontPropagateContextUrls.some((pattern) =>
          pattern.test("http://localhost:4318/"),
        ),
      ).toBe(true);
    }
  });

  it("wp010_an_invalid_api_origin_fails_loudly", () => {
    expect(() =>
      propagateOnlyToApi({
        MYJCARD_API_INTERNAL_URL: "http://backend:8000/api",
      }),
    ).toThrow(/MYJCARD_API_INTERNAL_URL/);
  });
});
