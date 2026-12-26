import { NextResponse, type NextRequest } from "next/server";

import {
  contentSecurityPolicy,
  createNonce,
  CSP_HEADER,
  NONCE_HEADER,
} from "@/lib/csp";
import { LOGIN_PATH, LOGIN_SENT_EARLY_PATH } from "@/lib/paths";
import { hasSession } from "@/lib/session-cookie";

const IMAGE_OPTIMIZER = /^\/_next\/image\/?$/;
const LOGIN = /^\/login\/?$/;
const OPEN_WITHOUT_SESSION =
  /^\/(?:login\/?|favicon\.ico|api(?:\/.*)?|_next\/.*)$/;
const SEE_OTHER = 303;

function forward(request: NextRequest, nonce: string, policy: string) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(NONCE_HEADER, nonce);
  requestHeaders.set(CSP_HEADER, policy);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

function seeOther(request: NextRequest, path: string): NextResponse {
  return NextResponse.redirect(new URL(path, request.url), SEE_OTHER);
}

function isDecodable(path: string): boolean {
  try {
    decodeURIComponent(path);
    return true;
  } catch {
    return false;
  }
}

function respond(
  request: NextRequest,
  nonce: string,
  policy: string,
): NextResponse {
  const { pathname } = request.nextUrl;
  if (IMAGE_OPTIMIZER.test(pathname) || !isDecodable(pathname)) {
    return new NextResponse(null, { status: 404 });
  }
  if (LOGIN.test(pathname) && request.method === "POST") {
    return seeOther(request, LOGIN_SENT_EARLY_PATH);
  }
  return OPEN_WITHOUT_SESSION.test(pathname) ||
    hasSession(request.headers.get("cookie"))
    ? forward(request, nonce, policy)
    : seeOther(request, LOGIN_PATH);
}

export function proxy(request: NextRequest): NextResponse {
  const nonce = createNonce();
  const policy = contentSecurityPolicy(nonce, process.env.NODE_ENV);
  const response = respond(request, nonce, policy);
  response.headers.set(CSP_HEADER, policy);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static/|robots\\.txt$).*)"],
};
