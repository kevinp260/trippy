import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { fetchBackendJson } from "../../../../lib/server/backend-proxy";

/** Starts a password reset. No session is involved, so no cookies are touched. */
export async function POST(request: NextRequest) {
  const payload = await request.json();
  const backendResponse = await fetchBackendJson("/auth/password/reset/", {
    method: "POST",
    body: JSON.stringify({ email: payload.email }),
    headers: {
      "Content-Type": "application/json",
    },
  });

  return new NextResponse(backendResponse.body, {
    status: backendResponse.status,
    headers: {
      "Content-Type": backendResponse.headers.get("content-type") ?? "application/json",
    },
  });
}
