set shell := ["bash", "-euo", "pipefail", "-c"]

export NEXT_TELEMETRY_DISABLED := "1"

image := "myjcard-web:local"

default:
    @just --list

hooks: (_require "pre-commit")
    pre-commit install --install-hooks --hook-type pre-commit --hook-type commit-msg

install: (_require "pnpm")
    pnpm install --frozen-lockfile

dev: (_require "pnpm")
    pnpm dev

build: (_require "pnpm")
    pnpm build

check: lockfiles install lint format typecheck api-types test precommit

lockfiles: (_require "node")
    node scripts/check-lockfiles.mjs .

lint: (_require "pnpm")
    pnpm lint
    pnpm exec eslint --config eslint.comments.config.mjs --no-inline-config .

format: (_require "pnpm")
    pnpm format

typecheck: (_require "pnpm")
    pnpm typecheck

api-types: (_require "pnpm")
    pnpm gen:api --check

test: (_require "pnpm")
    pnpm test

browsers: (_require "node" "pnpm")
    node scripts/check-browser-downloads.mjs
    pnpm exec playwright install chromium webkit

e2e: (_require "pnpm")
    pnpm test:e2e

precommit: (_require "pre-commit")
    pre-commit run --all-files

image: (_require "docker")
    docker build --tag {{ image }} .

image-check: image (_require "curl")
    scripts/image-smoke.sh {{ image }}

_require +tools:
    @for tool in {{ tools }}; do command -v "$tool" >/dev/null || { echo "missing required tool: $tool" >&2; exit 1; }; done
