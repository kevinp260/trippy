import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// The login lives in HttpOnly cookies that the browser attaches to every
// request to this site, including ones another site's page fires off. SameSite
// =Lax already keeps them off most of those; this closes the rest for anything
// that changes data. Browsers label each request with where it came from
// (Sec-Fetch-Site), and nothing under /api is meant to be called from another
// site's page. Requests without the header (scripts, old browsers) carry no
// browser-attached intent and pass, as before.
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const ALLOWED_SITES = new Set(["same-origin", "none"]);

export function middleware(request: NextRequest) {
  if (SAFE_METHODS.has(request.method)) {
    return NextResponse.next();
  }

  const site = request.headers.get("sec-fetch-site");
  if (site && !ALLOWED_SITES.has(site)) {
    return NextResponse.json(
      { detail: "Requests from other sites are not accepted." },
      { status: 403 },
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: "/api/:path*",
};
