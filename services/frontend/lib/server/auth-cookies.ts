import type { NextRequest, NextResponse } from "next/server";

export const ACCESS_COOKIE_NAME = "tripline_access";
export const REFRESH_COOKIE_NAME = "tripline_refresh";

const cookieBase = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

export function readAuthCookies(request: NextRequest) {
  return {
    access: request.cookies.get(ACCESS_COOKIE_NAME)?.value ?? null,
    refresh: request.cookies.get(REFRESH_COOKIE_NAME)?.value ?? null,
  };
}

export function writeAuthCookies(
  response: NextResponse,
  tokens: { access: string; refresh?: string | null },
) {
  response.cookies.set(ACCESS_COOKIE_NAME, tokens.access, {
    ...cookieBase,
    maxAge: 60 * 15,
  });

  if (tokens.refresh) {
    response.cookies.set(REFRESH_COOKIE_NAME, tokens.refresh, {
      ...cookieBase,
      maxAge: 60 * 60 * 24 * 30,
    });
  }
}

export function clearAuthCookies(response: NextResponse) {
  response.cookies.set(ACCESS_COOKIE_NAME, "", {
    ...cookieBase,
    maxAge: 0,
  });
  response.cookies.set(REFRESH_COOKIE_NAME, "", {
    ...cookieBase,
    maxAge: 0,
  });
}
