import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { clearAuthCookies, readAuthCookies, writeAuthCookies } from "../../../../../lib/server/auth-cookies";
import { fetchBackendJson } from "../../../../../lib/server/backend-proxy";

/**
 * Scheduling deletion revokes every refresh token the account holds, this
 * browser's included, so the backend hands back a fresh pair. Writing them here
 * is what keeps the person signed in — they have to be, to be able to cancel.
 */
export async function POST(request: NextRequest) {
  const { access } = readAuthCookies(request);
  const payload = await request.text();

  const backendResponse = await fetchBackendJson("/auth/account/deletion/", {
    method: "POST",
    accessToken: access,
    body: payload,
    headers: { "Content-Type": "application/json" },
  });

  const body = await backendResponse.json().catch(() => ({}));
  if (!backendResponse.ok) {
    return NextResponse.json(body, { status: backendResponse.status });
  }

  const { access: rotatedAccess, refresh, ...rest } = body as {
    access?: string;
    refresh?: string;
  };
  const response = NextResponse.json(rest, { status: 202 });
  if (rotatedAccess) {
    writeAuthCookies(response, { access: rotatedAccess, refresh });
  } else {
    clearAuthCookies(response);
  }
  return response;
}

/** Change your mind. Nothing has been destroyed yet, so this is a row delete. */
export async function DELETE(request: NextRequest) {
  const { access } = readAuthCookies(request);
  const backendResponse = await fetchBackendJson("/auth/account/deletion/", {
    method: "DELETE",
    accessToken: access,
  });

  const body = await backendResponse.json().catch(() => ({}));
  return NextResponse.json(body, { status: backendResponse.status });
}
