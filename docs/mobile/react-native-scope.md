# Mobile app in React Native + Expo: scope

> **Deferred.** Scoped, costed, and deliberately not started: a second
> application is not worth its maintenance until there are users to serve.
> Revisit when volume justifies it. The measurements below were taken against
> the frontend as it stood at this commit and will drift as the web app grows.

A second, genuinely separate application that talks to the same Django API.
Not a wrapper around the web frontend. The web app at `services/frontend`
continues unchanged and keeps serving desktop and mobile web.

This supersedes the Capacitor direction in `docs/mobile/capacitor-spike.md`. That
spike's findings are still worth reading: every defect it surfaced was a
consequence of a web app pretending to be a native one, which is the argument
for this document.

## What is being accepted

UI is maintained twice. That is the deliberate trade. In exchange:

- No WebView shim layer, and none of its failure modes — mixed content, the
  status bar swallowing taps, a Java route processor, `useParams` silently
  returning a build-time placeholder.
- Platform behaviour comes from the platform: scrolling, gestures, keyboard
  handling, navigation transitions, system back.
- Native capabilities are first-class rather than bridged.

The tax is reduced, but not removed, by extracting everything that is not UI
into a package both apps consume. See "Shared package" below.

## Measured starting point

| Layer | Size | Fate |
|---|---|---|
| `lib/` + `types/` | 1,842 lines, 11 files | Moves to a shared package, largely unchanged |
| Components and pages | 12,429 lines, 70 files | Rewritten |
| CSS | 11,452 lines | Replaced by a theme and a component library |

Web-specific libraries are concentrated, which is the encouraging part:

| Package | Files touching it | Replacement |
|---|---|---|
| `lucide-react` | 29 | `lucide-react-native` — same icon names, import swap |
| `react-aria-components` | 2 | RN primitives plus accessibility props |
| `maplibre-gl` | 2 | `@maplibre/maplibre-react-native` — **see risk 1** |
| `@googlemaps/js-api-loader` | 1 | Places REST API with custom UI |
| `@internationalized/date` | — | Works as-is, pure JS |
| `next/link`, `next/navigation` | 31 | `expo-router` — same file-based convention |
| `next/font` | 1 | `expo-font` |

DOM coupling is shallow: `document.` in 10 files, `window.` in 13, and no
`getBoundingClientRect` or `IntersectionObserver` anywhere.

## Repository shape

    services/
      backend/          unchanged
      frontend/         unchanged — the web app
      mobile/           the Expo app (replaces the Capacitor scaffold)
      shared/           consumed by both frontend and mobile

The Capacitor scaffold that occupied `services/mobile` was removed from `main`
when this work was deferred. It survives on the `spike/capacitor-mobile`
branch, with `docs/mobile/capacitor-spike.md` as the record of what it proved.

### Shared package

Everything correctness-critical and nothing visual:

- `types/` — the API surface both apps consume
- `lib/api/client.ts` — with the transport injected, so web keeps its BFF and
  cookies while mobile uses bearer tokens from secure storage
- `lib/formatters/`, `coordinates.ts`, `timezones.ts`, `known-places.ts`,
  `timeline-action-language.ts`, `quick-add-templates.ts`

Deliberately **not** shared: `lib/media-images.ts` resizes via a DOM canvas and
needs a native twin using `expo-image-manipulator`; `lib/server/` is Next-only.

npm workspaces is sufficient. A build tool can come later if it earns itself.

## Screen inventory

Sizes are the current web implementation, as a complexity signal rather than a
line-for-line estimate.

| Screen | Web source | Lines | Notes |
|---|---|---|---|
| App shell | `trippy/ui.tsx` | 979 | Tab navigator replaces the hand-built tab bar |
| Trip detail | `trippy/trip.tsx` | 1,508 | Largest screen; split during the port |
| Timeline plan form | `forms/timeline-plan-form.tsx` | 1,519 | **See risk 2** |
| Globe | `maps/maplibre-globe.tsx` + `dashboard.tsx` | 1,000 | **See risk 1** |
| Timeline item edit | `trippy/timeline-edit.tsx` | 605 | |
| Memories | `trippy/memories.tsx` + entry | 622 | Media capture and upload |
| Auth screens | `components/auth/` | 522 | Login, register, forgot, reset, verify |
| Trip sharing | `trippy/sharing.tsx` + panel | 574 | |
| Field controls | `forms/field-controls.tsx` | 371 | Foundation for every form |
| Timeline card and list | `components/timeline/` | 901 | |
| Today | `trippy/today.tsx` | 195 | |
| Profile | `trippy/profile.tsx` | 167 | |
| Trips list | `trippy/trips.tsx` | 139 | |
| Share join | `app/share/[token]` | 94 | Deep-link target |
| Print | `trippy/print.tsx` | 153 | **Decision needed** — see below |

## Design system

The single most underestimated item. The web app's visual language lives in
4,085 lines of `styles.module.css` with no component boundaries: buttons,
cards, badges, rows and panels are CSS classes, not components. In RN they must
become real components before screens can be built on them.

`docs/DESIGN.md` already records the tokens — colour, spacing, radius,
and the motion set (`--trippy-ease`, 140/220/320ms) — so the theme is a
transcription rather than a redesign. The components are new work.

Build first, because everything else depends on them: Button, Field, TextInput,
Card, Badge, EmptyState, LoadingState, InfoRow, FormMessage, Sheet/Modal,
SegmentedControl.

## Native capabilities

| Need | Web today | Native |
|---|---|---|
| Token storage | httpOnly cookies via the BFF | `expo-secure-store` |
| Photo attach | `<input type="file">`, 2 files | `expo-image-picker` |
| Image downscale before upload | DOM canvas, `lib/media-images.ts` | `expo-image-manipulator` |
| Share | `navigator.share`, 2 files | RN `Share` |
| Print / export | `window.print()`, 1 file | `expo-print`, or drop |
| Emailed verify and reset links | Web URLs | `expo-linking` + Android App Links |
| Google sign-in | Server-side OAuth redirect | `expo-web-browser`, same backend flow |
| Push (new) | — | `expo-notifications` + device tokens on the backend |

## Risks

**1. The globe — highest.** `@maplibre/maplibre-react-native` exists, but globe
projection support in the native SDK has historically trailed the web one.
Verify before anything else is built. Escape hatch: keep the globe as a
`react-native-webview` island inside an otherwise-native app. Impure, and
entirely acceptable for one screen.

**2. `timeline-plan-form.tsx`, 1,519 lines.** Forms are where RN costs most:
no native form semantics, manual keyboard avoidance, scroll-into-view by hand.
Budget disproportionately, and port it after the design system is settled.

**3. Design-system extraction is discovery work.** Reading intent out of 4,085
lines of CSS is not mechanical, and it is on the critical path.

**4. Drift.** Two UIs will diverge. The shared package protects the API and
domain layers; nothing protects the screens but discipline.

## Phases

| Phase | Work | Estimate |
|---|---|---|
| A | **Globe spike.** `@maplibre/maplibre-react-native` on a real phone: projection, gestures, markers, arcs. Go / WebView-island / simplify. | 3–5 days |
| B | Foundations: workspaces, shared package extraction, Expo app, `expo-router` skeleton, theme from the brandbook, auth and secure storage end to end | 2 weeks |
| C | Design-system components | 1–1.5 weeks |
| D | Screens, in dependency order: auth → trips list → trip detail → timeline forms → today → memories → profile → sharing | 3–4 weeks |
| E | Native integrations: media pipeline, deep links, share, push | 1–1.5 weeks |
| F | Release: EAS build, signing, Play Console, closed testing track | 1 week |

**8–11 weeks to parity** for a developer comfortable with RN, plus 2–4 weeks if
the globe needs its own solution. Less RN experience extends phases C and D
most. Phase F has a calendar dependency that is not effort: Play requires 12
testers for 14 continuous days on personal developer accounts, so open that
track during phase D.

## Decisions needed before phase B

1. **Print.** Does an itinerary export belong on mobile? Dropping it removes a
   screen; keeping it means `expo-print` and a layout that is not CSS.
2. **Globe fallback.** If the spike disappoints — WebView island, or a
   simplified 2D map on mobile?
3. **Design-system scope.** Match the web pixel-for-pixel, or follow platform
   conventions where they conflict? The brief so far is "similar look, native
   behaviour", which favours the latter.
4. **iOS timing.** Building both from the start costs little extra in RN and
   changes some component choices; retrofitting later costs more.

## What does not change

The Django API, the auth model, the data model, and the web frontend. This app
is a second consumer of an API that already has two.
