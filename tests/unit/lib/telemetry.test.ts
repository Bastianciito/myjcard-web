import http, { createServer, type Server } from "node:http";

import {
  SpanKind,
  SpanStatusCode,
  context,
  propagation,
  trace,
} from "@opentelemetry/api";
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

import {
  close,
  flushSpans,
  listen,
  startReceiver,
  type OtlpSpan,
  type Receiver,
} from "./otlp-receiver";

function stubOtel(receiver: Receiver, disabled: string, protocol: string) {
  vi.stubEnv("MYJCARD_API_INTERNAL_URL", "http://127.0.0.1:9");
  vi.stubEnv("OTEL_SDK_DISABLED", disabled);
  vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", receiver.url);
  vi.stubEnv("OTEL_EXPORTER_OTLP_PROTOCOL", protocol);
}

function resetOtel(): void {
  trace.disable();
  context.disable();
  propagation.disable();
  vi.unstubAllEnvs();
}

function attribute(span: OtlpSpan | undefined, key: string): unknown {
  return span?.attributes.find((entry) => entry.key === key)?.value;
}

describe("AC11 r2 OTEL_SDK_DISABLED decides whether spans are exported", () => {
  let receiver: Receiver;

  beforeEach(async () => {
    receiver = await startReceiver();
  });

  afterEach(async () => {
    resetOtel();
    await receiver.close();
  });

  it.each(["false", "FALSE", " false ", "0", ""])(
    "r2_a_span_is_exported_over_protobuf_when_otel_sdk_disabled_is %j",
    async (value) => {
      stubOtel(receiver, value, "http/protobuf");
      await register();
      trace.getTracer("test").startSpan("exported-span").end();
      await flushSpans();
      expect(receiver.paths).toEqual(["/v1/traces"]);
      expect(receiver.bodies[0]?.includes("exported-span")).toBe(true);
      expect(receiver.bodies[0]?.includes("myjcard-web")).toBe(true);
    },
  );

  it.each(["true", "TRUE", " true "])(
    "r2_no_span_is_exported_when_otel_sdk_disabled_is %j",
    async (value) => {
      stubOtel(receiver, value, "http/protobuf");
      await register();
      const span = trace.getTracer("test").startSpan("exported-span");
      expect(span.isRecording()).toBe(false);
      span.end();
      await flushSpans();
      expect(receiver.bodies).toEqual([]);
    },
  );
});

describe("AC11 r2 exported spans carry no query string", () => {
  let receiver: Receiver;
  let api: Server;
  let apiUrl: string;

  beforeAll(async () => {
    receiver = await startReceiver();
    api = createServer((_request, response) => response.end("ok"));
    apiUrl = await listen(api);
    stubOtel(receiver, "false", "http/json");
    await register();
  });

  beforeEach(() => {
    receiver.bodies.length = 0;
  });

  afterAll(async () => {
    resetOtel();
    await receiver.close();
    await close(api);
  });

  async function exported(): Promise<OtlpSpan[]> {
    await flushSpans();
    expect(Buffer.concat(receiver.bodies).toString("utf8")).not.toMatch(
      /LEAK|\?/,
    );
    return receiver.spans();
  }

  it("r2_server_span_urls_lose_their_query", async () => {
    trace
      .getTracer("next.js")
      .startSpan("GET /notes?q=LEAK", {
        kind: SpanKind.SERVER,
        attributes: {
          "http.method": "GET",
          "http.target": "/notes?q=LEAK",
          "http.url": "https://host/notes?q=LEAK#LEAK",
          "url.full": "https://host/notes?q=LEAK",
          "url.path": "/notes",
          "url.query": "q=LEAK",
          "next.span_name": "GET /notes?q=LEAK",
          "http.referer": "https://host/?q=LEAK\nLEAK",
          "http.status_code": 200,
        },
      })
      .end();
    const [span] = await exported();
    expect(span?.name).toBe("GET /notes");
    expect(attribute(span, "http.target")).toEqual({ stringValue: "/notes" });
    for (const key of ["http.url", "url.full"]) {
      expect(attribute(span, key)).toEqual({
        stringValue: "https://host/notes",
      });
    }
    expect(attribute(span, "url.path")).toEqual({ stringValue: "/notes" });
    expect(attribute(span, "url.query")).toEqual({ stringValue: "" });
    expect(attribute(span, "next.span_name")).toEqual({
      stringValue: "GET /notes",
    });
    expect(attribute(span, "http.status_code")).toEqual({ intValue: 200 });
  });

  it("r2_attributes_set_after_the_start_lose_their_query", async () => {
    const span = trace.getTracer("next.js").startSpan("GET");
    span.setAttribute("http.target", "/late?q=LEAK");
    span.updateName("GET /late?q=LEAK");
    span.end();
    const [sent] = await exported();
    expect(sent?.name).toBe("GET /late");
    expect(attribute(sent, "http.target")).toEqual({ stringValue: "/late" });
  });

  it("r2_a_blanked_query_attribute_is_blank_for_any_value_type", async () => {
    trace
      .getTracer("test")
      .startSpan("GET", { attributes: { "url.query": ["q=LEAK"] } })
      .end();
    const [span] = await exported();
    expect(attribute(span, "url.query")).toEqual({ stringValue: "" });
  });

  it("r2_array_attributes_lose_their_queries", async () => {
    trace
      .getTracer("test")
      .startSpan("GET", {
        attributes: { urls: ["/a?q=LEAK", null, "/b"], counts: [1, 2] },
      })
      .end();
    const [span] = await exported();
    expect(attribute(span, "urls")).toMatchObject({
      arrayValue: {
        values: [{ stringValue: "/a" }, {}, { stringValue: "/b" }],
      },
    });
    expect(attribute(span, "counts")).toEqual({
      arrayValue: { values: [{ intValue: 1 }, { intValue: 2 }] },
    });
  });

  it("r2_exceptions_status_events_and_links_lose_their_queries", async () => {
    const tracer = trace.getTracer("test");
    const attributes = { url: "/linked?q=LEAK" };
    const span = tracer.startSpan("GET", {
      links: [
        { context: tracer.startSpan("other").spanContext(), attributes },
        { context: tracer.startSpan("other").spanContext() },
      ],
    });
    const failure = new Error("Failed to parse URL from /notes?q=LEAK a\nLEAK");
    span.recordException(failure);
    span.addEvent("redirect /to?q=LEAK", attributes);
    span.addEvent("plain");
    span.setStatus({ code: SpanStatusCode.ERROR, message: failure.message });
    span.end();
    const [sent] = await exported();
    expect(sent?.status.message).toBe("Failed to parse URL from /notes");
    expect(sent?.events?.map(({ name }) => name)).toEqual([
      "exception",
      "redirect /to",
      "plain",
    ]);
    expect(sent?.links?.[0]?.attributes).toEqual([
      { key: "url", value: { stringValue: "/linked" } },
    ]);
    expect(attributes).toEqual({ url: "/linked?q=LEAK" });
  });

  it("r2_outgoing_fetch_spans_lose_their_query", async () => {
    const response = await fetch(`${apiUrl}/api/v1/notes?q=LEAK`);
    expect(await response.text()).toBe("ok");
    await vi.waitFor(async () => {
      expect(await exported()).toHaveLength(1);
    });
    const [span] = receiver.spans();
    expect(span?.name).toBe(`fetch GET ${apiUrl}/api/v1/notes`);
    expect(attribute(span, "http.url")).toEqual({
      stringValue: `${apiUrl}/api/v1/notes`,
    });
  });

  it("r2_failed_outgoing_fetch_spans_lose_their_query", async () => {
    const closed = createServer();
    const closedUrl = await listen(closed);
    await close(closed);
    await expect(fetch(`${closedUrl}/notes?q=LEAK`)).rejects.toThrow();
    const [span] = await exported();
    expect(span?.name).toBe(`fetch GET ${closedUrl}/notes`);
    expect(span?.events?.[0]?.name).toBe("exception");
  });

  it("r2_outgoing_node_http_spans_lose_their_query", async () => {
    await new Promise<void>((resolve, reject) => {
      http
        .get(`${apiUrl}/api/v1/notes?q=LEAK`, (response) => {
          response.resume().on("end", resolve);
        })
        .on("error", reject);
    });
    const spans = await exported();
    expect(spans.map(({ name }) => name)).toEqual([
      `http GET ${apiUrl}/api/v1/notes`,
    ]);
  });
});
