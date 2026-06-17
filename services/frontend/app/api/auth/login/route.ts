import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { writeAuthCookies } from "../../../../lib/server/auth-cookies";
import { fetchBackendJson } from "../../../../lib/server/backend-proxy";

export async function POST(request: NextRequest) {
  const payload = await request.json();
  const loginResponse = await fetchBackendJson<{
    access: string;
    refresh: string;
  }>("/auth/login/", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (!loginResponse.ok) {
    return new NextResponse(loginResponse.body, {
      status: loginResponse.status,
      headers: {
        "Content-Type": loginResponse.headers.get("content-type") ?? "application/json",
      },
    });
  }

  const tokens = (await loginResponse.json()) as { access: string; refresh: string };
  const meResponse = await fetchBackendJson("/auth/me/", {
    accessToken: tokens.access,
  });
  const user = await meResponse.json();

  const response = NextResponse.json({ user });
  writeAuthCookies(response, tokens);
  return response;
}
