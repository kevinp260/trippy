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
  Menu,
  MoreVertical,
  Navigation,
  Plane,
  Plus,
  Search,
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
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent, ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import type { GlobeResponse } from "../../types";
import { useAuth } from "../layout/auth-provider";
import { TrippyChecklistRow, TrippyDetailSection, TrippyFact, TrippyFactGrid, TrippyResourceList, TrippyResourceRow } from "./trippy-detail-components";
import { TrippyPlaceIcon, TrippyTravelIcon } from "./trippy-travel-components";
import styles from "./trippy-ui.module.css";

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

export function TrippyButton({
  variant = "primary",
  icon: Icon,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  icon?: LucideIcon;
}) {
  return (
    <button className={`${styles.button} ${buttonStyles[variant]} ${className}`} type="button" {...props}>
      {Icon ? <Icon aria-hidden="true" size={16} /> : null}
      {children}
    </button>
  );
}

export function TrippyLinkButton({
  variant = "primary",
  icon: Icon,
  children,
  className = "",
  ...props
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
  variant?: ButtonVariant;
  icon?: LucideIcon;
}) {
  return (
    <Link className={`${styles.button} ${buttonStyles[variant]} ${className}`} {...props}>
      {Icon ? <Icon aria-hidden="true" size={16} /> : null}
      {children}
    </Link>
  );
}

export function TrippyIconButton({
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

export function TrippyBadge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={`${styles.badge} ${badgeStyles[tone]}`}>{children}</span>;
}

function navigation(currentTripId?: string) {
  const tripPath = currentTripId ? `/trips/${currentTripId}` : null;
  const items = [
    { label: "Globe", icon: Globe2, href: "/globe" },
    { label: "Trips", icon: Luggage, href: "/trips" },
    { label: "Memories", icon: ImageIcon, href: tripPath ? `${tripPath}/memories` : "/trips" },
    { label: "Today", icon: Clock3, href: "/today" },
  ];

  if (process.env.NODE_ENV === "development") {
    items.push({ label: "Components", icon: Settings, href: "/design-system" });
  }

  return items;
}

function TrippyNavigation({ onNavigate, currentTripId }: { onNavigate?: () => void; currentTripId?: string }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Trippy navigation" className={styles.nav}>
      {navigation(currentTripId).map(({ label, icon: Icon, href }) => {
        const active = label === "Globe"
          ? pathname === "/globe" || pathname === "/dashboard"
          : label === "Trips"
              ? pathname === href || (pathname.startsWith(`${href}/`) && !pathname.endsWith("/memories"))
              : label === "Memories"
                ? pathname.endsWith("/memories")
                : pathname === href;
        return (
          <Link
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

function TrippyBrand() {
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

function TrippyPrivateSearch() {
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

export function TrippyShell({
  children,
  currentTrip,
  fullBleed = false,
}: {
  children: ReactNode;
  currentTrip?: { id: string; title: string } | null;
  fullBleed?: boolean;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [routePending, setRoutePending] = useState(false);
  const routePendingTimer = useRef<number | null>(null);
  const pathname = usePathname();
  const { user } = useAuth();
  const displayName = user?.first_name || user?.username || "Traveler";
  const initials = displayName.slice(0, 2).toUpperCase();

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
      {routePending ? (
        <div aria-live="polite" className={styles.routeProgress} role="status">
          <span aria-hidden="true" />
          Opening page
        </div>
      ) : null}
      <div className={styles.shell}>
        <aside className={styles.sidebar}>
          <TrippyBrand />
          <TrippyNavigation currentTripId={currentTrip?.id} />
          <div className={styles.sidebarFooter}>
            <strong>{currentTrip?.title ?? "No trip selected"}</strong>
            <span>{currentTrip ? "Selected trip" : "Open from trip library"}</span>
          </div>
        </aside>

        <div className={styles.workspace}>
          <div className={styles.mobileBar}>
            <TrippyIconButton label="Open navigation" icon={Menu} onClick={() => setDrawerOpen(true)} />
            <TrippyBrand />
            <span className={styles.avatar}>{initials}</span>
          </div>

          {drawerOpen ? (
            <>
              <button
                aria-label="Close navigation"
                className={styles.mobileOverlay}
                onClick={() => setDrawerOpen(false)}
                type="button"
              />
              <aside className={styles.mobileDrawer}>
                <div className={styles.mobileDrawerHeader}>
                  <TrippyBrand />
                  <TrippyIconButton label="Close navigation" icon={X} onClick={() => setDrawerOpen(false)} />
                </div>
                <TrippyNavigation currentTripId={currentTrip?.id} onNavigate={() => setDrawerOpen(false)} />
              </aside>
            </>
          ) : null}

          <header className={styles.topbar}>
            <TrippyPrivateSearch />
            <div className={styles.topActions}>
              <TrippyIconButton label="Notifications" icon={Bell} />
              <div className={styles.profile}>
                <span className={styles.avatar}>{initials}</span>
                <span>{displayName}</span>
              </div>
            </div>
          </header>

          <main className={`${styles.content} ${fullBleed ? styles.contentFullBleed : ""}`}>{children}</main>
        </div>
      </div>
    </div>
  );
}

export function TrippyTripCard({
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
          <TrippyBadge tone={tone}>{status}</TrippyBadge>
        </div>
        <h3>{title}</h3>
        <p>{location}</p>
        <div className={styles.tripMeta}>
          <span><CalendarDays aria-hidden="true" size={15} />{dates}</span>
          <span><Clock3 aria-hidden="true" size={15} />{items} timeline items</span>
        </div>
      </div>
      <TrippyButton variant="secondary">Open trip <ArrowRight aria-hidden="true" size={16} /></TrippyButton>
    </article>
  );
}

const timelineRows = [
  { time: "07:15", title: "Flight to Madrid", meta: "JFK to MAD · Iberia IB6250", icon: Plane, ticket: true },
  { time: "13:40", title: "Hotel check-in", meta: "Hotel Riu Plaza Espana", icon: Luggage, ticket: false },
  { time: "18:00", title: "Flamenco show", meta: "Tablao Torres Bermejas", icon: Sparkles, ticket: false },
];

export function TrippyTimeline() {
  const [expanded, setExpanded] = useState<number | null>(null);

  return (
    <div className={`${styles.card} ${styles.timeline}`}>
      <div className={styles.timelineHeader}>
        <h3>Today&apos;s timeline</h3>
        <TrippyBadge tone="info">Madrid</TrippyBadge>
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
                <TrippyBadge tone={index === 2 ? "warning" : "info"}>Be there {row.time}</TrippyBadge>
                {row.ticket ? <TrippyButton variant="secondary" icon={Ticket}>Ticket</TrippyButton> : null}
                <TrippyIconButton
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

export function TrippyNextAction() {
  return (
    <article className={`${styles.card} ${styles.nextAction}`}>
      <span className={styles.nextActionEyebrow}>Next up</span>
      <h3>Be at WiZink Center by 18:30</h3>
      <p>In 1 hr 12 min · Aitana, Metamorfosis Tour</p>
      <div className={styles.actionRow}>
        <TrippyButton variant="secondary" icon={Ticket}>Open ticket</TrippyButton>
        <TrippyButton variant="secondary" icon={MapPin}>Open map</TrippyButton>
        <TrippyIconButton label="More actions" icon={MoreVertical} />
      </div>
    </article>
  );
}

const allPlaces = [
  { name: "Madrid-Barajas Airport", address: "Madrid, Spain", kind: "Airport", icon: Plane },
  { name: "Madrid Atocha", address: "Plaza del Emperador Carlos V", kind: "Station", icon: TrainFront },
  { name: "Hotel Riu Plaza Espana", address: "Gran Via, 84", kind: "Hotel", icon: Luggage },
];

export function TrippyPlacePicker() {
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
              {isSelected ? <Check aria-label="Selected" color="var(--trippy-primary)" size={18} /> : <TrippyBadge>{place.kind}</TrippyBadge>}
            </button>
          );
        }) : <div className={styles.noResults}>No matching places</div>}
      </div>
    </div>
  );
}

export function TrippyMapPanel() {
  return (
    <div className={`${styles.card} ${styles.mapPanel}`}>
      <div className={styles.mapToolbar}>
        <h3>Madrid places</h3>
        <div className={styles.actionRow}>
          <TrippyBadge tone="success">3 saved</TrippyBadge>
          <TrippyIconButton label="Re-center map" icon={Navigation} />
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

export function TrippyMedia({ view }: { view: "grid" | "list" }) {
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

export function TrippySystemStates() {
  const states = [
    { title: "Loading trip", copy: "", icon: Clock3, iconClass: "", action: null },
    { title: "No memories yet", copy: "Add the first photo from this trip.", icon: Camera, iconClass: styles.stateIconInfo, action: "Upload media" },
    { title: "Trip could not load", copy: "Your saved trips are unchanged. Try the request again.", icon: CircleAlert, iconClass: styles.stateIconDanger, action: "Try again" },
    { title: "Map unavailable", copy: "Places and external map links remain available.", icon: CloudOff, iconClass: styles.stateIconWarning, action: "View places" },
    { title: "Access restricted", copy: "Only trip editors can change this itinerary.", icon: ShieldAlert, iconClass: styles.stateIconDanger, action: "Back to trips" },
  ];

  return (
    <div className={styles.stateGrid}>
      {states.map(({ title, copy, icon: Icon, iconClass, action }, index) => (
        <article className={`${styles.card} ${styles.stateCard}`} key={title}>
          <div className={styles.stateTitle}>
            <span className={`${styles.stateIcon} ${iconClass}`}><Icon aria-hidden="true" size={19} /></span>
            {title === "Map unavailable" ? <TrippyBadge tone="warning">Offline</TrippyBadge> : null}
          </div>
          <h3>{title}</h3>
          {index === 0 ? (
            <div aria-label="Loading" className={styles.skeleton}>
              <span className={styles.skeletonLine} />
              <span className={`${styles.skeletonLine} ${styles.skeletonLineShort}`} />
              <span className={styles.skeletonLine} />
            </div>
          ) : <p>{copy}</p>}
          {action ? <TrippyButton variant="secondary">{action}</TrippyButton> : null}
        </article>
      ))}
    </div>
  );
}

export function TrippyDesignSystemView() {
  const [mode, setMode] = useState<"timeline" | "map">("timeline");
  const [traffic, setTraffic] = useState(false);
  const [mediaView, setMediaView] = useState<"grid" | "list">("grid");
  const [checklistDone, setChecklistDone] = useState(false);

  return (
    <TrippyShell>
      <header className={styles.pageHeader}>
        <div>
          <h1>Component library</h1>
          <p>Trippy Trippy · Spain Escape · Madrid, 4 May 2026</p>
        </div>
        <div className={styles.headerActions}>
          <TrippyBadge tone="success">Phase 1</TrippyBadge>
          <TrippyButton icon={Plus}>New trip</TrippyButton>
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
              <TrippyButton icon={Plus}>Add place</TrippyButton>
              <TrippyButton variant="secondary" icon={Ticket}>Open ticket</TrippyButton>
              <TrippyButton variant="tertiary">View all</TrippyButton>
              <TrippyButton variant="danger">Delete</TrippyButton>
              <TrippyButton disabled>Unavailable</TrippyButton>
              <TrippyIconButton label="More options" icon={MoreVertical} />
            </div>
            <div className={styles.chipRow}>
              <TrippyBadge>Draft</TrippyBadge><TrippyBadge tone="info">Current</TrippyBadge><TrippyBadge tone="success">Confirmed</TrippyBadge><TrippyBadge tone="warning">Tight gap</TrippyBadge><TrippyBadge tone="danger">Overlap</TrippyBadge>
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
          <div><TrippyTravelIcon type="flight" /><span>Flight</span></div>
          <div><TrippyTravelIcon type="train" /><span>Rail</span></div>
          <div><TrippyTravelIcon type="hotel" /><span>Stay</span></div>
          <div><TrippyTravelIcon type="event" /><span>Event</span></div>
          <div><TrippyTravelIcon type="restaurant" /><span>Food</span></div>
          <div><TrippyTravelIcon type="transport" /><span>Transfer</span></div>
          <div><TrippyPlaceIcon category="airport" /><span>Airport</span></div>
          <div><TrippyPlaceIcon category="station" /><span>Station</span></div>
          <div><TrippyPlaceIcon category="city" /><span>City</span></div>
          <div><TrippyPlaceIcon category="activity" /><span>Activity</span></div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h2>Trips</h2><span>Planning states</span></div>
        <div className={styles.tripGrid}>
          <TrippyTripCard title="Spain Escape" location="Madrid · Valencia · Barcelona" dates="2–10 May" items={12} status="Current" tone="info" />
          <TrippyTripCard title="Iceland Road Trip" location="Reykjavik and the south coast" dates="14–22 August" items={8} status="Upcoming" tone="success" />
          <TrippyTripCard title="Lisbon Weekend" location="Dates and places still open" dates="Open plan" items={0} status="Draft" tone="neutral" />
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h2>Timeline and next action</h2><span>Local trip time</span></div>
        <div className={styles.travelGrid}><TrippyTimeline /><TrippyNextAction /></div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h2>Record details</h2><span>Reusable detail, resource, and task rows</span></div>
        <div className={styles.travelGrid}>
          <TrippyDetailSection eyebrow="Booking" title="Overview">
            <TrippyFactGrid>
              <TrippyFact label="Provider" value="Renfe" />
              <TrippyFact label="Reference" value="Q7M4DL" />
              <TrippyFact label="Payment" value="Paid" />
              <TrippyFact label="Notes" value="Platform shown in the ticket app." wide />
            </TrippyFactGrid>
          </TrippyDetailSection>
          <TrippyDetailSection eyebrow="Preparation" title="Resources">
            <TrippyResourceList>
              <TrippyResourceRow href="https://example.com" icon={Ticket} meta="Ticket" title="Open rail ticket" />
              <TrippyResourceRow icon={Link2} meta="Booking reference" title="Renfe app" />
            </TrippyResourceList>
            <TrippyChecklistRow checked={checklistDone} onChange={() => setChecklistDone((current) => !current)}>
              Download the offline ticket
            </TrippyChecklistRow>
          </TrippyDetailSection>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h2>Places and map</h2><span>Selected trip only</span></div>
        <div className={styles.placesGrid}><TrippyPlacePicker /><TrippyMapPanel /></div>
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
            <TrippyButton icon={Sparkles}>Create recap</TrippyButton>
          </div>
        </div>
        <TrippyMedia view={mediaView} />
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h2>System states</h2><span>Loading, empty, error, unavailable, restricted</span></div>
        <TrippySystemStates />
      </section>
    </TrippyShell>
  );
}
