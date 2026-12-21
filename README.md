# myjcard-web

Web client of myjcard, a personal spaced-repetition web app. Next.js (App Router), React and TypeScript, styled with Tailwind CSS and shadcn/ui.

Status: skeleton. It renders a home page and wires the tooling, logging, tracing and the Content Security Policy; screens arrive in later work.

## Requirements

| Tool                                   | Version                                      |
| -------------------------------------- | -------------------------------------------- |
| Node.js                                | 24 LTS (`.nvmrc`, `engines.node`)            |
| [pnpm](https://pnpm.io)                | 10, pinned exactly by `packageManager`       |
| [`just`](https://just.systems)         | 1.30 or newer                                |
| [`pre-commit`](https://pre-commit.com) | 4 or newer                                   |
| Docker                                 | only for `just image` and `just image-check` |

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

`just dev` runs `next dev --experimental-https` on `https://localhost:3000`. On first use Next downloads `mkcert` and installs a local certificate authority into the system trust store, which can ask for your password.

## Recipes

| Recipe             | Does                                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `just check`       | Lockfile guard, frozen install, eslint, prettier, `tsc`, vitest with 70 % coverage, pre-commit |
| `just build`       | `next build` with `output: "standalone"`                                                       |
| `just image`       | Builds `myjcard-web:local`                                                                     |
| `just image-check` | Builds the image and runs it read-only as `node`, checking the home page and its CSP nonce     |

`just check` fails if `package-lock.json`, `npm-shrinkwrap.json`, `yarn.lock` or a Bun lockfile appears, and if any comment reaches the code or configuration: the local eslint rule `local/no-comments` accepts only a one-line `// eslint-disable-next-line <rule> -- <reason>`, `// @ts-expect-error <reason>` and the shebang.

The container needs a writable `/app/.next/cache` (a small `tmpfs`) for Next's image optimiser cache; everything else stays read-only.

## Contributing

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org). Secrets never enter the repository: `gitleaks` scans every commit.

## License

Licensed under the [GNU Affero General Public License v3.0](LICENSE).
