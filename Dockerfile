# Multi-platform index digests resolved from the public registry on 2026-10-20.
FROM node:24.22.0-trixie-slim@sha256:7f486cabe892bff8fef04c0f7da8dba84a560be3e4e2740b7a86afc57ebec315 AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --ignore-scripts
COPY astro.config.mjs tsconfig.json ./
COPY scripts/ ./scripts/
COPY src/ ./src/
COPY public/ ./public/
ARG PUBLIC_SITE_URL
ENV PUBLIC_SITE_URL=${PUBLIC_SITE_URL} ASTRO_TELEMETRY_DISABLED=1
RUN node scripts/validate-build-origin.mjs && npm run check && npm run build

FROM nginxinc/nginx-unprivileged:1.30.6-alpine3.24-slim@sha256:5d8bb9437d74a600ec5dbf90c035451c724dc33eac8d3a71078f6f8612c345f6 AS runtime
USER root
# Exact signed Alpine package patch; fail the build if this revision disappears.
RUN apk add --no-cache zlib=1.3.2-r1
ARG SOURCE_REVISION=unknown
LABEL org.opencontainers.image.title="TinGO" \
      org.opencontainers.image.revision="${SOURCE_REVISION}"
COPY infra/nginx/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/
USER 101:101
EXPOSE 8080
STOPSIGNAL SIGQUIT
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/health || exit 1
# Bypass template/auto-tuning entrypoint scripts so /etc remains read-only.
ENTRYPOINT ["nginx"]
CMD ["-g", "daemon off;"]
