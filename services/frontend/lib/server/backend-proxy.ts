import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import {
  clearAuthCookies,
  readAuthCookies,
  writeAuthCookies,
} from "./auth-cookies";

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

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
    return (await response.json()) as { access: string; refresh?: string };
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
  const { access, refresh } = readAuthCookies(request);
  const bodyBuffer =
    request.method === "GET" || request.method === "HEAD"
      ? undefined
      : await request.arrayBuffer();

  let accessToken = access;
  let rotatedTokens: { access: string; refresh?: string } | null = null;

  if (!accessToken && refresh) {
    rotatedTokens = await refreshAccessToken(refresh);
    accessToken = rotatedTokens?.access ?? null;
  }

  let backendResponse = await forwardToBackend(request, backendPath, accessToken, bodyBuffer);

  if (backendResponse.status === 401 && refresh) {
    rotatedTokens = await refreshAccessToken(refresh);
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
