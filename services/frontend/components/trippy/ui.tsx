"use client";

import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Clock3,
  CloudOff,
  Film,
  Globe2,
  ImageIcon,
  Link2,
  Luggage,
  MapPin,
  LogOut,
  Menu,
  MoreVertical,
  Navigation,
  Plane,
  Plus,
  Scale,
  Search,
  UserRound,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Ticket,
  TrainFront,
  Upload,
  Video,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, CSSProperties, MouseEvent, ReactNode } from "react";
import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import type { GlobeResponse, LegalDocumentState } from "../../types";
import { useAuth } from "../layout/auth-provider";
import { useUploadQueue } from "../upload/upload-queue-provider";
import { CueCatalog } from "./cues";
import { ChecklistRow, DetailSection, Fact, FactGrid, ResourceList, ResourceRow } from "./detail-components";
import { PlaceIcon, TravelIcon } from "./travel-components";
import styles from "./ui.module.css";
import { useDismissOnOutside } from "./use-dismiss-on-outside";

type ButtonVariant = "primary" | "secondary" | "tertiary" | "danger";
type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger";

const buttonStyles: Record<ButtonVariant, string> = {
  primary: styles.buttonPrimary,
  secondary: styles.buttonSecondary,
  tertiary: styles.buttonTertiary,
  danger: styles.buttonDanger,
};

const badgeStyles: Record<BadgeTone, string> = {
  neutral: styles.badgeNeutral,
  info: styles.badgeInfo,
  success: styles.badgeSuccess,
  warning: styles.badgeWarning,
  danger: styles.badgeDanger,
};

export function Button({
  variant = "primary",
  icon: Icon,
  compact = false,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  icon?: LucideIcon;
  /** Inline action sized for a dense row; collapses to an icon below 640px. */
  compact?: boolean;
}) {
  return (
    <button
      className={`${styles.button} ${buttonStyles[variant]} ${compact ? styles.buttonCompact : ""} ${className}`}
      type="button"
      {...props}
    >
      {Icon ? <Icon aria-hidden="true" size={compact ? 14 : 16} /> : null}
      {compact ? <span className={styles.buttonLabel}>{children}</span> : children}
    </button>
  );
}

export function LinkButton({
  variant = "primary",
  icon: Icon,
  compact = false,
  children,
  className = "",
  ...props
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
  variant?: ButtonVariant;
  icon?: LucideIcon;
  /** Inline action sized for a dense row; collapses to an icon below 640px. */
  compact?: boolean;
}) {
  return (
    <Link
      className={`${styles.button} ${buttonStyles[variant]} ${compact ? styles.buttonCompact : ""} ${className}`}
      {...props}
    >
      {Icon ? <Icon aria-hidden="true" size={compact ? 14 : 16} /> : null}
      {compact ? <span className={styles.buttonLabel}>{children}</span> : children}
    </Link>
  );
}

export function IconButton({
  label,
  icon: Icon,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  label: string;
  icon: LucideIcon;
}) {
  return (
    <button
      aria-label={label}
      className={styles.iconButton}
      title={label}
      type="button"
      {...props}
    >
      <Icon aria-hidden="true" size={18} />
    </button>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={`${styles.badge} ${badgeStyles[tone]}`}>{children}</span>;
}

function navigation(currentTripId?: string) {
  const tripPath = currentTripId ? `/trips/${currentTripId}` : null;
  const items = [
    { label: "Globe", icon: Globe2, href: "/globe" },
    { label: "Trips", icon: Luggage, href: "/trips" },
    { label: "Memories", icon: ImageIcon, href: tripPath ? `${tripPath}/memories` : "/memories" },
    { label: "Today", icon: Clock3, href: "/today" },
  ];

  if (process.env.NODE_ENV === "development") {
    items.push({ label: "Components", icon: Settings, href: "/design-system" });
  }

  return items;
}

/**
 * The phone tab bar's own destinations, in its own order.
 *
 * Deliberately not `navigation()`. That list is shared with the sidebar and
 * the drawer, so reordering it would reorder the desktop navigation too, and
 * Profile does not belong there — the account button is its own control on a
 * wide screen. It also carries the dev-only Components entry, and five tabs
 * with Globe dead centre only works at five.
 */
function tabBarItems(currentTripId?: string) {
  const tripPath = currentTripId ? `/trips/${currentTripId}` : null;
  return [
    { label: "Memories", icon: ImageIcon, href: tripPath ? `${tripPath}/memories` : "/memories" },
    { label: "Trips", icon: Luggage, href: "/trips" },
    // The way home, and the only one that says so.
    { label: "Globe", icon: Globe2, href: "/globe", center: true },
    { label: "Today", icon: Clock3, href: "/today" },
    { label: "Profile", icon: UserRound, href: "/profile", avatar: true },
  ];
}

/**
 * The account button. A link, not a menu.
 *
 * It used to be a dropdown holding Profile, the two legal pages and Log out —
 * a menu whose only job was to offer a menu. All of it now lives on the
 * account page, which is one tap away instead of two and is a place you can
 * link to, go back to, and land on from a phone.
 */
function ProfileMenu({ initials, name, compact = false }: { initials: string; name: string; compact?: boolean }) {
  return (
    <Link
      aria-label={name ? `Account: ${name}` : "Account"}
      className={styles.profileLink}
      href="/profile"
    >
      <span className={styles.avatar}>{initials}</span>
      {compact ? null : <span className={styles.profileName}>{name}</span>}
    </Link>
  );
}

/** Which nav entry owns the current path. Shared by the sidebar and the phone
 *  tab bar so the two can never disagree about where you are. */
function isNavItemActive(label: string, href: string, pathname: string) {
  if (label === "Globe") {
    return pathname === "/globe" || pathname === "/dashboard";
  }
  if (label === "Trips") {
    return pathname === href || (pathname.startsWith(`${href}/`) && !pathname.endsWith("/memories"));
  }
  if (label === "Memories") {
    return pathname.endsWith("/memories");
  }
  // Every account sub-page is still the account tab.
  if (label === "Profile") {
    return pathname.startsWith("/profile");
  }
  return pathname === href;
}

function AppNavigation({ onNavigate, currentTripId }: { onNavigate?: () => void; currentTripId?: string }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Trippy navigation" className={styles.nav}>
      {navigation(currentTripId).map(({ label, icon: Icon, href }) => {
        const active = isNavItemActive(label, href, pathname);
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={`${styles.navItem} ${active ? styles.navItemActive : ""}`}
            href={href}
            key={label}
            onClick={onNavigate}
          >
            <Icon aria-hidden="true" size={18} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Phone navigation. Floats above the content so every section is one thumb
 * away, and marks the active tab with a rail segment that travels to it: the
 * same figure as the loading line and the timeline rail.
 */
function MobileTabBar({ currentTripId, initials }: { currentTripId?: string; initials: string }) {
  const pathname = usePathname();
  const items = tabBarItems(currentTripId);
  const activeIndex = items.findIndex(({ label, href }) => isNavItemActive(label, href, pathname));
  const centerActive = activeIndex >= 0 && Boolean(items[activeIndex].center);

  return (
    /* The dock spans the full width beneath the bar. It exists so taps in the
       gaps around a floating bar cannot reach whatever is underneath, and it
       carries the blur that separates the bar from the page. */
    <div className={styles.tabDock}>
      <nav aria-label="Trippy sections" className={styles.tabBar}>
        <span
          aria-hidden="true"
          className={styles.tabBarPill}
          style={{
            "--tab-count": items.length,
            "--tab-index": Math.max(activeIndex, 0),
            // The grid is still five equal columns, so the pill's arithmetic
            // lands correctly on the four ordinary tabs. On Globe it hides:
            // the disc carries its own active state, and a pill sliding
            // underneath it would read as a second one.
            opacity: activeIndex < 0 || centerActive ? 0 : 1,
          } as CSSProperties}
        />
        {items.map((item) => {
          const { label, icon: Icon, href } = item;
          const active = isNavItemActive(label, href, pathname);

          if (item.center) {
            return (
              <Link
                aria-current={active ? "page" : undefined}
                aria-label={label}
                className={`${styles.tabBarCenter} ${active ? styles.tabBarCenterActive : ""}`}
                href={href}
                key={label}
              >
                <Icon aria-hidden="true" size={26} />
              </Link>
            );
          }

          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={`${styles.tabBarItem} ${active ? styles.tabBarItemActive : ""}`}
              href={href}
              key={label}
            >
              {item.avatar ? (
                <span aria-hidden="true" className={styles.tabBarAvatar}>{initials}</span>
              ) : (
                <Icon aria-hidden="true" size={20} />
              )}
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function Brand() {
  return (
    <div className={styles.brand}>
      <span className={styles.brandMark}>
        <Image alt="" className={styles.brandMarkLight} height={36} src="/pwa/trippy-mark-light.svg" width={36} />
        <Image alt="" className={styles.brandMarkDark} height={36} src="/pwa/trippy-mark-dark.svg" width={36} />
      </span>
      Trippy
    </div>
  );
}

type PrivateSearchResult = {
  id: string;
  tripId: string;
  title: string;
  detail: string;
};

function PrivateSearch() {
  const router = useRouter();
  const { authorizedRequest, isAuthenticated } = useAuth();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PrivateSearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const normalized = query.trim().toLowerCase();
    if (!isAuthenticated || normalized.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void authorizedRequest<GlobeResponse>("/trips/globe/")
        .then((response) => {
          if (cancelled) return;
          const matches: PrivateSearchResult[] = [];
          response.trips.forEach((trip) => {
            const tripText = [trip.title, trip.main_location].filter(Boolean).join(" ").toLowerCase();
            if (tripText.includes(normalized)) {
              matches.push({
                id: `trip-${trip.id}`,
                tripId: trip.id,
                title: trip.title,
                detail: trip.main_location || "Trip",
              });
            }
            trip.destinations.forEach((destination) => {
              const destinationText = [destination.label, destination.country_code]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
              if (destinationText.includes(normalized)) {
                matches.push({
                  id: `destination-${destination.id}`,
                  tripId: trip.id,
                  title: destination.label,
                  detail: `${trip.title}${destination.country_code ? ` · ${destination.country_code}` : ""}`,
                });
              }
            });
          });
          setResults(matches.slice(0, 8));
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [authorizedRequest, isAuthenticated, query]);

  function openResult(result: PrivateSearchResult) {
    setOpen(false);
    setQuery("");
    window.dispatchEvent(new Event("trippy:navigation-start"));
    router.push(`/trips/${result.tripId}`);
  }

  return (
    <div className={styles.topSearch} onBlur={() => window.setTimeout(() => setOpen(false), 120)}>
      <label>
        <Search aria-hidden="true" size={18} />
        <span className={styles.visuallyHidden}>Search trips and places</span>
        <input
          aria-autocomplete="list"
          aria-expanded={open}
          className={`${styles.input} ${styles.inputWithIcon}`}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
            if (event.key === "Enter" && results[0]) {
              event.preventDefault();
              openResult(results[0]);
            }
          }}
          placeholder="Search trips and places"
          role="combobox"
          value={query}
        />
      </label>
      {open && query.trim().length >= 2 ? (
        <div className={styles.topSearchResults} role="listbox">
          {loading ? <span className={styles.topSearchState}>Searching</span> : null}
          {!loading && results.length ? results.map((result) => (
            <button key={result.id} onMouseDown={(event) => event.preventDefault()} onClick={() => openResult(result)} role="option" type="button">
              <MapPin aria-hidden="true" size={16} />
              <span><strong>{result.title}</strong><small>{result.detail}</small></span>
            </button>
          )) : null}
          {!loading && !results.length ? <span className={styles.topSearchState}>No matches in your travel library</span> : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * What a page can put in the phone header.
 *
 * Declared as data rather than JSX because one action has to appear in two
 * places that are not in the same DOM subtree — the page's own action row and
 * the sticky bar above it — so the `display: contents` trick the Memories
 * heading uses cannot reach across. One declaration, two renderers.
 */
export type PageAction = {
  id: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  onClick?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** In the bar itself rather than behind its overflow button. Two at most. */
  primary?: boolean;
};

const NO_ACTIONS: PageAction[] = [];

/** Kept in step with `.mobileBar`'s min-height in ui.module.css. */
const MOBILE_BAR_HEIGHT = 64;

type PageChromePayload = { title: string; subtitle: string; actions: PageAction[] };

const NO_CHROME: PageChromePayload = { title: "", subtitle: "", actions: NO_ACTIONS };

const PageChromeContext = createContext<{
  publish: (payload: PageChromePayload) => void;
  back: { href: string; label: string } | null;
} | null>(null);

/** Where back goes from the current route, for a heading that renders its own. */
export function useBackTarget() {
  return useContext(PageChromeContext)?.back ?? null;
}

/**
 * Tell the shell what this page is called and what it offers.
 *
 * Only works from inside `Shell`, which is where the provider lives — a page
 * component renders `Shell` and therefore sits above it. Pages that do not use
 * `PageHeading` publish with the `PageChrome` component instead, which is
 * rendered as a child and so is in scope.
 *
 * The element the bar watches is found by its `data-page-heading` attribute
 * rather than passed as a ref, for the same reason.
 */
export function usePageChrome({ title, subtitle, actions }: {
  title?: string | null;
  subtitle?: string | null;
  actions?: PageAction[];
}) {
  const context = useContext(PageChromeContext);
  const publish = context?.publish;
  const resolvedTitle = title ?? "";
  const resolvedSubtitle = subtitle ?? "";
  const resolvedActions = actions ?? NO_ACTIONS;
  // Actions close over page state, so the array is rebuilt every render. The
  // effect keys on what the bar can actually see rather than on identity.
  const signature = resolvedActions
    .map((action) => `${action.id}:${action.label}:${action.href ?? ""}:${action.disabled ? "off" : "on"}`)
    .join("|");
  const latest = useRef(resolvedActions);
  latest.current = resolvedActions;

  useEffect(() => {
    if (!publish) return undefined;
    publish({ title: resolvedTitle, subtitle: resolvedSubtitle, actions: latest.current });
    // Cleared on the way out, so a title never survives into the next route.
    return () => publish(NO_CHROME);
  }, [publish, resolvedTitle, resolvedSubtitle, signature]);
}

/** `usePageChrome` as a child, for a page that keeps its own heading. */
export function PageChrome(chrome: {
  title?: string | null;
  subtitle?: string | null;
  actions?: PageAction[];
}) {
  usePageChrome(chrome);
  return null;
}

const ROOT_PATHS = new Set(["/globe", "/dashboard", "/trips", "/today", "/memories", "/design-system"]);

/**
 * Where back goes from here, and what to call it.
 *
 * Derived from the path rather than written per page: five pages each had their
 * own link and between them used five labels, three of which named the page
 * being left rather than the one being returned to.
 */
export function backTarget(pathname: string, currentTrip?: { id: string; title: string } | null) {
  if (ROOT_PATHS.has(pathname)) return null;
  if (pathname === "/profile") return { href: "/globe", label: "Globe" };
  // Everything under the account hub returns to it, the way everything under a
  // trip returns to the trip.
  if (pathname.startsWith("/profile/")) return { href: "/profile", label: "Account" };

  const trip = /^\/trips\/([^/]+)(\/.+)?$/.exec(pathname);
  if (!trip) return null;
  // `/trips/new` arrives here too, and returns to the library like a trip does.
  if (!trip[2]) return { href: "/trips", label: "Trips" };
  // Memories is a tab, not somewhere you went from the trip — `isNavItemActive`
  // already lights the tab bar for it — so it has no parent to go back to.
  if (trip[2] === "/memories") return null;
  // Everything under a trip returns to the trip, whose title is the only useful
  // name for it. The trip may not have loaded yet, hence the fallback.
  return { href: `/trips/${trip[1]}`, label: currentTrip?.title || "Trip" };
}

/** A page's actions as buttons, for a heading row that has room for words. */
export function PageActionButtons({
  actions,
  wideOnlyClassName = "",
}: {
  actions: PageAction[];
  /**
   * Applied when the phone bar carries these actions too, so the page is not
   * offering the same button twice on the screen with the least room for it.
   */
  wideOnlyClassName?: string;
}) {
  return (
    <>
      {actions.map((action) => {
        const button = action.href ? (
          <LinkButton href={action.href} icon={action.icon} variant={action.variant ?? "secondary"}>
            {action.label}
          </LinkButton>
        ) : (
          <Button
            disabled={action.disabled}
            icon={action.icon}
            onClick={action.onClick}
            variant={action.variant ?? "secondary"}
          >
            {action.label}
          </Button>
        );
        // Wrapped rather than given the class directly: a class on the button
        // ties with `.button` on specificity, and which one wins then depends on
        // the order two CSS modules happen to land in — which differs per route.
        return wideOnlyClassName ? (
          <span className={wideOnlyClassName} key={action.id}>{button}</span>
        ) : (
          <Fragment key={action.id}>{button}</Fragment>
        );
      })}
    </>
  );
}

/** The same actions in a 64px bar: two as icons, the rest behind a menu. */
function MobileBarActions({ actions }: { actions: PageAction[] }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const containerRef = useDismissOnOutside(open, close);

  const primary = actions.filter((action) => action.primary).slice(0, 2);
  const overflow = actions.filter((action) => !primary.includes(action));
  if (!actions.length) return null;

  return (
    <div className={styles.mobileBarActions}>
      {primary.map((action) => {
        const className = `${styles.mobileBarAction} ${action.variant === "primary" ? styles.mobileBarActionPrimary : ""}`;
        const Icon = action.icon;
        return action.href ? (
          <Link aria-label={action.label} className={className} href={action.href} key={action.id} title={action.label}>
            <Icon aria-hidden="true" size={18} />
          </Link>
        ) : (
          <button
            aria-label={action.label}
            className={className}
            disabled={action.disabled}
            key={action.id}
            onClick={action.onClick}
            title={action.label}
            type="button"
          >
            <Icon aria-hidden="true" size={18} />
          </button>
        );
      })}

      {overflow.length ? (
        <details
          className={styles.mobileBarMenu}
          onToggle={(event) => setOpen(event.currentTarget.open)}
          open={open}
          ref={containerRef}
        >
          <summary
            aria-label="More actions"
            className={styles.mobileBarAction}
            onClick={(event) => {
              event.preventDefault();
              setOpen((current) => !current);
            }}
            title="More actions"
          >
            <MoreVertical aria-hidden="true" size={18} />
          </summary>
          <div>
            {overflow.map((action) => {
              const Icon = action.icon;
              return action.href ? (
                <Link className={styles.mobileBarMenuItem} href={action.href} key={action.id} onClick={close}>
                  <Icon aria-hidden="true" size={15} />
                  {action.label}
                </Link>
              ) : (
                <button
                  className={styles.mobileBarMenuItem}
                  disabled={action.disabled}
                  key={action.id}
                  onClick={() => {
                    close();
                    action.onClick?.();
                  }}
                  type="button"
                >
                  <Icon aria-hidden="true" size={15} />
                  {action.label}
                </button>
              );
            })}
          </div>
        </details>
      ) : null}
    </div>
  );
}

/**
 * The strip for a document that is told rather than agreed to.
 *
 * A privacy policy describes what Trippy does; it is not a bargain, and asking
 * somebody to "accept" it would misdescribe it — and imply a consent Trippy
 * does not rely on. So this interrupts nothing. Acknowledging it is what makes
 * it go, and that acknowledgement is recorded, which is why it does not come
 * back tomorrow.
 */
function LegalNotice({ documents }: { documents: LegalDocumentState[] }) {
  const { acceptLegalDocuments, refreshProfile } = useAuth();
  const [dismissing, setDismissing] = useState(false);

  if (documents.length === 0) return null;
  const [first] = documents;

  return (
    <aside className={styles.legalNotice}>
      <ShieldCheck aria-hidden="true" size={18} />
      <p>
        The <Link href={first.path}>{first.label}</Link> was updated. Nothing about your account has
        changed, and there is nothing you need to do.
      </p>
      <Button
        compact
        disabled={dismissing}
        onClick={() => {
          setDismissing(true);
          void acceptLegalDocuments(documents.map((entry) => entry.document))
            // No reload here, unlike the blocking screen: nothing was refused,
            // so the page below is intact and only this strip has to go.
            .then(refreshProfile)
            .catch(() => setDismissing(false));
        }}
        variant="secondary"
      >
        Got it
      </Button>
    </aside>
  );
}

/** A count of uploads still running, wherever you have wandered off to. */
function UploadActivity() {
  const { activeCount } = useUploadQueue();
  if (activeCount === 0) return null;
  return (
    <p aria-live="polite" className={styles.uploadActivity} role="status">
      <Upload aria-hidden="true" size={15} />
      {activeCount === 1 ? "Uploading 1 memory" : `Uploading ${activeCount} memories`}
      <small>They will appear on the trip&apos;s memories page.</small>
    </p>
  );
}

export function Shell({
  children,
  currentTrip,
  navTripId,
  busy = false,
  fullBleed = false,
}: {
  children: ReactNode;
  currentTrip?: { id: string; title: string } | null;
  /**
   * The page is fetching its own data. Shows the same top-edge line as a route
   * change rather than replacing the content with a panel, so the heading and
   * chrome stay put and nothing jumps when the data lands.
   */
  busy?: boolean;
  /**
   * Targets the trip-scoped nav entries on pages that know a trip without
   * displaying one, so Memories links straight to it instead of bouncing
   * through /memories to resolve the same trip a second time. Kept apart from
   * `currentTrip`, which also claims the trip in the sidebar footer.
   */
  navTripId?: string;
  fullBleed?: boolean;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [routePending, setRoutePending] = useState(false);
  const routePendingTimer = useRef<number | null>(null);
  const pathname = usePathname();
  const { user, ready } = useAuth();
  // Before the session check settles there is no name to show. "Traveler" would
  // paint and then change, so the account button stays wordless until it lands.
  const displayName = user?.first_name || user?.username || "";
  const initials = displayName.slice(0, 2).toUpperCase();
  // Three sources, one indicator: a click heading elsewhere, the session check
  // on a cold load, and the page's own fetch.
  const showProgress = routePending || !ready || busy;

  const [chrome, setChrome] = useState<PageChromePayload>(NO_CHROME);
  const [titleTaken, setTitleTaken] = useState(false);
  const contentRef = useRef<HTMLElement | null>(null);
  const back = backTarget(pathname, currentTrip);

  const publish = useCallback((payload: PageChromePayload) => setChrome(payload), []);

  // Re-run once the page has published a title, which is also when its heading
  // has mounted, and again on every route change.
  useEffect(() => {
    setTitleTaken(false);
    if (typeof window === "undefined") return undefined;
    // Only phones swap the title into the bar, so no other viewport measures
    // anything or listens to anything.
    if (!window.matchMedia("(max-width: 640px)").matches) return undefined;
    const heading = contentRef.current?.querySelector<HTMLElement>("[data-page-heading]");
    if (!heading) return undefined;

    // A scroll listener rather than an IntersectionObserver, which is the
    // tidier tool for this: observer callbacks are frame-driven and so are
    // impossible to exercise in an unfocused browser, and this behaviour is
    // worth being able to prove. Scroll events are already coalesced to about
    // one a frame, so a single rect read in the handler costs the same as the
    // rAF throttle it replaces.
    const measure = () => {
      // The bar is sticky, so the title counts as gone once it has passed
      // behind the bar rather than when it leaves the viewport.
      setTitleTaken(heading.getBoundingClientRect().bottom <= MOBILE_BAR_HEIGHT);
    };
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [pathname, chrome.title]);

  const pageChrome = useMemo(() => ({ publish, back }), [publish, back]);

  useEffect(() => {
    function finishRoutePending() {
      setRoutePending(false);
      if (routePendingTimer.current !== null) {
        window.clearTimeout(routePendingTimer.current);
        routePendingTimer.current = null;
      }
    }

    finishRoutePending();
    return finishRoutePending;
  }, [pathname]);

  useEffect(() => {
    function startRoutePending() {
      setRoutePending(true);
      if (routePendingTimer.current !== null) {
        window.clearTimeout(routePendingTimer.current);
      }
      routePendingTimer.current = window.setTimeout(() => {
        setRoutePending(false);
        routePendingTimer.current = null;
      }, 9000);
    }

    window.addEventListener("trippy:navigation-start", startRoutePending);
    return () => window.removeEventListener("trippy:navigation-start", startRoutePending);
  }, []);

  function handleRouteIntent(event: MouseEvent<HTMLDivElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
    if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;

    const url = new URL(anchor.href);
    if (url.origin !== window.location.origin) return;
    if (
      url.pathname === window.location.pathname &&
      url.search === window.location.search &&
      url.hash === window.location.hash
    ) {
      return;
    }

    window.dispatchEvent(new Event("trippy:navigation-start"));
  }

  return (
    <PageChromeContext.Provider value={pageChrome}>
    <div className={`${styles.root} ${fullBleed ? styles.rootFullBleed : ""}`} onClickCapture={handleRouteIntent}>
      {showProgress ? (
        <div aria-live="polite" className={styles.routeProgress} role="status">
          <span aria-hidden="true" />
          <span className={styles.visuallyHidden}>Loading</span>
        </div>
      ) : null}
      <div className={styles.shell}>
        <aside className={styles.sidebar}>
          <Brand />
          <AppNavigation currentTripId={currentTrip?.id ?? navTripId} />
          <div className={styles.sidebarFooter}>
            <strong>{currentTrip?.title ?? "No trip selected"}</strong>
            <span>{currentTrip ? "Selected trip" : "Open from trip library"}</span>
          </div>
        </aside>

        <div className={styles.workspace}>
          {/* Between 641 and 860px this keeps the shape it has always had:
              menu, wordmark, avatar. Everything below is rendered for phones
              and hidden above them, so the tablet bar is untouched. */}
          <div className={styles.mobileBar} data-title-taken={titleTaken ? "true" : undefined}>
            {/* Tablets open the drawer from here. Phones navigate from the tab
                bar instead, so this is hidden at the phone breakpoint. */}
            <span className={styles.mobileMenuButton}>
              <IconButton label="Open navigation" icon={Menu} onClick={() => setDrawerOpen(true)} />
            </span>

            <div className={styles.mobileBarLeading}>
              {back ? (
                <Link aria-label={`Back to ${back.label}`} className={styles.mobileBack} href={back.href}>
                  <ArrowLeft aria-hidden="true" size={18} />
                </Link>
              ) : null}
              {/* The app's name until the page's own has scrolled away, then the
                  page's instead — never both. On Globe there is no page title
                  to take over, so the wordmark simply stays. */}
              <span className={styles.mobileBarBrand}>
                <Brand />
              </span>
              {/* Rendered only once the heading has gone behind the bar, so the
                  title is never on screen twice. Mounting it is what plays its
                  entrance. */}
              {titleTaken && chrome.title ? (
                <span className={styles.mobileBarHeading}>
                  <strong>{chrome.title}</strong>
                  {chrome.subtitle ? <small>{chrome.subtitle}</small> : null}
                </span>
              ) : null}
            </div>

            <div className={styles.mobileBarTrailing}>
              <MobileBarActions actions={chrome.actions} />
              {/* Phones reach the account from the tab bar, so this is hidden
                  at that breakpoint — the same arrangement the drawer trigger
                  above uses. Tablets have no tab bar and keep it. */}
              <span className={styles.mobileBarAccount}>
                <ProfileMenu compact initials={initials} name={displayName} />
              </span>
            </div>
          </div>

          {/* Kept mounted rather than conditionally rendered so it can animate
              out as well as in. CSS hides it from the tab order when closed. */}
          <button
            aria-label="Close navigation"
            className={`${styles.mobileOverlay} ${drawerOpen ? styles.mobileOverlayOpen : ""}`}
            onClick={() => setDrawerOpen(false)}
            tabIndex={drawerOpen ? undefined : -1}
            type="button"
          />
          <aside className={`${styles.mobileDrawer} ${drawerOpen ? styles.mobileDrawerOpen : ""}`}>
            <div className={styles.mobileDrawerHeader}>
              <Brand />
              <IconButton label="Close navigation" icon={X} onClick={() => setDrawerOpen(false)} />
            </div>
            <AppNavigation currentTripId={currentTrip?.id ?? navTripId} onNavigate={() => setDrawerOpen(false)} />
          </aside>

          <header className={styles.topbar}>
            <PrivateSearch />
            <div className={styles.topActions}>
              {/* No notifications bell until there is a reminders list for it to
                  open (UX 11). A button that does nothing reads as broken. */}
              <ProfileMenu initials={initials} name={displayName} />
            </div>
          </header>

          <main className={`${styles.content} ${fullBleed ? styles.contentFullBleed : ""}`} ref={contentRef}>
            {/* Uploads outlive the page that started them, so once you have
                navigated off memories this is the only sign they are running. */}
            <UploadActivity />
            {/* Documents that changed but are told rather than agreed to.
                Suppressed entirely while something blocking is outstanding:
                that screen settles every document at once, so a notice beside
                it would be asking twice for the same thing. */}
            <LegalNotice
              documents={
                user?.legal?.blocking
                  ? []
                  : (user?.legal?.outstanding ?? []).filter((doc) => !doc.blocking)
              }
            />
            {children}
          </main>

          <MobileTabBar currentTripId={currentTrip?.id ?? navTripId} initials={initials} />
        </div>
      </div>
    </div>
    </PageChromeContext.Provider>
  );
}

export function TripCard({
  title,
  location,
  dates,
  items,
  status,
  tone,
}: {
  title: string;
  location: string;
  dates: string;
  items: number;
  status: string;
  tone: BadgeTone;
}) {
  return (
    <article className={`${styles.card} ${styles.tripCard}`}>
      <div>
        <div className={styles.tripCardTop}>
          <Plane aria-hidden="true" color="var(--trippy-primary)" size={20} />
          <Badge tone={tone}>{status}</Badge>
        </div>
        <h3>{title}</h3>
        <p>{location}</p>
        <div className={styles.tripMeta}>
          <span><CalendarDays aria-hidden="true" size={15} />{dates}</span>
          <span><Clock3 aria-hidden="true" size={15} />{items} timeline items</span>
        </div>
      </div>
      <Button variant="secondary">Open trip <ArrowRight aria-hidden="true" size={16} /></Button>
    </article>
  );
}

const timelineRows = [
  { time: "07:15", title: "Flight to Madrid", meta: "JFK to MAD · Iberia IB6250", icon: Plane, ticket: true },
  { time: "13:40", title: "Hotel check-in", meta: "Hotel Riu Plaza Espana", icon: Luggage, ticket: false },
  { time: "18:00", title: "Flamenco show", meta: "Tablao Torres Bermejas", icon: Sparkles, ticket: false },
];

export function Timeline() {
  const [expanded, setExpanded] = useState<number | null>(null);

  return (
    <div className={`${styles.card} ${styles.timeline}`}>
      <div className={styles.timelineHeader}>
        <h3>Today&apos;s timeline</h3>
        <Badge tone="info">Madrid</Badge>
      </div>
      {timelineRows.map((row, index) => {
        const Icon = row.icon;
        return (
          <div key={row.title}>
            <div className={styles.timelineRow}>
              <span className={styles.timelineTime}>{row.time}</span>
              <div className={styles.timelineCopy}>
                <strong>{row.title}</strong>
                <p><Icon aria-hidden="true" size={13} /> {row.meta}</p>
                {expanded === index ? <p>Be there by {row.time}. Local time Europe/Madrid.</p> : null}
              </div>
              <div className={styles.timelineActions}>
                <Badge tone={index === 2 ? "warning" : "info"}>Be there {row.time}</Badge>
                {row.ticket ? <Button variant="secondary" icon={Ticket}>Ticket</Button> : null}
                <IconButton
                  aria-expanded={expanded === index}
                  label={expanded === index ? "Collapse item" : "Expand item"}
                  icon={ChevronDown}
                  onClick={() => setExpanded(expanded === index ? null : index)}
                />
              </div>
            </div>
            {index < timelineRows.length - 1 ? (
              <div className={`${styles.gapRow} ${index === 1 ? styles.gapWarning : ""}`}>
                <Clock3 aria-hidden="true" size={15} />
                {index === 1 ? "Tight gap · 45 min" : "Free time · 3 hr 50 min"}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function NextAction() {
  return (
    <article className={`${styles.card} ${styles.nextAction}`}>
      <span className={styles.nextActionEyebrow}>Next up</span>
      <h3>Be at WiZink Center by 18:30</h3>
      <p>In 1 hr 12 min · Aitana, Metamorfosis Tour</p>
      <div className={styles.actionRow}>
        <Button variant="secondary" icon={Ticket}>Open ticket</Button>
        <Button variant="secondary" icon={MapPin}>Open map</Button>
        <IconButton label="More actions" icon={MoreVertical} />
      </div>
    </article>
  );
}

const allPlaces = [
  { name: "Madrid-Barajas Airport", address: "Madrid, Spain", kind: "Airport", icon: Plane },
  { name: "Madrid Atocha", address: "Plaza del Emperador Carlos V", kind: "Station", icon: TrainFront },
  { name: "Hotel Riu Plaza Espana", address: "Gran Via, 84", kind: "Hotel", icon: Luggage },
];

export function PlacePicker() {
  const [query, setQuery] = useState("Madrid");
  const [selected, setSelected] = useState(allPlaces[0].name);
  const results = useMemo(
    () => allPlaces.filter((place) => `${place.name} ${place.address}`.toLowerCase().includes(query.toLowerCase())),
    [query],
  );

  return (
    <div className={`${styles.card} ${styles.placePicker}`}>
      <h3>Find places</h3>
      <label className={styles.searchField}>
        <Search aria-hidden="true" size={17} />
        <span className={styles.visuallyHidden}>Search places</span>
        <input
          className={`${styles.input} ${styles.inputWithIcon}`}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search places"
          value={query}
        />
      </label>
      <div className={styles.placeResults}>
        {results.length ? results.map((place) => {
          const Icon = place.icon;
          const isSelected = selected === place.name;
          return (
            <button className={styles.placeResult} key={place.name} onClick={() => setSelected(place.name)} type="button">
              <span className={styles.placeResultMain}>
                <span className={styles.placeIcon}><Icon aria-hidden="true" size={18} /></span>
                <span>
                  <strong>{place.name}</strong>
                  <p>{place.address}</p>
                </span>
              </span>
              {isSelected ? <Check aria-label="Selected" color="var(--trippy-primary)" size={18} /> : <Badge>{place.kind}</Badge>}
            </button>
          );
        }) : <div className={styles.noResults}>No matching places</div>}
      </div>
    </div>
  );
}

export function MapPanel() {
  return (
    <div className={`${styles.card} ${styles.mapPanel}`}>
      <div className={styles.mapToolbar}>
        <h3>Madrid places</h3>
        <div className={styles.actionRow}>
          <Badge tone="success">3 saved</Badge>
          <IconButton label="Re-center map" icon={Navigation} />
        </div>
      </div>
      <div aria-label="Static map component preview" className={styles.mapCanvas} role="img">
        <span className={`${styles.mapBlock} ${styles.mapBlockOne}`} />
        <span className={`${styles.mapBlock} ${styles.mapBlockTwo}`} />
        <span className={`${styles.mapRoad} ${styles.mapRoadOne}`} />
        <span className={`${styles.mapRoad} ${styles.mapRoadTwo}`} />
        <span className={styles.mapRoute} />
        <span className={`${styles.marker} ${styles.markerStart}`}><MapPin aria-hidden="true" size={16} /></span>
        <span className={`${styles.marker} ${styles.markerEnd}`}><Plane aria-hidden="true" size={16} /></span>
        <span className={styles.mapLabel}><strong>Madrid-Barajas Airport</strong><span>Next destination · 19:40</span></span>
      </div>
    </div>
  );
}

const media = [
  { title: "Plaza Mayor", date: "4 May", icon: ImageIcon, className: "" },
  { title: "Mercado de San Miguel", date: "4 May · 0:18", icon: Video, className: styles.mediaPreviewWarm },
  { title: "Retiro Park", date: "5 May", icon: ImageIcon, className: styles.mediaPreviewGreen },
  { title: "Atocha Station", date: "6 May", icon: Film, className: styles.mediaPreviewBlue },
];

export function Media({ view }: { view: "grid" | "list" }) {
  return (
    <>
      <div className={styles.mediaActions}>
        <button className={styles.uploadAction} type="button">
          <span className={styles.uploadActionMain}>
            <span className={styles.uploadIcon}><Camera aria-hidden="true" size={20} /></span>
            <span><strong>Take photo</strong><p>Plaza Mayor</p></span>
          </span>
          <ChevronRight aria-hidden="true" size={18} />
        </button>
        <button className={styles.uploadAction} type="button">
          <span className={styles.uploadActionMain}>
            <span className={styles.uploadIcon}><Upload aria-hidden="true" size={20} /></span>
            <span><strong>Upload media</strong><p>Photos and videos</p></span>
          </span>
          <ChevronRight aria-hidden="true" size={18} />
        </button>
      </div>
      <div className={`${styles.mediaGrid} ${view === "list" ? styles.mediaGridList : ""}`}>
        {media.map((item, index) => {
          const Icon = item.icon;
          return (
            <article className={`${styles.card} ${styles.mediaCard}`} key={item.title}>
              <div className={`${styles.mediaPreview} ${item.className}`}>
                <Icon aria-hidden="true" size={32} />
                {index === 1 ? <span className={styles.mediaDuration}>0:18</span> : null}
              </div>
              <div className={styles.mediaBody}>
                <strong>{item.title}</strong>
                <div className={styles.mediaMeta}><MapPin aria-hidden="true" size={13} />{item.date}</div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}

export function SystemStates() {
  // Waiting is not in this catalogue on purpose: it is the top-edge progress
  // line, not a panel. These are the states that have somewhere to go.
  const states = [
    { title: "No memories yet", copy: "Add the first photo from this trip.", icon: Camera, iconClass: styles.stateIconInfo, action: "Upload media" },
    { title: "Trip could not load", copy: "Your saved trips are unchanged. Try the request again.", icon: CircleAlert, iconClass: styles.stateIconDanger, action: "Try again" },
    { title: "Map unavailable", copy: "Places and external map links remain available.", icon: CloudOff, iconClass: styles.stateIconWarning, action: "View places" },
    { title: "Access restricted", copy: "Only trip editors can change this itinerary.", icon: ShieldAlert, iconClass: styles.stateIconDanger, action: "Back to trips" },
  ];

  return (
    <div className={styles.stateGrid}>
      {states.map(({ title, copy, icon: Icon, iconClass, action }) => (
        <article className={`${styles.card} ${styles.stateCard}`} key={title}>
          <div className={styles.stateTitle}>
            <span className={`${styles.stateIcon} ${iconClass}`}><Icon aria-hidden="true" size={19} /></span>
            {title === "Map unavailable" ? <Badge tone="warning">Offline</Badge> : null}
          </div>
          <h3>{title}</h3>
          <p>{copy}</p>
          {action ? <Button variant="secondary">{action}</Button> : null}
        </article>
      ))}
    </div>
  );
}

export function DesignSystemView() {
  const [mode, setMode] = useState<"timeline" | "map">("timeline");
  const [traffic, setTraffic] = useState(false);
  const [mediaView, setMediaView] = useState<"grid" | "list">("grid");
  const [checklistDone, setChecklistDone] = useState(false);
  // Set after mount so the countdowns are computed once, in the browser,
  // rather than differing between the server render and hydration.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);

  return (
    <Shell>
      <header className={styles.pageHeader}>
        <div>
          <h1>Component library</h1>
          <p>Trippy Trippy · Spain Escape · Madrid, 4 May 2026</p>
        </div>
        <div className={styles.headerActions}>
          <Badge tone="success">Phase 1</Badge>
          <Button icon={Plus}>New trip</Button>
        </div>
      </header>

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h2>Foundations</h2><span>Semantic colour roles</span></div>
        <div className={styles.swatchGrid}>
          <div className={`${styles.swatch} ${styles.swatchPrimary}`}>Primary</div>
          <div className={`${styles.swatch} ${styles.swatchInk}`}>Text</div>
          <div className={`${styles.swatch} ${styles.swatchSurface}`}>Surface</div>
          <div className={`${styles.swatch} ${styles.swatchSuccess}`}>Success</div>
          <div className={`${styles.swatch} ${styles.swatchWarning}`}>Warning</div>
        </div>
      </section>

      <section className={styles.section} id="cues">
        <div className={styles.sectionHeader}><h2>Cues</h2><span>docs/DESIGN.md · light and dark</span></div>
        <div className={styles.cuePanels}>
          <div className={styles.cuePanel}>
            <span className={styles.cuePanelLabel}>Light</span>
            {now !== null ? <CueCatalog now={now} /> : null}
          </div>
          {/* The dark palette is defined but not switched on in the app yet;
              this panel is where it is reviewed. */}
          <div className={`${styles.cuePanel} ${styles.themeDark}`}>
            <span className={styles.cuePanelLabel}>Dark</span>
            {now !== null ? <CueCatalog now={now} /> : null}
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h2>Controls</h2><span>Default and interactive states</span></div>
        <div className={styles.controlGrid}>
          <div className={styles.controlGroup}>
            <span className={styles.controlLabel}>Commands</span>
            <div className={styles.buttonRow}>
              <Button icon={Plus}>Add place</Button>
              <Button variant="secondary" icon={Ticket}>Open ticket</Button>
              <Button variant="tertiary">View all</Button>
              <Button variant="danger">Delete</Button>
              <Button disabled>Unavailable</Button>
              <IconButton label="More options" icon={MoreVertical} />
            </div>
            <div className={styles.chipRow}>
              <Badge>Draft</Badge><Badge tone="info">Current</Badge><Badge tone="success">Confirmed</Badge><Badge tone="warning">Tight gap</Badge><Badge tone="danger">Overlap</Badge>
            </div>
          </div>
          <div className={styles.controlGroup}>
            <span className={styles.controlLabel}>Views</span>
            <div aria-label="Trip view" className={styles.segmented} role="group">
              {(["timeline", "map"] as const).map((value) => (
                <button
                  aria-pressed={mode === value}
                  className={`${styles.segment} ${mode === value ? styles.segmentActive : ""}`}
                  key={value}
                  onClick={() => setMode(value)}
                  type="button"
                >
                  {value === "timeline" ? "Timeline" : "Map"}
                </button>
              ))}
            </div>
            <div className={styles.toggleRow}>
              <span className={styles.toggleCopy}><strong>Traffic layer</strong><span>User controlled</span></span>
              <button
                aria-checked={traffic}
                aria-label="Traffic layer"
                className={`${styles.toggle} ${traffic ? styles.toggleOn : ""}`}
                onClick={() => setTraffic((current) => !current)}
                role="switch"
                type="button"
              />
            </div>
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h2>Travel iconography</h2><span>Semantic type and place colour</span></div>
        <div className={styles.travelIconCatalog}>
          <div><TravelIcon type="flight" /><span>Flight</span></div>
          <div><TravelIcon type="train" /><span>Rail</span></div>
          <div><TravelIcon type="hotel" /><span>Stay</span></div>
          <div><TravelIcon type="event" /><span>Event</span></div>
          <div><TravelIcon type="restaurant" /><span>Food</span></div>
          <div><TravelIcon type="transport" /><span>Transfer</span></div>
          <div><PlaceIcon category="airport" /><span>Airport</span></div>
          <div><PlaceIcon category="station" /><span>Station</span></div>
          <div><PlaceIcon category="city" /><span>City</span></div>
          <div><PlaceIcon category="activity" /><span>Activity</span></div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h2>Trips</h2><span>Planning states</span></div>
        <div className={styles.tripGrid}>
          <TripCard title="Spain Escape" location="Madrid · Valencia · Barcelona" dates="2–10 May" items={12} status="Current" tone="info" />
          <TripCard title="Iceland Road Trip" location="Reykjavik and the south coast" dates="14–22 August" items={8} status="Upcoming" tone="success" />
          <TripCard title="Lisbon Weekend" location="Dates and places still open" dates="Open plan" items={0} status="Draft" tone="neutral" />
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h2>Timeline and next action</h2><span>Local trip time</span></div>
        <div className={styles.travelGrid}><Timeline /><NextAction /></div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h2>Record details</h2><span>Reusable detail, resource, and task rows</span></div>
        <div className={styles.travelGrid}>
          <DetailSection eyebrow="Booking" title="Overview">
            <FactGrid>
              <Fact label="Provider" value="Renfe" />
              <Fact label="Reference" value="Q7M4DL" />
              <Fact label="Payment" value="Paid" />
              <Fact label="Notes" value="Platform shown in the ticket app." wide />
            </FactGrid>
          </DetailSection>
          <DetailSection eyebrow="Preparation" title="Resources">
            <ResourceList>
              <ResourceRow href="https://example.com" icon={Ticket} meta="Ticket" title="Open rail ticket" />
              <ResourceRow icon={Link2} meta="Booking reference" title="Renfe app" />
            </ResourceList>
            <ChecklistRow checked={checklistDone} onChange={() => setChecklistDone((current) => !current)}>
              Download the offline ticket
            </ChecklistRow>
          </DetailSection>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h2>Places and map</h2><span>Selected trip only</span></div>
        <div className={styles.placesGrid}><PlacePicker /><MapPanel /></div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2>Memories</h2>
          <div className={styles.actionRow}>
            <div aria-label="Media view" className={styles.segmented} role="group">
              {(["grid", "list"] as const).map((value) => (
                <button
                  aria-pressed={mediaView === value}
                  className={`${styles.segment} ${mediaView === value ? styles.segmentActive : ""}`}
                  key={value}
                  onClick={() => setMediaView(value)}
                  type="button"
                >{value === "grid" ? "Grid" : "List"}</button>
              ))}
            </div>
            <Button icon={Sparkles}>Create recap</Button>
          </div>
        </div>
        <Media view={mediaView} />
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h2>System states</h2><span>Empty, error, unavailable, restricted</span></div>
        <SystemStates />
      </section>
    </Shell>
  );
}
