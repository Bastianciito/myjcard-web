# myjcard-web

Web client of myjcard, a personal spaced-repetition web app. Next.js (App Router), React and TypeScript, styled with Tailwind CSS and shadcn/ui.

Status: it has the login, the deck tree (`/decks`), the deck detail (`/decks/[id]`), the notes (`/notes`, `/notes/new`, `/notes/[id]`, text only) and the study presets (`/settings/presets`); the other screens, study included, arrive in later work. `/` redirects to `/decks`.

## Requirements

| Tool                                                         | Version                                      |
| ------------------------------------------------------------ | -------------------------------------------- |
| Node.js                                                      | 24 LTS, the image version (`.nvmrc`)         |
| [pnpm](https://pnpm.io)                                      | 10, pinned exactly by `packageManager`       |
| [`just`](https://just.systems)                               | 1.30 or newer                                |
| [`pre-commit`](https://pre-commit.com)                       | 4 or newer                                   |
| [`mkcert`](https://github.com/FiloSottile/mkcert) (Homebrew) | local HTTPS certificate for `just dev`       |
| Docker CLI on `PATH`                                         | only for `just image` and `just image-check` |

Install pnpm once, with its official installer or `npm install --global pnpm@10`. Inside this repository pnpm switches by itself to the exact version in `packageManager`. Corepack is not used.

```sh
nvm use
just hooks
just install
cp .env.example .env
just dev
```

pnpm is the only package manager. `pnpm install --frozen-lockfile` installs exactly what `pnpm-lock.yaml` locks and runs no dependency install scripts (`onlyBuiltDependencies` is empty). pnpm refuses versions published less than 7 days ago (`minimumReleaseAge`) when it chooses a version, for example in `pnpm add` or `pnpm update`, but not in a frozen install.

## Environment

| Variable                   | Local example           | Use                                                      |
| -------------------------- | ----------------------- | -------------------------------------------------------- |
| `MYJCARD_API_INTERNAL_URL` | `http://127.0.0.1:8000` | Server-side API calls and target of the dev-only rewrite |
| `MYJCARD_ENV`              | `local`                 | `env` label of every log line                            |
| `LOG_LEVEL`                | `debug`                 | pino level                                               |
| `OTEL_SDK_DISABLED`        | `true`                  | `true` skips OpenTelemetry                               |

There are no `NEXT_PUBLIC_*` variables: the browser always calls the relative `/api`. In development only, `next.config.ts` rewrites `/api/:path*` to `MYJCARD_API_INTERNAL_URL`.

`just dev` serves `https://localhost:3000`, bound to `localhost` only, with the certificate in `certificates/localhost.pem` and `certificates/localhost-key.pem` (ignored by Git). Next never downloads `mkcert`: install it with Homebrew, run `mkcert -install` once to trust its local certificate authority, then `mkcert -key-file certificates/localhost-key.pem -cert-file certificates/localhost.pem localhost 127.0.0.1 ::1`. In development the CSP adds only `'unsafe-eval'` to `script-src` for React's dev tooling.

`LOG_LEVEL` and `OTEL_SDK_DISABLED` ignore case and surrounding spaces; an empty value counts as unset. `LOG_LEVEL` and `MYJCARD_API_INTERNAL_URL` are checked at start-up: if the first is invalid, or the second is invalid or missing, the server answers 500 to every page.

Any `OTEL_SDK_DISABLED` value other than `true` leaves tracing on. Spans go to `OTEL_EXPORTER_OTLP_ENDPOINT` over HTTP/protobuf, and every string in a span is cut at its first `?`, so no query string is exported.

The server sends `traceparent` only to the origin in `MYJCARD_API_INTERNAL_URL`.

## Login

- `src/proxy.ts` sends every page without the `__Host-session` cookie to `/login`, without a return address. This is a convenience: the API decides on each request. The proxy never takes anyone away from `/login`, so a cookie that the API no longer accepts causes no loop.
- A form sent before React has loaded reaches the proxy, which drops it and shows `/login` with an explanation. The password never reaches the page, the URL or a log.
- After a 401, except the one of a wrong password, the browser asks `GET /api/v1/auth/me` once. The page stays, with its unsaved text, only if the answer is the same user it was opened for, for example after a new login in another tab; the change is never sent again by itself. Another user, an unknown one, an error or no answer load `/login` as a new page, which empties everything held in memory. On the server a 401 redirects.
- The app layout tells the browser which user the page was opened for. Every read of the session is compared with it, also the one for the CSRF token, so nothing of this page is sent with the session of another user.
- A logout that gets a 401 while the session is still good is not reported as done: the page stays and says so.
- The client adds the CSRF token to every `POST`, `PUT`, `PATCH` and `DELETE` of the browser except the login, and callers never handle it. It lives only in memory and comes from `GET /api/v1/auth/me`. After `csrf_invalid` the client reads it again and repeats the call once, only for the user of the page. A Server Component must never pass it to a Client Component, because it would end up in the HTML.
- A healthcheck must call `/login`: it needs no session or API, and answers 500 when `LOG_LEVEL` or `MYJCARD_API_INTERNAL_URL` is invalid, or the second is missing.

## Screens

- The preset of a deck is changed on its page (`/decks/[id]`).
- Server Components read the deck screens and the browser sends every change, then asks the router to render them again. The presets screen reads and writes in the browser.
- A change carries `If-Match` with the `version` that was read. After a 412 the screen reads the resource again, says what changed and waits for the user to repeat the change. Only the fields that the user changed are sent.
- The search of `/notes` lives in the URL (`?q=`, `?cursor=`), so the server can render it. No log keeps it: Caddy drops the query of each request, spans are cut at their first `?` and the web logs route templates.
- Fields and tags are edited as plain text and no HTML of the API is put in a page. A `media:` reference stays as written until the card renderer exists.
- An edit that would leave cards without front names them first, and only the confirmation sends `delete_cards`.
- While a note has unsaved text, a reload, a link, the Back button and the logout ask first. `src/instrumentation-client.ts` listens to Back before the router does. A forced way to `/login` asks nothing.
- The errors of the API are translated by their `code` and field (`src/messages/es.ts`); the English texts of the API are never shown.
- Colours follow the light or dark setting of the system.

## End-to-end tests

```sh
just browsers
just e2e
```

`just browsers` downloads Chromium and WebKit for Playwright; no package runs an install script. Playwright checks no hash of what it downloads, so the recipe refuses to run while `PLAYWRIGHT_DOWNLOAD_HOST`, a per-browser `PLAYWRIGHT_*_DOWNLOAD_HOST` or their `npm_config_*` forms are set, or with `NODE_TLS_REJECT_UNAUTHORIZED=0`. `just e2e` runs `next build` and `next start`, puts an HTTPS front with a throwaway certificate before it (it needs `openssl`), so the `__Host-` session cookie works as in production in both browsers, and answers the API with `tests/support/fake-api.ts`: the browser's calls through `page.route`, the server's through a local port. It uses ports 3110 to 3112. The unit tests use the same fake API.

The WebKit of Playwright 1.66.1 crashes when it opens a page on macOS 26.0.1; run that project on Linux there (`just e2e` runs both).

## API client

`openapi/openapi.json` is an unchanged copy of the contract that `myjcard-api` commits, and `src/lib/api/schema.d.ts` holds the types generated from it. Never edit either by hand. To move to another version of the contract:

1. Copy `openapi.json` from the chosen commit or release of `myjcard-api` over `openapi/openapi.json`, and name that commit or release in the commit message.
2. Run `pnpm gen:api` and commit both files. `just check` fails while the types do not match the contract.

`scripts/generate-api-types.mjs` writes those types with Node alone. It knows the parts of OpenAPI that `myjcard-api` uses, and refuses any other with the place in the document, without writing anything. When the contract starts to use a new part, add it to `scripts/api-types` with a test.

It refuses FastAPI's default 422 answer (`HTTPValidationError`), which FastAPI adds to every route with parameters or a body, because a field of its schema has no type. Such a route must declare `Problem` for 422 in `myjcard-api`.

A field with a default, which the contract does not list as required, is typed by who uses its component, directly or through other components. FastAPI leaves a default of `None` out of the contract, so such a field is always optional:

| Used by                                 | The field is | Because                                                                      |
| --------------------------------------- | ------------ | ---------------------------------------------------------------------------- |
| Requests only                           | optional     | The API fills it in                                                          |
| Responses only                          | required     | The API always sends it, unless a route excludes unset or default fields     |
| Requests and responses, or no operation | optional     | One type serves both sides, so the code that reads it checks for `undefined` |

For exact types on both sides, use two models in `myjcard-api`, one for the request and one for the response. The field that a `discriminator` reads is always required, because the API needs it to choose the alternative.

`apiClient()` from `@/lib/api/client` is the only way to call the API, in Server and Client Components:

```ts
const { data, error } = await apiClient().GET("/api/v1/healthz");
```

- Paths are those of the contract and already start with `/api/v1`. The server calls `MYJCARD_API_INTERNAL_URL` and forwards only the session cookie; the browser calls its own origin. Neither follows a redirect, and a call cannot change its origin.
- An answer with an error status returns the problem in `error`. A call that cannot be built, a failed connection or a body that is not JSON throws an `ApiCallError`, which names the call and the status or error code but never quotes the response or a parameter, so no card content reaches a log or a span.
- `parseAs: "stream"` is refused, because an error in the middle of a stream quotes the response.

## Recipes

| Recipe             | Does                                                                                                                   |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `just check`       | Lockfile guard, frozen install, eslint, prettier, `tsc`, generated API types, vitest with 70 % coverage, pre-commit    |
| `just browsers`    | Downloads the browsers of the end-to-end tests                                                                         |
| `just e2e`         | Playwright in Chromium and WebKit against a simulated API, with axe-core; not part of `just check`                     |
| `just build`       | `next build` with `output: "standalone"`                                                                               |
| `just image`       | Builds `myjcard-web:local`                                                                                             |
| `just image-check` | Builds the image and runs it read-only as `node`, checking the redirect to the login, the login page and its CSP nonce |

`just check` fails if `package-lock.json`, `npm-shrinkwrap.json`, `yarn.lock` or a Bun lockfile appears, and if any comment reaches the code or configuration. The shared `no-comments` hook of [`myjcard-ci`](https://github.com/Bastianciito/myjcard-ci) checks configuration, scripts and styles, and its `no-private-files` hook refuses agent guides and internal documents. For JavaScript and TypeScript, the local eslint rule `local/no-comments` accepts only a one-line `// eslint-disable-next-line <rule> -- <reason>` (never naming `local/no-comments`), `// @ts-expect-error <reason>` and the shebang. `just lint` also runs `eslint --config eslint.comments.config.mjs --no-inline-config .`, which runs only `local/no-comments` over the same files and ignores every inline ESLint directive, so no `eslint-disable` comment can switch the rule off.

The local eslint rule `local/no-logger-interpolation` bans printf-style arguments in logger calls, because redaction works by field name: write `logger.info("deck.opened")` or `logger.info({ extra: { count } }, "deck.opened")`, never `logger.info("deck %s", name)`. Only `src/lib/logger.ts` may import `pino`; give any new logger factory a name ending in `Logger`, so the rule sees it. To log an error with a constant event, write `logger.error({ err: error }, EVENT)`: the rule rejects `logger.error(error, EVENT)` when it cannot see that `error` is not a message.

The image runs with a read-only root filesystem and no `tmpfs`: image optimisation is off (media comes from `/api/v1/media`), `sharp` is left out of the standalone output and the proxy answers `/_next/image` with 404. The runtime image has no `npm`, `apt`, `dpkg` or `su` and no setuid bit, setgid bit or file capability; the package database in `/var/lib/dpkg` stays because image scanners read it. The Docker image installs pnpm only after checking the tarball against the `sha512` in `packageManager`.

## Continuous integration and releases

The workflows call the shared ones of `myjcard-ci`, pinned by commit:

- **`ci.yml`** runs on every pull request: the gate of the repository, which includes `just check`, and the build, test and scan of the image.
- **`release.yml`** runs on `main`, every week and by hand. `release-please` keeps a release pull request open; merging it publishes the signed image with that version. The weekly run also scans the published image.

A commit of type `feat`, `fix`, `deps`, `perf`, `refactor`, `revert` or `build` causes a release. The types `ci`, `docs`, `style`, `test` and `chore` do not, so never use them for a change of the image.

Dependabot proposes updates every week. A new Node.js version in the `Dockerfile` also needs the same version in `.nvmrc`, by hand: a test fails until both match.

### A security update that the 7-day wait blocks

When it chooses a version, pnpm refuses those published less than 7 days ago. Dependabot may therefore open no pull request for a security update, above all of an indirect dependency, and leave only the alert. Then, in a pull request that links the advisory:

1. Add the exact version that fixes it to `pnpm-workspace.yaml`, together with the packages released with it. For `next`:

   ```yaml
   minimumReleaseAgeExclude:
     - next@16.5.3
     - "@next/env@16.5.3"
     - "@next/swc-darwin-arm64@16.5.3"
     - "@next/swc-darwin-x64@16.5.3"
     - "@next/swc-linux-arm64-gnu@16.5.3"
     - "@next/swc-linux-arm64-musl@16.5.3"
     - "@next/swc-linux-x64-gnu@16.5.3"
     - "@next/swc-linux-x64-musl@16.5.3"
     - "@next/swc-win32-arm64-msvc@16.5.3"
     - "@next/swc-win32-x64-msvc@16.5.3"
   ```

   - To find those packages, run `pnpm view <package>@<version> dependencies optionalDependencies` and take the ones of the same release.
   - If one is missing, step 2 fails with `ERR_PNPM_NO_MATURE_MATCHING_VERSION` and names it. It names only one each time.
   - pnpm then suggests adding the package name alone. Do not: a test accepts only exact versions.

2. Update the package, and check that `pnpm-lock.yaml` holds that version and no other unexpected change:
   - **A direct dependency**, listed in `package.json`: `pnpm update <package>@<version>`. The other form changes nothing here, because every direct dependency is pinned exactly.
   - **An indirect dependency**: `pnpm update --depth Infinity <package>`. If the lockfile does not get that version, find the parent package with `pnpm why <package>` and the range it asks for with `pnpm view <parent>@<version> dependencies`:
     - The range allows the version: go straight to `overrides`, as below.
     - The range does not allow it: update the parent. If no fixed parent exists, use `overrides`.

   For `overrides`, keep the exclusion of step 1, add the entry to `pnpm-workspace.yaml` and run `pnpm install`. A test refuses it on purpose, so change that test in the same reviewed pull request:

   ```yaml
   overrides:
     "jsdom>lru-cache": 11.6.6
   ```

3. Run `just check`, and have the pull request reviewed.
4. Remove the exclusions once the versions are 7 days old, and an override once the parent package no longer needs it.

**CI does not enforce the wait**: pnpm applies it when it chooses a version, and a frozen install accepts whatever the lockfile holds. So read every change of `pnpm-lock.yaml`, and check the publication date of each new version.

## Contributing

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org). Secrets never enter the repository: `gitleaks` scans every commit.

## License

Licensed under the [GNU Affero General Public License v3.0](LICENSE).
