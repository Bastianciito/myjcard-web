import { createServer, type IncomingMessage } from "node:http";

import { answer, sampleState, type FakeState } from "../support/fake-api";
import { startHttpsFront } from "./https-front";
import { API_PORT } from "./ports";

const CONTROL = "/__test__/";
const SESSION = /__Host-session=([\w-]+)/;

async function bodyOf(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  const text = Buffer.concat(chunks).toString();
  return text === "" ? undefined : (JSON.parse(text) as unknown);
}

export default async function startServers() {
  const states = new Map<string, FakeState>();
  const changes = new Map<string, object[]>();

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://fake");
    const method = request.method ?? "GET";
    const body = await bodyOf(request);
    const send = (status: number, payload?: unknown) => {
      response.writeHead(status, {
        "content-type":
          status < 400 ? "application/json" : "application/problem+json",
      });
      response.end(payload === undefined ? undefined : JSON.stringify(payload));
    };
    if (url.pathname.startsWith(CONTROL)) {
      const id = url.pathname.slice(CONTROL.length);
      if (method === "PUT") {
        states.set(id, body as FakeState);
        changes.set(id, []);
      }
      send(200, { state: states.get(id), changes: changes.get(id) });
      return;
    }
    const session = SESSION.exec(request.headers.cookie ?? "")?.[1] ?? "";
    const state = states.get(session) ?? sampleState();
    const call = {
      method,
      path: url.pathname,
      search: url.searchParams,
      ifMatch: request.headers["if-match"] ?? null,
      body,
    };
    if (method !== "GET") {
      changes.get(session)?.push({
        method,
        path: call.path,
        ifMatch: call.ifMatch,
        body,
      });
    }
    const result = answer(state, call);
    send(result.status, result.body);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(API_PORT, "127.0.0.1", resolve);
  });
  const stopFront = await startHttpsFront();
  return async () => {
    await stopFront();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  };
}
