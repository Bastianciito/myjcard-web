import { NextResponse, type NextRequest } from "next/server";

import {
  contentSecurityPolicy,
  createNonce,
  CSP_HEADER,
  NONCE_HEADER,
} from "@/lib/csp";

const IMAGE_OPTIMIZER = /^\/_next\/image\/?$/;

function forward(request: NextRequest, nonce: string, policy: string) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(NONCE_HEADER, nonce);
  requestHeaders.set(CSP_HEADER, policy);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export function proxy(request: NextRequest): NextResponse {
  const nonce = createNonce();
  const policy = contentSecurityPolicy(nonce, process.env.NODE_ENV);
  const response = IMAGE_OPTIMIZER.test(request.nextUrl.pathname)
    ? new NextResponse(null, { status: 404 })
    : forward(request, nonce, policy);
  response.headers.set(CSP_HEADER, policy);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static/|robots\\.txt$).*)"],
};
