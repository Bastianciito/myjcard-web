import {
  createServer,
  type IncomingHttpHeaders,
  type RequestListener,
} from "node:http";

import { close, listen } from "./otlp-receiver";

export type ApiRequest = {
  method: string | undefined;
  url: string | undefined;
  headers: IncomingHttpHeaders;
};

export type ApiServer = {
  url: string;
  requests: ApiRequest[];
  answerWith: (answer: RequestListener) => void;
  close: () => Promise<void>;
};

export const answerOk: RequestListener = (_request, response) => {
  response.setHeader("content-type", "application/json");
  response.end('{"status":"ok"}');
};

export async function startApi(): Promise<ApiServer> {
  const requests: ApiRequest[] = [];
  let answer = answerOk;
  const server = createServer((request, response) => {
    const { method, url, headers } = request;
    requests.push({ method, url, headers });
    answer(request, response);
  });
  const url = await listen(server);
  return {
    url,
    requests,
    answerWith: (next) => {
      answer = next;
    },
    close: () => close(server),
  };
}
