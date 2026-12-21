#!/usr/bin/env bash
set -euo pipefail

image="${1:?usage: scripts/image-smoke.sh IMAGE}"
name="myjcard-web-smoke-$$"
headers_one="$(mktemp)"
headers_two="$(mktemp)"
body="$(mktemp)"

cleanup() {
  docker rm --force --volumes "$name" >/dev/null 2>&1 || true
  rm -f "$headers_one" "$headers_two" "$body"
}
trap cleanup EXIT

fail() {
  printf 'image smoke test failed: %s\n' "$1" >&2
  docker logs "$name" >&2 || true
  exit 1
}

nonce_of() {
  tr -d '\r' <"$1" | sed -n "s/^content-security-policy: .*script-src 'self' 'nonce-\([A-Za-z0-9+/=]*\)'.*/\1/Ip"
}

docker run --detach --name "$name" \
  --read-only --cap-drop ALL --security-opt no-new-privileges:true \
  --tmpfs /app/.next/cache:rw,noexec,nosuid,nodev,size=64m,uid=1000,gid=1000,mode=0700 \
  --publish 127.0.0.1::3000 \
  --env MYJCARD_ENV=ci \
  --env LOG_LEVEL=info \
  --env OTEL_SDK_DISABLED=true \
  "$image" >/dev/null

port="$(docker port "$name" 3000/tcp | head -n 1 | sed 's/.*://')"
url="http://127.0.0.1:${port}/"

for _ in $(seq 1 30); do
  if curl --silent --fail --output /dev/null "$url"; then
    break
  fi
  sleep 1
done

status="$(curl --silent --dump-header "$headers_one" --output "$body" --write-out '%{http_code}' "$url")"
[[ "$status" == 200 ]] || fail "home page answered $status instead of 200"
curl --silent --dump-header "$headers_two" --output /dev/null "$url"

first_nonce="$(nonce_of "$headers_one")"
second_nonce="$(nonce_of "$headers_two")"
[[ -n "$first_nonce" ]] || fail "home page has no CSP nonce"
[[ "$first_nonce" != "$second_nonce" ]] || fail "CSP nonce repeats across requests"
grep -qi "^content-security-policy: default-src 'self'; script-src 'self' 'nonce-" "$headers_one" ||
  fail "CSP does not match the policy"
! grep -qi 'unsafe' "$headers_one" || fail "production CSP contains an unsafe source"
! grep -qi '^x-powered-by' "$headers_one" || fail "x-powered-by header is present"
grep -q "nonce=\"${first_nonce}\"" "$body" || fail "page scripts do not carry the response nonce"
! grep -o '<script[^>]*>' "$body" | grep -vq 'nonce=' || fail "a script tag has no nonce"

static_asset="$(grep -o '/_next/static/[^"]*\.css' "$body" | head -n 1)"
[[ -n "$static_asset" ]] || fail "page links no stylesheet"
[[ "$(curl --silent --output /dev/null --write-out '%{http_code}' "http://127.0.0.1:${port}${static_asset}")" == 200 ]] ||
  fail "static asset ${static_asset} is not served"
[[ "$(curl --silent --output /dev/null --write-out '%{http_code}' "http://127.0.0.1:${port}/robots.txt")" == 200 ]] ||
  fail "public/robots.txt is not served"

[[ "$(docker exec "$name" id -un)" == node ]] || fail "process does not run as user node"
[[ "$(docker inspect --format '{{.HostConfig.ReadonlyRootfs}}' "$name")" == true ]] ||
  fail "root filesystem is writable"
docker exec "$name" sh -c '! touch /app/probe 2>/dev/null' || fail "/app is writable"
docker exec "$name" sh -c '! touch /app/.next/probe 2>/dev/null' || fail "/app/.next is writable"
for tool in pnpm npm npx corepack yarn; do
  docker exec "$name" sh -c "! command -v $tool" >/dev/null || fail "$tool is present in the runtime image"
done
for package in typescript eslint vitest tailwindcss @tailwindcss/postcss; do
  docker exec "$name" sh -c "! test -e /app/node_modules/$package" || fail "$package leaked into the runtime image"
done
docker exec "$name" sh -c '! test -e /app/src && ! test -e /app/tests' || fail "sources leaked into the image"
docker exec "$name" test -f /app/LICENSE || fail "LICENSE is missing"

curl --silent --output /dev/null "http://127.0.0.1:${port}/_next/image?url=%2Frobots.txt&w=64&q=75"
sleep 1
! docker logs "$name" 2>&1 | grep -Eq 'unhandledRejection|EROFS|ENOENT|EACCES' ||
  fail "server hit a filesystem error under the read-only root"

printf 'image smoke test passed: %s\n' "$image"
