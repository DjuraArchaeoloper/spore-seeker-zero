# syntax=docker/dockerfile:1
ARG NODE_IMAGE=node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f
FROM ${NODE_IMAGE} AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 WILD_STANDALONE=1
COPY package.json package-lock.json ./
COPY apps/wild apps/wild
COPY packages/shared packages/shared
RUN --mount=type=secret,id=proxy_ca \
    if [ -r /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; \
    npm ci --workspace @spore/wild --workspace @spore/shared --no-audit --no-fund \
    && npm run build --workspace @spore/wild \
    && mkdir -p /release/ops \
    && cp -a apps/wild/.next/standalone/. /release/ \
    && cp -a apps/wild/.next/static /release/apps/wild/.next/ \
    && cp -a apps/wild/public /release/apps/wild/ \
    && cp apps/wild/deploy/backup.mjs /release/ops/ \
    && rm -rf node_modules apps/wild/.next apps/wild/node_modules packages/shared/node_modules /root/.npm

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /release/ ./
USER node
EXPOSE 3000
CMD ["node", "apps/wild/server.js"]
