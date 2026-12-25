"use client";

import { ArrowLeft, CircleAlert, MapPin, Navigation, Plus, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

import type { PageAction } from "./ui";

import type { TimelineItem, TimelinePlan } from "../../types";
import { buildExternalMapUrl } from "./maps/map-data";
import styles from "./styles.module.css";
import { Button, LinkButton, PageActionButtons, useBackTarget, usePageChrome } from "./ui";

/**
 * The one map action an item gets.
 *
 * A transfer runs *between* two places, so it opens directions with both ends
 * and a route drawn; everything else has a single location and opens a pin.
 *
 * `maps_url` is whatever was saved or verified for the item and wins when it is
 * set. `directions_url` is derived server-side from the two endpoints, and is
 * what brings the button back for transfers saved against places rather than
 * against other timeline items — which, since a form change in July, is all of
 * them.
 */
type MapLinkSource = Pick<TimelineItem | TimelinePlan, "maps_url" | "directions_url">;
type LocatedSource = MapLinkSource & Partial<Pick<TimelineItem, "latitude" | "longitude" | "location_name" | "address">>;

/**
 * The first map link any of `sources` has, else a pin on their coordinates.
 *
 * An item page opens the plan, and a flight plan keeps its places on its legs,
 * so the plan had no map link while its departure did: the page said map
 * actions "appear when details are available" with both airports located.
 * Pass the most specific source first.
 */
export function resolveMapSource(...sources: Array<LocatedSource | null | undefined>): MapLinkSource | null {
  const present = sources.filter((source): source is LocatedSource => Boolean(source));
  const linked = present.find((source) => source.maps_url || source.directions_url);
  if (linked) return { maps_url: linked.maps_url, directions_url: linked.directions_url };
  for (const source of present) {
    const latitude = Number(source.latitude);
    const longitude = Number(source.longitude);
    if (source.latitude == null || source.longitude == null || !Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    const href = buildExternalMapUrl(process.env.NEXT_PUBLIC_GOOGLE_MAPS_EXTERNAL_URL, {
      id: "",
      tripId: "",
      name: source.location_name ?? "",
      country: "",
      address: source.address ?? "",
      kind: "other",
      coordinates: [longitude, latitude],
    });
    if (href) return { maps_url: href, directions_url: null };
  }
  return null;
}

export function MapAction({
  compact = false,
  source,
}: {
  compact?: boolean;
  source: MapLinkSource | null;
}) {
  if (!source) return null;
  const href = source.maps_url || source.directions_url;
  if (!href) return null;
  const isRoute = Boolean(source.directions_url);
  const label = isRoute ? "Directions" : "Map";
  return (
    <LinkButton
      compact={compact}
      href={href}
      icon={isRoute ? Navigation : MapPin}
      rel="noreferrer"
      target="_blank"
      title={label}
      variant="secondary"
    >
      {label}
    </LinkButton>
  );
}

export function PageHeading({
  title,
  eyebrow,
  subtitle,
  copy,
  actions,
  pageActions,
  status,
  eyebrowAction,
  className,
}: {
  title: string;
  /** Only when it says something the title does not: the trip a page belongs to, say. */
  eyebrow?: string;
  /**
   * The second line of the phone bar. Not taken from `eyebrow`: Trips' eyebrow
   * is "Trip library" and Today's is the trip name, and neither belongs under
   * the page's own title.
   */
  subtitle?: string;
  /** Optional: a page whose count is already stated below should not repeat it. */
  copy?: string;
  /** Bespoke heading content that is not a list of actions. */
  actions?: ReactNode;
  /**
   * The page's actions, declared once. Rendered as buttons here and handed to
   * the phone bar, which has no room for words and needs to know which of them
   * matter most.
   */
  pageActions?: PageAction[];
  /** Reads out a condition rather than offering an action — the weather, say. */
  status?: ReactNode;
  /** Sits on the eyebrow line, for an action that belongs to it rather than to the page. */
  eyebrowAction?: ReactNode;
  /** Lets one page rearrange its own heading without affecting the other nine. */
  className?: string;
}) {
  // Publishing the title is what lets the phone bar take it over once this
  // heading scrolls away; the ref is how the bar knows when that happens.
  usePageChrome({ title, subtitle, actions: pageActions });
  const back = useBackTarget();
  const trailing = actions ?? (pageActions ? (
    <PageActionButtons actions={pageActions} wideOnlyClassName={styles.wideOnlyPageAction} />
  ) : null);

  return (
    <header className={`${styles.pageHeading} ${className ?? ""}`}>
      <div>
        {eyebrow || eyebrowAction ? (
          <div className={styles.pageHeadingEyebrowRow}>
            {eyebrow ? <span className={styles.eyebrow}>{eyebrow}</span> : null}
            {eyebrowAction}
          </div>
        ) : null}
        <h1 data-page-heading>{title}</h1>
        {copy ? <p>{copy}</p> : null}
      </div>
      {back || trailing || status ? (
        // Back links and page actions are both carried by the phone bar, so on
        // a phone this row is an empty box — and `.pageHeading`'s 24px gap is a
        // row gap at that width, which put 24px of nothing above it. The row
        // goes only when it has nothing else in it: Today's weather sits here
        // and has to stay.
        <div className={`${styles.headingActions} ${actions || status ? "" : styles.headingActionsWideOnly}`}>
          {/* One derived link instead of the five each page used to write, and
              dropped on phones, where the bar carries it instead. */}
          {back ? (
            <span className={styles.wideOnlyBack}>
              <LinkButton href={back.href} icon={ArrowLeft} variant="secondary">{back.label}</LinkButton>
            </span>
          ) : null}
          {status}
          {trailing}
        </div>
      ) : null}
    </header>
  );
}

/**
 * A panel for the two states that have somewhere to go: nothing here yet, and
 * it did not load. Waiting is deliberately not one of them — it used to share
 * this shell, which made every load look like a status report, and it is now
 * the top-edge line in `Shell` instead.
 */
/** What to call a destination this panel offers, since it offers five. */
function destinationLabel(href: string) {
  if (href === "/globe") return "the globe";
  if (href === "/trips") return "trips";
  if (href === "/trips/new") return "trip setup";
  if (href === "/profile") return "your account";
  return "the trip";
}

export function RequestSurface({
  state,
  noun,
  error,
  onRetry,
  backHref = "/globe",
  title,
  copy,
  action,
}: {
  state: "empty" | "error";
  noun: string;
  error?: string | null;
  onRetry?: () => void;
  backHref?: string;
  /** When `No <noun> yet` is not what happened. */
  title?: string;
  /** A line under the heading, for saying why it is empty. */
  copy?: string;
  /**
   * What to offer instead of a way back.
   *
   * The default assumes the reader arrived from somewhere else and would like
   * to return. That is wrong whenever the panel is the result of something they
   * did on this page — a filter that matched nothing is not somewhere you go
   * back from, and the link would point at the page it is already on.
   */
  action?: ReactNode;
}) {
  const Icon = state === "error" ? CircleAlert : Plus;
  const heading = title ?? (state === "empty" ? `No ${noun} yet` : `Could not load ${noun}`);
  const fallback = state === "error" && onRetry ? (
    <Button icon={RotateCcw} onClick={onRetry} variant="secondary">Try again</Button>
  ) : (
    <LinkButton href={backHref} icon={ArrowLeft} variant="secondary">Back to {destinationLabel(backHref)}</LinkButton>
  );

  return (
    <section className={styles.stateSurface}>
      <span className={styles.stateIcon}><Icon aria-hidden="true" size={24} /></span>
      <h2>{heading}</h2>
      {copy ? <p>{copy}</p> : null}
      {!copy && state === "error" ? <p>{error || "Your saved data is unchanged."}</p> : null}
      {action ?? fallback}
    </section>
  );
}

export function formatRequestError(error: unknown, fallback: string) {
  // The request never reached anything, and nothing was kept on the device for
  // it. Say why, rather than the browser's "Failed to fetch".
  if (error instanceof TypeError && typeof navigator !== "undefined" && !navigator.onLine) {
    return "You are offline, and this is not saved on this device. Trippy keeps the trip in progress and the next one for offline use.";
  }
  return error instanceof Error ? error.message : fallback;
}
