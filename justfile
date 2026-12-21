set shell := ["bash", "-euo", "pipefail", "-c"]

export PATH := env("PATH") + ":/Applications/Docker.app/Contents/Resources/bin"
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

check: lockfiles install lint format typecheck test precommit

lockfiles: (_require "node")
    node scripts/check-lockfiles.mjs .

lint: (_require "pnpm")
    pnpm lint

format: (_require "pnpm")
    pnpm format

typecheck: (_require "pnpm")
    pnpm typecheck

test: (_require "pnpm")
    pnpm test

precommit: (_require "pre-commit")
    pre-commit run --all-files

image: (_require "docker")
    docker build --tag {{ image }} .

image-check: image (_require "curl")
    scripts/image-smoke.sh {{ image }}

_require +tools:
    @for tool in {{ tools }}; do command -v "$tool" >/dev/null || { echo "missing required tool: $tool" >&2; exit 1; }; done
