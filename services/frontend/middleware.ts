import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { CROSS_SITE_REFUSAL, isCrossSiteWrite } from "./lib/server/same-site";

export function middleware(request: NextRequest) {
  return isCrossSiteWrite(request) ? NextResponse.json(CROSS_SITE_REFUSAL, { status: 403 }) : NextResponse.next();
}

// Not /api/proxy: Next hands a request that went through middleware on with
// only the first 10 MB of its body, and says so in the server log alone. Every
// larger photo arrived cut off. The proxy makes the same check itself
// (lib/server/backend-proxy.ts).
export const config = {
  matcher: "/api/((?!proxy/).*)",
};
