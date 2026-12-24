FROM node:24.24.0-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN spec="$(node --print 'require("./package.json").packageManager')" \
 && expected="${spec##*+sha512.}" \
 && cd /tmp \
 && tarball="$(npm pack --silent "${spec%%+*}")" \
 && actual="$(sha512sum "$tarball" | cut -d ' ' -f 1)" \
 && if [ "$actual" != "$expected" ]; then \
      echo "pnpm tarball sha512 mismatch: expected $expected, got $actual" >&2; \
      exit 1; \
    fi \
 && npm install --global --ignore-scripts --no-audit --no-fund "./$tarball" \
 && rm "$tarball"
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY next.config.ts tsconfig.json postcss.config.mjs ./
COPY src/ src/
COPY public/ public/
RUN pnpm build

FROM node:24.24.0-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS runtime
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
      /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-* \
      /usr/bin/apt /usr/bin/apt-* /usr/lib/apt \
      /usr/bin/dpkg /usr/bin/dpkg-* /usr/sbin/dpkg-* /usr/lib/dpkg /usr/libexec/dpkg \
      /etc/cron.daily/apt-compat /etc/cron.daily/dpkg \
      /usr/bin/su
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
WORKDIR /app
COPY LICENSE ./
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
RUN find / -xdev -perm /6000 -exec chmod ug-s {} +
USER node
EXPOSE 3000
CMD ["node", "server.js"]
