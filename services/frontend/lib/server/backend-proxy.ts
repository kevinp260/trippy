import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { CROSS_SITE_REFUSAL, isCrossSiteWrite } from "./same-site";
import {
  clearAuthCookies,
  readAuthCookies,
  writeAuthCookies,
} from "./auth-cookies";

const publicApiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

const apiBaseUrl =
  process.env.INTERNAL_API_BASE_URL ??
  (publicApiBaseUrl.includes("://localhost:8000")
    ? publicApiBaseUrl.replace("://localhost:8000", "://backend:8000")
    : publicApiBaseUrl);

type AuthTokens = { access: string; refresh?: string };

// Refresh tokens rotate on every refresh, so concurrent requests must share a
// single refresh attempt or the losing request can accidentally use a token
// that has just been blacklisted by the winning one.
const inFlightRefreshes = new Map<string, Promise<AuthTokens | null>>();
const recentRefreshes = new Map<string, { tokens: AuthTokens; expiresAt: number }>();
const REFRESH_RESULT_GRACE_MS = 15_000;

function buildBackendUrl(path: string, search: string) {
  return `${apiBaseUrl}${path}${search}`;
}

function buildForwardHeaders(requestHeaders: Headers, accessToken?: string | null) {
  const headers = new Headers();

  for (const [key, value] of requestHeaders.entries()) {
    const lowerKey = key.toLowerCase();
    if (["host", "cookie", "content-length", "connection"].includes(lowerKey)) {
      continue;
    }
    headers.set(key, value);
  }

  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  } else {
    headers.delete("Authorization");
  }

  return headers;
}

async function parseRefreshResponse(response: Response) {
  if (!response.ok) {
    return null;
  }

  try {
    return (await response.json()) as AuthTokens;
  } catch {
    return null;
  }
}

async function refreshAccessToken(refreshToken: string) {
  return parseRefreshResponse(
    await fetch(buildBackendUrl("/auth/refresh/", ""), {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ refresh: refreshToken }),
      cache: "no-store",
    }),
  );
}

async function getSharedRefreshResult(refreshToken: string) {
  const now = Date.now();
  for (const [token, result] of recentRefreshes) {
    if (result.expiresAt <= now) recentRefreshes.delete(token);
  }

  const recent = recentRefreshes.get(refreshToken);
  if (recent && recent.expiresAt > now) {
    return recent.tokens;
  }

  const existing = inFlightRefreshes.get(refreshToken);
  if (existing) {
    return existing;
  }

  const refreshPromise = refreshAccessToken(refreshToken)
    .then((tokens) => {
      if (tokens?.access) {
        recentRefreshes.set(refreshToken, {
          tokens,
          expiresAt: Date.now() + REFRESH_RESULT_GRACE_MS,
        });
      }
      return tokens;
    })
    .finally(() => {
      inFlightRefreshes.delete(refreshToken);
    });

  inFlightRefreshes.set(refreshToken, refreshPromise);
  return refreshPromise;
}

async function forwardToBackend(
  request: NextRequest,
  backendPath: string,
  accessToken: string | null,
  bodyBuffer?: ArrayBuffer,
) {
  return fetch(buildBackendUrl(backendPath, request.nextUrl.search), {
    method: request.method,
    headers: buildForwardHeaders(request.headers, accessToken),
    body:
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : bodyBuffer && bodyBuffer.byteLength
          ? bodyBuffer
          : undefined,
    cache: "no-store",
  });
}

function buildProxyResponse(response: Response) {
  const nextResponse = new NextResponse(response.body, {
    status: response.status,
    statusText: response.statusText,
  });

  for (const [key, value] of response.headers.entries()) {
    const lowerKey = key.toLowerCase();
    if (["content-length", "transfer-encoding", "content-encoding"].includes(lowerKey)) {
      continue;
    }
    nextResponse.headers.set(key, value);
  }

  return nextResponse;
}

export async function handleAuthenticatedProxy(
  request: NextRequest,
  backendPath: string,
) {
  // Here and not in middleware.ts, which would cut a large upload short.
  if (isCrossSiteWrite(request)) return NextResponse.json(CROSS_SITE_REFUSAL, { status: 403 });

  const { access, refresh } = readAuthCookies(request);
  const bodyBuffer =
    request.method === "GET" || request.method === "HEAD"
      ? undefined
      : await request.arrayBuffer();

  let accessToken = access;
  let rotatedTokens: AuthTokens | null = null;
  let refreshAttempted = false;

  if (!accessToken && refresh) {
    refreshAttempted = true;
    rotatedTokens = await getSharedRefreshResult(refresh);
    accessToken = rotatedTokens?.access ?? null;
  }

  let backendResponse = await forwardToBackend(request, backendPath, accessToken, bodyBuffer);

  if (backendResponse.status === 401 && refresh && !refreshAttempted) {
    refreshAttempted = true;
    rotatedTokens = await getSharedRefreshResult(refresh);
    accessToken = rotatedTokens?.access ?? null;

    if (accessToken) {
      backendResponse = await forwardToBackend(request, backendPath, accessToken, bodyBuffer);
    }
  }

  const nextResponse = buildProxyResponse(backendResponse);

  if (rotatedTokens?.access) {
    writeAuthCookies(nextResponse, {
      access: rotatedTokens.access,
      refresh: rotatedTokens.refresh ?? refresh,
    });
  }

  if (backendResponse.status === 401) {
    clearAuthCookies(nextResponse);
  }

  return nextResponse;
}

export async function fetchBackendJson<T>(
  path: string,
  options: RequestInit & { accessToken?: string | null } = {},
) {
  const response = await fetch(buildBackendUrl(path, ""), {
    ...options,
    headers: buildForwardHeaders(new Headers(options.headers), options.accessToken),
    cache: "no-store",
  });

  return response;
}
