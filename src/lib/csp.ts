export const CSP_HEADER = "Content-Security-Policy";
export const NONCE_HEADER = "x-nonce";

const NONCE_BYTES = 16;

export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
  return btoa(String.fromCharCode(...bytes));
}

function scriptSources(nonce: string, nodeEnv: string | undefined): string {
  const sources = ["'self'", `'nonce-${nonce}'`];
  if (nodeEnv === "development") {
    sources.push("'unsafe-eval'");
  }
  return sources.join(" ");
}

export function contentSecurityPolicy(
  nonce: string,
  nodeEnv: string | undefined,
): string {
  return [
    "default-src 'self'",
    `script-src ${scriptSources(nonce, nodeEnv)}`,
    "img-src 'self' blob:",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");
}
