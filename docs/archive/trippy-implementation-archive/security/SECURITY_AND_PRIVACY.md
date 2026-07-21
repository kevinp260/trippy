# Security and Privacy

## Place and map keys

- Separate keys/projects by environment where practical.
- Restrict browser keys by authorized origins/referrers and permitted APIs.
- Restrict server keys by IP/service and permitted APIs.
- Never expose unrestricted server credentials to the browser.
- Rotate compromised keys.

## Tickets and media

- Private by default.
- Object-level authorization for every asset.
- Short-lived signed URLs.
- Validate upload size, type, and signature.
- Prevent path/key manipulation.
- Define retention and deletion behavior.
- Avoid accidental sharing through public buckets or predictable URLs.

## Location privacy

- Trip history and media locations are sensitive personal data.
- Do not expose private trip places on public endpoints.
- Shared links must use revocable, unguessable tokens and minimal scope.
- Consider stripping precise EXIF coordinates unless user intentionally retains them.
- Do not log full ticket URLs, booking codes, or signed asset URLs.

## Dashboard accuracy

- Distinguish stored schedule data from live operational data.
- Do not present user-set buffers as live traffic estimates.
- Label weather freshness.
- Provider errors must not silently substitute stale or misleading values.

## Baseline application security

Preserve or improve current CSRF/CORS/session/JWT rules, rate limits, file-upload protections, secure cookies, TLS assumptions, and permission tests. Document any auth changes before implementation.
