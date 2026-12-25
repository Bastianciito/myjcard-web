const SESSION_PREFIX = "__Host-session=";
const LEADING_COOKIE_SPACE = /^[ \t]+/;

export function sessionPair(cookieHeader: string | null): string | undefined {
  const pairs = (cookieHeader ?? "")
    .split(";")
    .map((pair) => pair.replace(LEADING_COOKIE_SPACE, ""))
    .filter((pair) => pair.startsWith(SESSION_PREFIX));
  return pairs.length === 1 ? pairs[0] : undefined;
}

export function hasSession(cookieHeader: string | null): boolean {
  const pair = sessionPair(cookieHeader);
  return pair !== undefined && pair !== SESSION_PREFIX;
}
