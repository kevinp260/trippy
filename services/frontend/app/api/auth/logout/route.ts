import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import {
  clearAuthCookies,
  readAuthCookies,
} from "../../../../lib/server/auth-cookies";
import { fetchBackendJson } from "../../../../lib/server/backend-proxy";

export async function POST(request: NextRequest) {
  const { access, refresh } = readAuthCookies(request);

  try {
    if (refresh) {
      await fetchBackendJson("/auth/logout/", {
        method: "POST",
        accessToken: access,
        body: JSON.stringify({ refresh }),
        headers: {
          "Content-Type": "application/json",
        },
      });
    }
  } finally {
    const response = NextResponse.json({ detail: "Logged out." });
    clearAuthCookies(response);
    return response;
  }
}
