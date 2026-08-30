"use client";

import {
  ArrowRight,
  Bell,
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
  Search,
  UserRound,
  Settings,
  ShieldAlert,
  Sparkles,
  Ticket,
  TrainFront,
  Upload,
  Video,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, CSSProperties, MouseEvent, ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import type { GlobeResponse } from "../../types";
import { useAuth } from "../layout/auth-provider";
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

function ProfileMenu({ initials, name, compact = false }: { initials: string; name: string; compact?: boolean }) {
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const containerRef = useDismissOnOutside(open, close);

  async function handleLogout() {
    close();
    // No navigation here. Signing out drops hasSession, and AuthGuard sends
    // the reader on; doing it here as well raced that with a second, different
    // destination.
    await logout();
  }

  return (
    <details className={styles.profileMenu} onToggle={(event) => setOpen(event.currentTarget.open)} open={open} ref={containerRef}>
      <summary aria-label={name ? `Account menu for ${name}` : "Account menu"} onClick={(event) => {
        event.preventDefault();
        setOpen((current) => !current);
      }}>
        <span className={styles.avatar}>{initials}</span>
        {compact ? null : <span className={styles.profileName}>{name}</span>}
      </summary>
      <div>
        <span className={styles.profileMenuHeader}>{name}</span>
        <Link className={styles.profileMenuItem} href="/profile" onClick={close}>
          <UserRound aria-hidden="true" size={15} />
          Profile
        </Link>
        <button className={styles.profileMenuItem} onClick={() => void handleLogout()} type="button">
          <LogOut aria-hidden="true" size={15} />
          Log out
        </button>
      </div>
    </details>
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
function MobileTabBar({ currentTripId }: { currentTripId?: string }) {
  const pathname = usePathname();
  const items = navigation(currentTripId);
  const activeIndex = items.findIndex(({ label, href }) => isNavItemActive(label, href, pathname));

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
            opacity: activeIndex < 0 ? 0 : 1,
          } as CSSProperties}
        />
        {items.map(({ label, icon: Icon, href }) => {
          const active = isNavItemActive(label, href, pathname);
          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={`${styles.tabBarItem} ${active ? styles.tabBarItemActive : ""}`}
              href={href}
              key={label}
            >
              <Icon aria-hidden="true" size={20} />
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
          <div className={styles.mobileBar}>
            {/* Tablets open the drawer from here. Phones navigate from the tab
                bar instead, so this is hidden at the phone breakpoint. */}
            <span className={styles.mobileMenuButton}>
              <IconButton label="Open navigation" icon={Menu} onClick={() => setDrawerOpen(true)} />
            </span>
            <Brand />
            <ProfileMenu compact initials={initials} name={displayName} />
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
              <IconButton label="Notifications" icon={Bell} />
              <ProfileMenu initials={initials} name={displayName} />
            </div>
          </header>

          <main className={`${styles.content} ${fullBleed ? styles.contentFullBleed : ""}`}>{children}</main>

          <MobileTabBar currentTripId={currentTrip?.id ?? navTripId} />
        </div>
      </div>
    </div>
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
