import { expect, vi } from "vitest";

export function holdNext(method: string, path = "/") {
  return hold(method, path, "request");
}

export function holdAnswer(method: string, path = "/") {
  return hold(method, path, "answer");
}

function hold(method: string, path: string, stage: "request" | "answer") {
  const working = globalThis.fetch;
  let release = () => {};
  let isArmed = true;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  const answered = vi.fn();
  vi.stubGlobal("fetch", async (request: Request) => {
    const isMatch =
      request.method === method && new URL(request.url).pathname.includes(path);
    if (!isArmed || !isMatch) {
      return working(request);
    }
    isArmed = false;
    if (stage === "request") {
      await released;
    }
    const response = await working(request);
    if (stage === "answer") {
      await released;
    }
    answered();
    return response;
  });
  return {
    async release() {
      release();
      await vi.waitFor(() => expect(answered).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 20));
    },
  };
}

export function refuseNext(
  method: string,
  status: number,
  code: string,
  path = "/",
) {
  const working = globalThis.fetch;
  let isArmed = true;
  vi.stubGlobal("fetch", async (request: Request) => {
    const isMatch =
      request.method === method && new URL(request.url).pathname.includes(path);
    if (!isArmed || !isMatch) {
      return working(request);
    }
    isArmed = false;
    return new Response(JSON.stringify({ code, status }), { status });
  });
}

export function pressEscapeBeforeItsEvent(dialog: HTMLElement) {
  dialog.removeAttribute("open");
  return () => dialog.dispatchEvent(new Event("close"));
}
