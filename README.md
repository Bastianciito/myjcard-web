# myjcard-web

Web client of myjcard, a personal spaced-repetition web app. Next.js (App Router), React and TypeScript, styled with Tailwind CSS and shadcn/ui.

Status: skeleton. It renders a home page and wires the tooling, logging, tracing and the Content Security Policy; screens arrive in later work.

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

pnpm is the only package manager. `pnpm install --frozen-lockfile` installs exactly what `pnpm-lock.yaml` locks, only versions published at least 7 days ago (`minimumReleaseAge`), and runs no dependency install scripts (`onlyBuiltDependencies` is empty).

## Environment

| Variable                   | Local example           | Use                                                      |
| -------------------------- | ----------------------- | -------------------------------------------------------- |
| `MYJCARD_API_INTERNAL_URL` | `http://127.0.0.1:8000` | Server-side API calls and target of the dev-only rewrite |
| `MYJCARD_ENV`              | `local`                 | `env` label of every log line                            |
| `LOG_LEVEL`                | `debug`                 | pino level                                               |
| `OTEL_SDK_DISABLED`        | `true`                  | `true` skips OpenTelemetry                               |

There are no `NEXT_PUBLIC_*` variables: the browser always calls the relative `/api`. In development only, `next.config.ts` rewrites `/api/:path*` to `MYJCARD_API_INTERNAL_URL`.

`just dev` serves `https://localhost:3000`, bound to `localhost` only, with the certificate in `certificates/localhost.pem` and `certificates/localhost-key.pem` (ignored by Git). Next never downloads `mkcert`: install it with Homebrew, run `mkcert -install` once to trust its local certificate authority, then `mkcert -key-file certificates/localhost-key.pem -cert-file certificates/localhost.pem localhost 127.0.0.1 ::1`. In development the CSP adds only `'unsafe-eval'` to `script-src` for React's dev tooling.

`LOG_LEVEL` and `OTEL_SDK_DISABLED` ignore case and surrounding spaces; an empty value counts as unset. An invalid `LOG_LEVEL` stops the server from serving pages at start-up.

Any `OTEL_SDK_DISABLED` value other than `true` leaves tracing on. Spans go to `OTEL_EXPORTER_OTLP_ENDPOINT` over HTTP/protobuf, and every string in a span is cut at its first `?`, so no query string is exported.

## Recipes

| Recipe             | Does                                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `just check`       | Lockfile guard, frozen install, eslint, prettier, `tsc`, vitest with 70 % coverage, pre-commit |
| `just build`       | `next build` with `output: "standalone"`                                                       |
| `just image`       | Builds `myjcard-web:local`                                                                     |
| `just image-check` | Builds the image and runs it read-only as `node`, checking the home page and its CSP nonce     |

`just check` fails if `package-lock.json`, `npm-shrinkwrap.json`, `yarn.lock` or a Bun lockfile appears, and if any comment reaches the code or configuration. The shared `no-comments` hook of [`myjcard-ci`](https://github.com/Bastianciito/myjcard-ci) checks configuration, scripts and styles, and its `no-private-files` hook refuses agent guides and internal documents. For JavaScript and TypeScript, the local eslint rule `local/no-comments` accepts only a one-line `// eslint-disable-next-line <rule> -- <reason>` (never naming `local/no-comments`), `// @ts-expect-error <reason>` and the shebang. `just lint` also runs `eslint --config eslint.comments.config.mjs --no-inline-config .`, which runs only `local/no-comments` over the same files and ignores every inline ESLint directive, so no `eslint-disable` comment can switch the rule off.

The local eslint rule `local/no-logger-interpolation` bans printf-style arguments in logger calls, because redaction works by field name: write `logger.info("deck.opened")` or `logger.info({ extra: { count } }, "deck.opened")`, never `logger.info("deck %s", name)`. To log an error with a constant event, write `logger.error({ err: error }, EVENT)`: the rule rejects `logger.error(error, EVENT)` when it cannot see that `error` is not a message.

The image runs with a read-only root filesystem and no `tmpfs`: image optimisation is off (media comes from `/api/v1/media`), `sharp` is left out of the standalone output and the proxy answers `/_next/image` with 404. The runtime image has no `npm`, `apt`, `dpkg` or `su` and no setuid bit, setgid bit or file capability; the package database in `/var/lib/dpkg` stays because image scanners read it. The Docker image installs pnpm only after checking the tarball against the `sha512` in `packageManager`.

## Continuous integration and releases

The workflows call the shared ones of `myjcard-ci`, pinned by commit:

- **`ci.yml`** runs on every pull request: the gate of the repository, which includes `just check`, and the build, test and scan of the image.
- **`release.yml`** runs on `main`, every week and by hand. `release-please` keeps a release pull request open; merging it publishes the signed image with that version. The weekly run also scans the published image.

A commit of type `feat`, `fix`, `deps`, `perf`, `refactor`, `revert` or `build` causes a release. The types `ci`, `docs`, `style`, `test` and `chore` do not, so never use them for a change of the image.

Dependabot proposes updates every week. A new Node.js version in the `Dockerfile` also needs the same version in `.nvmrc`, by hand: a test fails until both match.

## Contributing

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org). Secrets never enter the repository: `gitleaks` scans every commit.

## License

Licensed under the [GNU Affero General Public License v3.0](LICENSE).
