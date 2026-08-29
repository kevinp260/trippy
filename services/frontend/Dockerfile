# syntax=docker/dockerfile:1.7

FROM node:24-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package*.json ./
RUN --mount=type=cache,id=trippy-frontend-npm,target=/root/.npm,sharing=locked \
    npm ci --no-audit --no-fund
RUN sha256sum package.json | awk '{print $1}' > /app/node_modules/.package-json.sha256

FROM base AS dev
COPY --from=deps /app/node_modules ./node_modules
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0"]

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_APP_ENV
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_API_BASE_URL
ARG NEXT_PUBLIC_MAPLIBRE_STYLE_URL
ARG NEXT_PUBLIC_MAPLIBRE_SATELLITE_TILES_URL
ARG NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
ARG NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID
ARG NEXT_PUBLIC_GOOGLE_MAPS_EXTERNAL_URL
ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID
ARG NEXT_PUBLIC_SHOW_LEGACY_TOOLS
ARG NEXT_PUBLIC_MEDIA_PREPROCESS_MAX_DIMENSION
ARG NEXT_PUBLIC_MEDIA_PREPROCESS_QUALITY
ENV NEXT_PUBLIC_APP_ENV=$NEXT_PUBLIC_APP_ENV \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL \
    NEXT_PUBLIC_MAPLIBRE_STYLE_URL=$NEXT_PUBLIC_MAPLIBRE_STYLE_URL \
    NEXT_PUBLIC_MAPLIBRE_SATELLITE_TILES_URL=$NEXT_PUBLIC_MAPLIBRE_SATELLITE_TILES_URL \
    NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=$NEXT_PUBLIC_GOOGLE_MAPS_API_KEY \
    NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID=$NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID \
    NEXT_PUBLIC_GOOGLE_MAPS_EXTERNAL_URL=$NEXT_PUBLIC_GOOGLE_MAPS_EXTERNAL_URL \
    NEXT_PUBLIC_GOOGLE_CLIENT_ID=$NEXT_PUBLIC_GOOGLE_CLIENT_ID \
    NEXT_PUBLIC_SHOW_LEGACY_TOOLS=$NEXT_PUBLIC_SHOW_LEGACY_TOOLS \
    NEXT_PUBLIC_MEDIA_PREPROCESS_MAX_DIMENSION=$NEXT_PUBLIC_MEDIA_PREPROCESS_MAX_DIMENSION \
    NEXT_PUBLIC_MEDIA_PREPROCESS_QUALITY=$NEXT_PUBLIC_MEDIA_PREPROCESS_QUALITY
RUN --mount=type=cache,id=trippy-frontend-next-build,target=/app/.next/cache,sharing=locked \
    npm run build

FROM base AS prod
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
