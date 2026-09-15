# Production image: builds the Vite SPA and serves the static output via
# nginx with an SPA fallback (deep-link refresh works). Dockerfile.dev is
# the separate dev-only image that runs the Vite dev server; this is not a
# replacement for it, it's the deploy target.
FROM node:20-alpine AS build

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

# Baked in at build time: import.meta.env.VITE_API_URL is resolved when
# `vite build` runs, not at container start, so this must be the backend's
# real public URL before building for a given deployment.
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL

COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
EXPOSE 80
# Render (and similar PaaS Docker runtimes) inject PORT at container start;
# this default keeps a plain `docker run`/local build working unchanged.
ENV PORT=80
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD sh -c "wget -qO- http://localhost:${PORT}/health || exit 1"
