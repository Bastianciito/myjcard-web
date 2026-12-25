import { NextResponse, type NextRequest } from "next/server";

import {
  contentSecurityPolicy,
  createNonce,
  CSP_HEADER,
  NONCE_HEADER,
} from "@/lib/csp";
import { LOGIN_PATH } from "@/lib/paths";
import { hasSession } from "@/lib/session-cookie";

const IMAGE_OPTIMIZER = /^\/_next\/image\/?$/;
const OPEN_WITHOUT_SESSION =
  /^\/(?:login\/?|favicon\.ico|api(?:\/.*)?|_next\/.*)$/;
const SEE_OTHER = 303;

function forward(request: NextRequest, nonce: string, policy: string) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(NONCE_HEADER, nonce);
  requestHeaders.set(CSP_HEADER, policy);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

function respond(
  request: NextRequest,
  nonce: string,
  policy: string,
): NextResponse {
  const { pathname } = request.nextUrl;
  if (IMAGE_OPTIMIZER.test(pathname)) {
    return new NextResponse(null, { status: 404 });
  }
  return OPEN_WITHOUT_SESSION.test(pathname) ||
    hasSession(request.headers.get("cookie"))
    ? forward(request, nonce, policy)
    : NextResponse.redirect(new URL(LOGIN_PATH, request.url), SEE_OTHER);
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
