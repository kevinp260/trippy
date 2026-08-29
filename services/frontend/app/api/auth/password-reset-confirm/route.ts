import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { fetchBackendJson } from "../../../../lib/server/backend-proxy";

/**
 * Completes a password reset. The backend revokes every refresh token issued
 * before the change, so the reader signs in again rather than being handed a
 * session here.
 */
export async function POST(request: NextRequest) {
  const payload = await request.json();
  const backendResponse = await fetchBackendJson("/auth/password/reset/confirm/", {
    method: "POST",
    body: JSON.stringify({
      key: payload.key,
      new_password: payload.new_password,
    }),
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (backendResponse.status === 204) {
    return new NextResponse(null, { status: 204 });
  }

  return new NextResponse(backendResponse.body, {
    status: backendResponse.status,
    headers: {
      "Content-Type": backendResponse.headers.get("content-type") ?? "application/json",
    },
  });
}
