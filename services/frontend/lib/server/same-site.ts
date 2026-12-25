// The login lives in HttpOnly cookies that the browser attaches to every
// request to this site, including ones another site's page fires off. SameSite
// =Lax already keeps them off most of those; this closes the rest for anything
// that changes data. Browsers label each request with where it came from
// (Sec-Fetch-Site), and nothing under /api is meant to be called from another
// site's page. Requests without the header (scripts, old browsers) carry no
// browser-attached intent and pass.
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const ALLOWED_SITES = new Set(["same-origin", "none"]);

/** Whether another site's page is asking for a change. */
export function isCrossSiteWrite(request: { method: string; headers: Pick<Headers, "get"> }) {
  if (SAFE_METHODS.has(request.method)) return false;
  const site = request.headers.get("sec-fetch-site");
  return Boolean(site) && !ALLOWED_SITES.has(site as string);
}

export const CROSS_SITE_REFUSAL = { detail: "Requests from other sites are not accepted." };
