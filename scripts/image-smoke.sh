#!/usr/bin/env bash
set -euo pipefail

image="${1:?usage: scripts/image-smoke.sh IMAGE}"
name="myjcard-web-smoke-$$"
invalid_name="myjcard-web-smoke-invalid-$$"
receiver_name="myjcard-web-smoke-otlp-$$"
traced_name="myjcard-web-smoke-traced-$$"
capability_name="myjcard-web-smoke-capability-$$"
containers=("$name" "$invalid_name" "$invalid_name-no-api" "$invalid_name-bad-api" "$traced_name" "$receiver_name" "$capability_name")
work="$(mktemp -d)"

cleanup() {
  docker rm --force --volumes "${containers[@]}" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

fail() {
  printf 'image smoke test failed: %s\n' "$1" >&2
  for container in "${containers[@]}"; do
    docker logs "$container" >&2 2>/dev/null || true
  done
  exit 1
}

session=(--header 'cookie: __Host-session=smoke')
hardening=(--read-only --cap-drop ALL --security-opt "no-new-privileges:true")

run_hardened() {
  local container="$1"
  shift
  docker run --detach --name "$container" "${hardening[@]}" \
    --publish 127.0.0.1::3000 \
    --env MYJCARD_API_INTERNAL_URL=http://127.0.0.1:9 \
    --env MYJCARD_ENV=ci \
    --env OTEL_SDK_DISABLED=true \
    "$@" "$image" >/dev/null
}

run_otlp_receiver() {
  docker run --detach --name "$receiver_name" "${hardening[@]}" \
    --publish 127.0.0.1::3000 "$image" node --eval '
      require("node:http").createServer((request, response) => {
        const chunks = [];
        request.on("data", (chunk) => chunks.push(chunk)).on("end", () => {
          const text = Buffer.concat(chunks).toString("latin1");
          console.log(request.url, text.replace(/[^\x20-\x7e]+/g, " "));
          response.end();
        });
      }).listen(4318, "127.0.0.1", () => console.log("receiver ready"));
    ' >/dev/null
}

run_traced() {
  docker run --detach --name "$traced_name" "${hardening[@]}" \
    --network "container:$receiver_name" \
    --env MYJCARD_API_INTERNAL_URL=http://127.0.0.1:9 \
    --env MYJCARD_ENV=ci \
    --env OTEL_SDK_DISABLED=false \
    --env OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4318 \
    --env OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf \
    "$image" >/dev/null
}

capability_scan='
  use strict;
  use warnings;
  use POSIX ();
  my %numbers = (x86_64 => [195, 189], aarch64 => [12, 6]);
  my $machine = (POSIX::uname())[4];
  my $calls = $numbers{$machine} or die "unsupported machine $machine\n";
  my ($list, $set) = @$calls;
  my ($mode, $target) = @ARGV;
  my $name = "security.capability";
  if ($mode eq "plant") {
    my $value = pack("V5", 0x02000000, 1 << 10, 0, 0, 0);
    syscall($set, $target, $name, $value, length $value, 0) == 0 or die "plant: $!\n";
    exit 0;
  }
  my $device = (lstat $target)[0] // die "$target: $!\n";
  my $scanned = 0;
  $/ = "\0";
  while (my $path = <STDIN>) {
    chomp $path;
    my $found = (lstat $path)[0] // die "$path: $!\n";
    next if $found != $device;
    my $names = "\0" x 65536;
    my $length = syscall($list, $path, $names, 65536);
    die "$path: $!\n" if $length < 0;
    $scanned++;
    print "$path\n" if grep { $_ eq $name } split /\0/, substr($names, 0, $length);
  }
  die "only $scanned entries scanned\n" if $scanned < 1000;
'

run_capability_container() {
  docker run --detach --name "$capability_name" --user 0 --network none \
    --cap-drop ALL --cap-add DAC_OVERRIDE --cap-add SETFCAP \
    --security-opt "no-new-privileges:true" \
    --entrypoint sleep "$image" 300 >/dev/null
}

list_capabilities() {
  docker exec --env "scan=$capability_scan" "$capability_name" bash -o pipefail -c \
    'find / -xdev -print0 | perl -e "$scan" list /'
}

plant_capability() {
  docker exec --env "scan=$capability_scan" "$capability_name" bash -euo pipefail -c '
    deepest="$(find /app -xdev -type d -printf "%d %p\n" | sort -n | tail -n 1 | cut -d " " -f 2-)"
    probe="$deepest/capability-probe"
    touch "$probe"
    perl -e "$scan" plant "$probe"
    printf "%s\n" "$probe"
  '
}

wait_for_log() {
  local container="$1" pattern="$2"
  for _ in $(seq 1 60); do
    if logs_match "$container" "$pattern"; then
      return 0
    fi
    sleep 0.5
  done
  return 1
}

nonce_of() {
  tr -d '\r' <"$1" | sed -n "s/^content-security-policy: .*script-src 'self' 'nonce-\([A-Za-z0-9+/=]*\)'.*/\1/Ip"
}

fetch() {
  local path="$1" headers="$2" body="$3"
  shift 3
  curl --silent --dump-header "$headers" --output "$body" --write-out '%{http_code}' "$@" "${base}${path}"
}

logs_match() {
  local container="$1" pattern="$2" logs
  logs="$(docker logs "$container" 2>&1)"
  grep -Eq -e "$pattern" <<<"$logs"
}

has_csp_nonce() {
  [[ -n "$(nonce_of "$1")" ]]
}

run_hardened "$name" --env LOG_LEVEL=info

docker export --output "$work/rootfs.tar" "$name" || fail "the image filesystem could not be exported"
tar -tf "$work/rootfs.tar" >"$work/files.txt" || fail "the image file list could not be read"
grep -Eq '(^|/)app/server\.js$' "$work/files.txt" || fail "the image file list is incomplete"
system_tools="$(grep -E '(^|/)s?bin/(apt|apt-[^/]*|dpkg|dpkg-[^/]*|su)$' "$work/files.txt" || true)"
[[ -z "$system_tools" ]] || fail "system tools are present in the runtime image: ${system_tools//$'\n'/ }"
package_helpers="$(grep -E '^(\./)?(usr/(local/)?)?lib(exec|32|64)?/([^/]+/)?(apt|dpkg)/' "$work/files.txt" || true)"
[[ -z "$package_helpers" ]] || fail "apt or dpkg helpers are present in the runtime image:"$'\n'"$package_helpers"
tar -tvf "$work/rootfs.tar" >"$work/modes.txt" || fail "the image file modes could not be read"
rm "$work/rootfs.tar"
[[ "$(wc -l <"$work/modes.txt")" -eq "$(wc -l <"$work/files.txt")" ]] || fail "the image file modes are incomplete"
package_programs="$(awk '$1 ~ /^[-h].*[xs]/ { sub(/ link to .*/, ""); print $NF }' "$work/modes.txt" | grep -Ev '(^|/)var/lib/dpkg/info/' | grep -E '(^|/)(apt|dpkg)([.-][^/]*)?$' || true)"
[[ -z "$package_programs" ]] || fail "apt or dpkg programs are present in the runtime image:"$'\n'"$package_programs"
special_modes="$(grep -E '^(.{3}|.{6})[sS]' "$work/modes.txt" || true)"
[[ -z "$special_modes" ]] || fail "setuid or setgid bits are set in the runtime image:"$'\n'"$special_modes"
run_capability_container
capabilities="$(list_capabilities)" || fail "the file capabilities could not be read"
[[ -z "$capabilities" ]] || fail "file capabilities are set in the runtime image:"$'\n'"$capabilities"
planted="$(plant_capability)" || fail "no capability could be planted to test the scan"
[[ -n "$planted" && "$(list_capabilities)" == "$planted" ]] ||
  fail "the capability scan missed a planted capability"
docker exec "$name" test -s /var/lib/dpkg/status || fail "the package database that image scanners read is missing"
base="http://127.0.0.1:$(docker port "$name" 3000/tcp | head -n 1 | sed 's/.*://')"

ready=false
for _ in $(seq 1 60); do
  if logs_match "$name" 'Ready in'; then
    ready=true
    break
  fi
  [[ "$(docker inspect --format '{{.State.Running}}' "$name")" == true ]] || fail "container exited before it was ready"
  sleep 0.5
done
[[ "$ready" == true ]] || fail "server did not log readiness within 30 s"

status="$(fetch / "$work/redirect.headers" /dev/null)"
[[ "$status" == 303 ]] || fail "home page answered $status instead of 303 without a session"
tr -d '\r' <"$work/redirect.headers" | grep -qix 'location: /login' || fail "home page does not lead to /login without a session"
has_csp_nonce "$work/redirect.headers" || fail "redirect to /login has no CSP"

status="$(fetch /login "$work/login.headers" "$work/login.html")"
[[ "$status" == 200 ]] || fail "login page answered $status instead of 200"
grep -Eq '<form[^>]* method="post"' "$work/login.html" || fail "login form does not use method post"
[[ "$(fetch /login "$work/expired.headers" /dev/null "${session[@]}")" == 200 ]] || fail "login page is closed to a visitor with a cookie"
status="$(fetch /login "$work/early.headers" "$work/early.html" --location --data 'username=ana&password=PASSWORD_LEAK')"
[[ "$status" == 200 ]] || fail "a login form sent without JavaScript answered $status"
tr -d '\r' <"$work/early.headers" | grep -qix 'location: /login?sent=early' || fail "a login form sent without JavaScript is not explained"
! grep -q 'PASSWORD_LEAK' "$work/early.headers" "$work/early.html" || fail "a password sent without JavaScript came back"
! logs_match "$name" 'PASSWORD_LEAK' || fail "a password reached the log"
fetch /login "$work/again.headers" /dev/null >/dev/null

first_nonce="$(nonce_of "$work/login.headers")"
[[ -n "$first_nonce" ]] || fail "login page has no CSP nonce"
[[ "$first_nonce" != "$(nonce_of "$work/again.headers")" ]] || fail "CSP nonce repeats across requests"
grep -qi "^content-security-policy: default-src 'self'; script-src 'self' 'nonce-[A-Za-z0-9+/=]*'; img-src 'self' blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'" "$work/login.headers" ||
  fail "CSP does not match §8.6"
! grep -qi 'unsafe' "$work/login.headers" || fail "production CSP contains an unsafe source"
! grep -qi '^x-powered-by' "$work/login.headers" || fail "x-powered-by header is present"
grep -q "nonce=\"${first_nonce}\"" "$work/login.html" || fail "page scripts do not carry the response nonce"
script_tags="$(grep -o '<script[^>]*>' "$work/login.html" || true)"
[[ -n "$script_tags" ]] || fail "login page has no script tags"
unsigned_tags="$(grep -v 'nonce=' <<<"$script_tags" || true)"
[[ -z "$unsigned_tags" ]] || fail "a script tag has no nonce: ${unsigned_tags%%$'\n'*}"

stylesheet="$(grep -o '/_next/static/[^"]*\.css' "$work/login.html" | head -n 1)"
[[ -n "$stylesheet" ]] || fail "page links no stylesheet"
[[ "$(fetch "$stylesheet" "$work/css.headers" "$work/page.css")" == 200 ]] || fail "stylesheet $stylesheet is not served"
for utility in '.min-h-dvh{min-height:100dvh}' '.bg-primary{background-color:var(--primary)}' '.text-muted-foreground{'; do
  grep -qF -e "$utility" "$work/page.css" || fail "stylesheet lacks compiled Tailwind output $utility"
done
[[ "$(fetch /robots.txt "$work/robots.headers" /dev/null)" == 200 ]] || fail "public/robots.txt is not served"

for path in /favicon.ico /api/v1/decks /api /missing; do
  [[ "$(fetch "$path" "$work/404.headers" "$work/404.html" "${session[@]}")" == 404 ]] || fail "$path did not answer 404"
  has_csp_nonce "$work/404.headers" || fail "404 page for $path has no CSP"
done

for header in 'purpose: prefetch' 'next-router-prefetch: 1'; do
  fetch /missing "$work/prefetch.headers" "$work/prefetch.html" \
    "${session[@]}" --header "$header" --header "content-security-policy: script-src 'nonce-attacker'" >/dev/null
  has_csp_nonce "$work/prefetch.headers" || fail "prefetch request ($header) got no CSP"
  ! grep -q 'attacker' "$work/prefetch.headers" "$work/prefetch.html" || fail "client CSP nonce was reused ($header)"
done

[[ "$(fetch '/_next/image?url=%2Frobots.txt&w=64&q=75' "$work/image.headers" /dev/null)" != 200 ]] ||
  fail "image optimizer answered although images are unoptimized"

[[ "$(docker exec "$name" id -un)" == node ]] || fail "process does not run as user node"
[[ "$(docker inspect --format '{{.HostConfig.ReadonlyRootfs}}' "$name")" == true ]] ||
  fail "root filesystem is writable"
[[ "$(docker inspect --format '{{len .HostConfig.Tmpfs}}' "$name")" == 0 ]] || fail "container needs a tmpfs"
docker exec "$name" sh -c '! touch /app/probe 2>/dev/null' || fail "/app is writable"
docker exec "$name" sh -c '! touch /app/.next/probe 2>/dev/null' || fail "/app/.next is writable"
for tool in pnpm npm npx corepack yarn; do
  docker exec "$name" sh -c "! command -v $tool" >/dev/null || fail "$tool is present in the runtime image"
done
for package in typescript eslint vitest tailwindcss @tailwindcss/postcss sharp; do
  docker exec "$name" sh -c "! test -e /app/node_modules/$package" || fail "$package leaked into the runtime image"
done
docker exec "$name" sh -c '! ls /app/node_modules/.pnpm | grep -Eq "^(sharp|@img\+)"' || fail "sharp leaked into the runtime image"
docker exec "$name" sh -c '! test -e /app/src && ! test -e /app/tests' || fail "sources leaked into the image"
docker exec "$name" test -f /app/LICENSE || fail "LICENSE is missing"

for _ in $(seq 1 10); do
  ! logs_match "$name" 'unhandledRejection|EROFS|ENOENT|EACCES' ||
    fail "server hit a filesystem error under the read-only root"
  sleep 0.2
done

check_refused() {
  local container="$1" setting="$2" rejected=false address status
  run_hardened "$container" --env "$setting"
  address="http://127.0.0.1:$(docker port "$container" 3000/tcp | head -n 1 | sed 's/.*://')/login"
  for _ in $(seq 1 60); do
    status="$(curl --silent --output /dev/null --write-out '%{http_code}' "$address" || true)"
    [[ "$status" != 200 ]] || fail "server served pages with $setting"
    if logs_match "$container" "${setting%%=*} must be"; then
      rejected=true
      break
    fi
    sleep 0.5
  done
  [[ "$rejected" == true ]] || fail "$setting was not reported"
  [[ "$(curl --silent --output /dev/null --write-out '%{http_code}' "$address")" == 500 ]] ||
    fail "server with $setting did not refuse requests"
}

check_refused "$invalid_name" LOG_LEVEL=verbose
check_refused "$invalid_name-no-api" MYJCARD_API_INTERNAL_URL=
check_refused "$invalid_name-bad-api" MYJCARD_API_INTERNAL_URL=api:8000

run_otlp_receiver
wait_for_log "$receiver_name" 'receiver ready' || fail "OTLP receiver did not start"
run_traced
wait_for_log "$traced_name" 'Ready in' || fail "traced server did not log readiness within 30 s"
base="http://127.0.0.1:$(docker port "$receiver_name" 3000/tcp | head -n 1 | sed 's/.*://')"
for path in '/?q=QUERY_LEAK' '/login?q=QUERY_LEAK' '/missing?q=QUERY_LEAK' '/api/v1/notes?q=QUERY_LEAK' '/_next/image?url=%2FQUERY_LEAK' '/?_rsc=QUERY_LEAK'; do
  fetch "$path" /dev/null /dev/null "${session[@]}" --header 'referer: https://localhost/?q=QUERY_LEAK' >/dev/null
  fetch "$path" /dev/null /dev/null "${session[@]}" --header 'rsc: 1' >/dev/null
done
fetch /last-traced-request /dev/null /dev/null "${session[@]}" >/dev/null
wait_for_log "$receiver_name" '^/v1/traces .*http\.target.*/last-traced-request' ||
  fail "no span reached the OTLP receiver with OTEL_SDK_DISABLED=false"
logs_match "$receiver_name" 'http\.target.*/missing' || fail "earlier requests were not traced"
! logs_match "$receiver_name" 'QUERY_LEAK' || fail "an exported span carries a query string"

printf 'image smoke test passed: %s\n' "$image"
