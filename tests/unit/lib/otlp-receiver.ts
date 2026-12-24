import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { trace, type ProxyTracerProvider } from "@opentelemetry/api";

export type OtlpValue = {
  stringValue?: string;
  arrayValue?: { values: OtlpValue[] };
};

export type OtlpAttribute = { key: string; value: OtlpValue };

export type OtlpSpan = {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  attributes: OtlpAttribute[];
  events?: { name: string; attributes: OtlpAttribute[] }[];
  links?: { attributes: OtlpAttribute[] }[];
  status: { message?: string };
};

type OtlpRequest = {
  resourceSpans: { scopeSpans: { spans: OtlpSpan[] }[] }[];
};

export type Receiver = {
  url: string;
  bodies: Buffer[];
  paths: string[];
  spans: () => OtlpSpan[];
  close: () => Promise<void>;
};

async function bodyOf(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

export async function listen(server: Server): Promise<string> {
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

export async function close(server: Server): Promise<void> {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

export async function startReceiver(): Promise<Receiver> {
  const bodies: Buffer[] = [];
  const paths: string[] = [];
  const server = createServer((request, response) => {
    void bodyOf(request).then((body) => {
      bodies.push(body);
      paths.push(request.url ?? "");
      response.end();
    });
  });
  const url = await listen(server);
  return {
    url,
    bodies,
    paths,
    spans: () =>
      bodies.flatMap((body) =>
        (
          JSON.parse(body.toString("utf8")) as OtlpRequest
        ).resourceSpans.flatMap(({ scopeSpans }) =>
          scopeSpans.flatMap(({ spans }) => spans),
        ),
      ),
    close: () => close(server),
  };
}

export async function flushSpans(): Promise<void> {
  const provider = (
    trace.getTracerProvider() as ProxyTracerProvider
  ).getDelegate() as { forceFlush?: () => Promise<void> };
  await provider.forceFlush?.();
}
