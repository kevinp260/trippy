import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { writeAuthCookies } from "../../../../lib/server/auth-cookies";
import { fetchBackendJson } from "../../../../lib/server/backend-proxy";

/**
 * Exchanges a Google ID token for the same session any other sign-in produces.
 * The credential is verified by Django, never here, and the tokens it returns
 * stay server-side in the same httpOnly cookies login writes.
 */
export async function POST(request: NextRequest) {
  const payload = await request.json();
  const googleResponse = await fetchBackendJson<{
    access: string;
    refresh: string;
  }>("/auth/google/", {
    method: "POST",
    body: JSON.stringify({ credential: payload.credential }),
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (!googleResponse.ok) {
    return new NextResponse(googleResponse.body, {
      status: googleResponse.status,
      headers: {
        "Content-Type": googleResponse.headers.get("content-type") ?? "application/json",
      },
    });
  }

  const tokens = (await googleResponse.json()) as { access: string; refresh: string };
  const meResponse = await fetchBackendJson("/auth/me/", {
    accessToken: tokens.access,
  });
  const user = await meResponse.json();

  const response = NextResponse.json({ user });
  writeAuthCookies(response, tokens);
  return response;
}
