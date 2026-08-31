# syntax=docker/dockerfile:1.7
#
# Builds the static web bundle the native shell ships.
#
# The build context is `services/`, because this image needs the frontend
# source it is wrapping. Nothing under services/frontend is written to; the
# source is copied into the image and `overlay/` is laid on top of the copy.

FROM node:24-alpine AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY frontend/package*.json ./
RUN --mount=type=cache,id=trippy-frontend-npm,target=/root/.npm,sharing=locked \
    npm ci --no-audit --no-fund

FROM deps AS builder
COPY frontend/ /app/

# Host build artefacts are not part of the source. The dev dist directory also
# carries generated types for the route handlers removed below, which would
# fail the type check.
RUN rm -rf /app/.next /app/.next-dev /app/node_modules/.cache

# Route handlers cannot exist in a static export. Their work moves to
# overlay/lib/api/client.ts, which calls Django directly.
RUN rm -rf /app/app/api

# The web module is kept intact and re-exported, so the overlay only has to
# replace the transport rather than restate the error handling around it.
RUN mv /app/lib/api/client.ts /app/lib/api/client.base.ts

# The webmanifest compiles to a route, which export requires be pinned static.
RUN sed -i '1i export const dynamic = "force-static";' /app/app/manifest.ts

COPY mobile/overlay/ /app/
COPY mobile/next.config.mobile.mjs /app/next.config.mjs

# Route params in a static export report the build-time placeholder, not the
# opened URL, so the ten pages that read them are repointed at window.location.
COPY mobile/scripts/patch-route-params.sh /tmp/patch-route-params.sh
RUN sh /tmp/patch-route-params.sh /app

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

RUN npm run build

# The bundle only; the exporter writes it to `out/`.
FROM scratch AS bundle
COPY --from=builder /app/out /
