import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { readAuthCookies, writeAuthCookies } from "../../../../lib/server/auth-cookies";
import { fetchBackendJson } from "../../../../lib/server/backend-proxy";

export async function POST(request: NextRequest) {
  const { access } = readAuthCookies(request);
  const payload = (await request.json()) as {
    login?: string;
    current_password?: string;
    new_password?: string;
  };

  const changeResponse = await fetchBackendJson("/auth/password/", {
    method: "POST",
    accessToken: access,
    body: JSON.stringify({
      current_password: payload.current_password,
      new_password: payload.new_password,
    }),
    headers: { "Content-Type": "application/json" },
  });

  if (!changeResponse.ok) {
    return new NextResponse(changeResponse.body, {
      status: changeResponse.status,
      headers: {
        "Content-Type": changeResponse.headers.get("content-type") ?? "application/json",
      },
    });
  }

  // The change blacklists every outstanding refresh token, this browser's
  // included. Re-authenticate with the new password so the person who just
  // changed it is not signed out of their own session.
  const loginResponse = await fetchBackendJson<{ access: string; refresh: string }>(
    "/auth/login/",
    {
      method: "POST",
      body: JSON.stringify({ login: payload.login, password: payload.new_password }),
      headers: { "Content-Type": "application/json" },
    },
  );

  if (!loginResponse.ok) {
    return NextResponse.json(
      { detail: "Password changed. Please sign in again." },
      { status: 200 },
    );
  }

  const tokens = (await loginResponse.json()) as { access: string; refresh: string };
  const response = NextResponse.json({ detail: "Password changed." });
  writeAuthCookies(response, tokens);
  return response;
}
