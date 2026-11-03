# Mobile app spike: Capacitor (superseded)

> **Deferred, and not on this branch.** The mobile app is on hold until there
> are enough users to justify maintaining a second application. Every path this
> document mentions under `services/mobile/`, along with the `make mobile-*`
> targets, lives on the `spike/capacitor-mobile` branch — check it out to run
> any of this. The findings below are why the approach was abandoned in favour
> of `docs/mobile/react-native-scope.md`, and they stand regardless of which branch the code sits on.

Status: **Phase 0 spike complete.** The build path is proven end to end and an
installable debug APK exists. The two questions that need real hardware are
still open and are listed at the bottom.

## Decision

Wrap the existing Next.js frontend in **Capacitor** rather than rewriting the
UI in React Native.

The frontend is ~11,700 lines of components and ~11,450 lines of CSS, none of
which survives a React Native rewrite — RN has no CSS, no CSS Modules, no media
queries, no `backdrop-filter`, no `env(safe-area-inset-*)`. Its two most
complex pieces, the MapLibre globe and the Google Places autocomplete, are
bindings to web-only SDKs. Capacitor keeps all of it and ships the same bundle
to both stores.

Revisit this if the product later needs background location, offline-first sync
with conflict resolution, or the globe as a gesture-driven centrepiece on
low-end hardware. None of those are on the roadmap.

## Shape

`services/mobile` is a separate service. It does not modify
`services/frontend`: the build copies that source into an image and lays
`overlay/` on top of the copy, so both apps share one set of screens.

    make mobile-bundle        # static web bundle -> services/mobile/www
    make mobile-apk           # debug APK        -> services/mobile/dist
    make mobile-preview-up    # serve the bundle at localhost:3300

## What had to change, and why

Only three things differ between the web app and the native one.

**1. No server.** A static export cannot contain route handlers, so the 11
files under `app/api/` are dropped and the app calls Django directly.

**2. No cookies.** The BFF's httpOnly cookies cannot be used from a WebView
origin. Tokens move to device storage and travel as `Authorization: Bearer`.

This is contained because every API call in the app funnels through one
function. `appRequest` in `lib/api/client.ts` is called from exactly one file
(`auth-provider.tsx`), and everything after sign-in goes through
`authorizedRequest` → `/api/proxy/...`. `overlay/lib/api/client.ts` reimplements
that single function against Django, keeping the same paths and return shapes,
and re-exports the rest of the original module unchanged. No component knows
which build it is running in.

**3. No server rendering.** Four pages read `searchParams` or call `redirect()`
on the server; the overlay supplies client equivalents. Five dynamic route
segments need `generateStaticParams`, added as passthrough layouts.

### The one genuinely surprising finding

**`useParams()` returns the build-time placeholder, not the opened URL.**

A static export prerenders one file per dynamic route, named after whatever
`generateStaticParams` supplied. Those params are baked into the prerendered
payload. Opening `/auth/verify-email/TESTKEY123/` serves the `_key` file, and
the page reads `_key` back out — verified against the dev backend, which
received `GET /api/v1/auth/verify-email/_key/`.

This is worse than a missing route. The app does not fail; it confidently acts
on the wrong record. A trip link would open "trip `_id`".

The fix is `overlay/lib/mobile/route-params.ts`, a `useRouteParams(pattern)`
hook that parses `window.location` instead. All ten pages that read params are
repointed at it by `scripts/patch-route-params.sh`. That script uses
substitutions rather than replacement files deliberately: a copied page would
go stale silently as the web app evolves, whereas a substitution that stops
matching fails the build and names the file.

After the fix the same request arrived as
`GET /api/v1/auth/verify-email/TESTKEY123/`.

### Serving placeholder routes on the device

`/trips/42/` has no file; `/trips/_id/index.html` is the file. Capacitor's own
`html5mode` fallback cannot do this — it answers every extensionless path with
the *root* `index.html`, which is the landing page's markup. It is disabled in
`capacitor.config.ts` and `NextExportRouteProcessor.java` resolves paths
instead, trying the literal path first so that concrete routes which look
dynamic (`/trips/new/`) are never shadowed by the placeholder.

`scripts/serve-bundle.py` implements the identical rule so the behaviour can be
exercised in a desktop browser.

## Verified

- Static export builds: 27 routes, 12 MB bundle.
- Debug APK builds: 14 MB, carrying both `/trips/_id/` and `/trips/new/`.
- Route params resolve to the real URL segment on a cold load.
- The native transport reaches Django directly — observed
  `GET http://localhost:8200/api/v1/auth/me/ 401` with no BFF in between.
- Unauthenticated deep link redirects correctly, preserving `next`.
- The landing page renders fully from the static bundle: fonts, imagery,
  timeline.
- `services/frontend` is unmodified.

## Not verified — needs a physical Android device

1. **The globe.** MapLibre's globe projection on a mid-range Android WebView is
   the main performance unknown. Nothing about it can be measured in Docker.
2. **Google sign-in.** Google blocks OAuth in embedded WebViews
   (`disallowed_useragent`), so the current `accounts.google.com/gsi/client`
   button is expected to fail on device. The fix is a native Google auth plugin
   plus an Android OAuth client registered against the signing certificate's
   SHA-1. `GoogleLoginView` on the backend needs no change — it verifies the ID
   token the same way regardless of origin.
3. **Anything behind sign-in**, since the spike could not authenticate.

To test: `make mobile-bundle && make mobile-apk`, then
`adb install services/mobile/dist/trippy-debug.apk`. Point
`NEXT_PUBLIC_API_BASE_URL` at the host's LAN address first — on a phone,
`localhost` is the phone.

## Known gaps before this is releasable

- Tokens sit in Capacitor Preferences, which is plain SharedPreferences on
  Android. Move to an encrypted store before real data.
- `appId` is `app.trippy.mobile` by default. It is permanent once uploaded —
  the Play listing, the signing certificate, and the OAuth client all bind to
  it. Decide it deliberately.
- No deep links yet: emailed verify and reset links open the browser, not the
  app. Needs Android App Links and `assetlinks.json`.
- No splash or icon work.
- Play's closed-testing requirement (12 testers, 14 continuous days for
  personal developer accounts) is a calendar dependency — open the track early.
