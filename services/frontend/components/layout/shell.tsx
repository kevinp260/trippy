"use client";

import { ArrowLeft, Clock3, CloudOff, Globe2, ImageIcon, Luggage, RotateCw, Search, Settings, ShieldCheck, Upload } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { DISPLAY_LOCALE } from "../../lib/formatters";
import { getFromDevice, resetFromDevice, subscribeFromDevice } from "../../lib/offline";
import type { LegalDocumentState } from "../../types";
import { Avatar, Button, cx, IconButton, Menu, Notice } from "../kit";
import { BookingSearch } from "../trippy/search";
import { useUploadQueue } from "../upload/upload-queue-provider";
import { useAuth } from "./auth-provider";
import type { PageAction, PageChromePayload } from "./page-chrome";
import { backTarget, NO_CHROME, PageChromeContext } from "./page-chrome";
import styles from "./shell.module.css";

/** Kept in step with `.bar`'s height in shell.module.css. */
const BAR_HEIGHT = 60;

function Mark({ size = 36 }: { size?: number }) {
  return <Image alt="" className={styles.mark} height={size} src="/pwa/trippy-mark-light.svg" width={size} />;
}

/** Which tab owns the current path. */
function isActive(label: string, href: string, pathname: string) {
  if (label === "Globe") return pathname === "/globe" || pathname === "/dashboard";
  if (label === "Trips") return pathname === href || (pathname.startsWith(`${href}/`) && !pathname.endsWith("/memories"));
  if (label === "Memories") return pathname.endsWith("/memories");
  if (label === "Account") return pathname.startsWith("/profile");
  return pathname === href;
}

/**
 * The one navigation: a bar along the bottom of a phone, a rail down the side
 * of anything wider. The same five places in the same order on every screen.
 */
function Tabs({ currentTripId, name }: { currentTripId?: string; name: string }) {
  const pathname = usePathname();
  const items = [
    { label: "Globe", icon: Globe2, href: "/globe" },
    { label: "Trips", icon: Luggage, href: "/trips" },
    { label: "Today", icon: Clock3, href: "/today" },
    { label: "Memories", icon: ImageIcon, href: currentTripId ? `/trips/${currentTripId}/memories` : "/memories" },
    ...(process.env.NODE_ENV === "development" ? [{ label: "Kit", icon: Settings, href: "/design-system" }] : []),
  ];
  return (
    <nav aria-label="Trippy" className={styles.tabs}>
      <Link aria-label="Trippy, home" className={styles.home} href="/globe"><Mark size={44} /></Link>
      {items.map(({ label, icon: Icon, href }) => (
        <Link aria-current={isActive(label, href, pathname) ? "page" : undefined} data-wide={label === "Kit" || undefined} href={href} key={label}>
          <Icon aria-hidden="true" size={23} />
          {label}
        </Link>
      ))}
      <Link aria-current={isActive("Account", "/profile", pathname) ? "page" : undefined} aria-label={name ? `Account: ${name}` : "Account"} className={styles.account} href="/profile">
        <Avatar name={name || " "} size="small" />
        Account
      </Link>
    </nav>
  );
}

/** The page's actions in a phone's bar: two in sight, the rest behind the dots. */
function BarActions({ actions }: { actions: PageAction[] }) {
  if (!actions.length) return null;
  const shown = [...actions].filter((action) => action.weight).slice(0, 2);
  const rest = actions.filter((action) => !shown.includes(action));
  return (
    <>
      {shown.map(({ id, label, icon: Icon, href, onClick, disabled, weight }) => (href ? (
        <Link aria-label={label} className={cx(styles.barAction, weight === "primary" && styles.barPrimary)} href={href} key={id} title={label}>
          <Icon aria-hidden="true" size={21} />
        </Link>
      ) : (
        <button aria-label={label} className={cx(styles.barAction, weight === "primary" && styles.barPrimary)} disabled={disabled} key={id} onClick={onClick} title={label} type="button">
          <Icon aria-hidden="true" size={21} />
        </button>
      )))}
      <Menu actions={rest} tone="ghost" />
    </>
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
    <Notice
      action={(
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
          variant="quiet"
        >
          Got it
        </Button>
      )}
      icon={ShieldCheck}
    >
      The <Link href={first.path}>{first.label}</Link> was updated. Nothing about your account has
      changed, and there is nothing you need to do.
    </Notice>
  );
}

const syncedFormatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function useOnline() {
  return useSyncExternalStore(
    (listener) => {
      window.addEventListener("online", listener);
      window.addEventListener("offline", listener);
      return () => {
        window.removeEventListener("online", listener);
        window.removeEventListener("offline", listener);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

/**
 * The page is showing the copy kept on this device, not the server's answer
 * (docs/decisions/0024-offline-current-and-next-trip.md). Says when that copy
 * was saved, so a changed gate or a moved booking is not taken as current.
 * Once the connection is back it offers a refresh instead; it never refreshes
 * on its own, which would throw away whatever the reader was looking at.
 */
function OfflineNotice() {
  const syncedAt = useSyncExternalStore(subscribeFromDevice, getFromDevice, () => null);
  const online = useOnline();
  const pathname = usePathname();

  // Each page reports its own answers; the last page's do not carry over.
  useEffect(() => {
    resetFromDevice();
  }, [pathname]);

  if (!syncedAt) return null;
  const saved = syncedFormatter.format(new Date(syncedAt));

  return (
    <Notice
      action={online ? <Button compact onClick={() => window.location.reload()} variant="quiet"><RotateCw aria-hidden="true" size={17} />Refresh</Button> : null}
      icon={CloudOff}
      role="status"
    >
      {online
        ? <><strong>Back online.</strong> This page is the copy saved on this device on {saved}.</>
        : <><strong>Offline.</strong> Showing the copy saved on this device on {saved}. Changes need a connection.</>}
    </Notice>
  );
}

/** A count of uploads still running, wherever you have wandered off to. */
function UploadActivity() {
  const { activeCount } = useUploadQueue();
  if (activeCount === 0) return null;
  return (
    <Notice icon={Upload} role="status">
      {activeCount === 1 ? "Uploading 1 memory." : `Uploading ${activeCount} memories.`} They will appear on the trip&apos;s memories page.
    </Notice>
  );
}

/** The thin line along the top edge: something is on its way. */
function useRoutePending(pathname: string) {
  const [routePending, setRoutePending] = useState(false);
  const routePendingTimer = useRef<number | null>(null);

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

  return routePending;
}

/** Starts the line on a click that is about to leave this page. */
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

export function Shell({
  children, currentTrip, navTripId, busy = false, fullBleed = false,
}: {
  children: ReactNode;
  currentTrip?: { id: string; title: string } | null;
  /**
   * The page is fetching its own data. Shows the same line along the top as a
   * route change rather than replacing the content with a panel, so the
   * heading stays put and nothing jumps when the data lands.
   */
  busy?: boolean;
  /**
   * Points Memories at a trip on pages that know one without showing it, so it
   * opens directly instead of going through /memories to find the same trip.
   */
  navTripId?: string;
  /** The page draws to the edges itself: the globe. */
  fullBleed?: boolean;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [chrome, setChrome] = useState<PageChromePayload>(NO_CHROME);
  const [titleTaken, setTitleTaken] = useState(false);
  const contentRef = useRef<HTMLElement | null>(null);
  const pathname = usePathname();
  const { user, ready } = useAuth();
  const routePending = useRoutePending(pathname);
  // Before the session check settles there is no name to show, so the account
  // tab stays nameless rather than painting a stand-in that then changes.
  const name = user?.first_name || user?.username || "";
  const back = backTarget(pathname, currentTrip);
  const publish = useCallback((payload: PageChromePayload) => setChrome(payload), []);

  // On a phone the page's title moves into the bar once it has scrolled away.
  useEffect(() => {
    setTitleTaken(false);
    if (!window.matchMedia("(max-width: 640px)").matches) return undefined;
    const heading = contentRef.current?.querySelector<HTMLElement>("[data-page-heading]");
    if (!heading) return undefined;
    // The bar is sticky, so the title is gone once it has passed behind it.
    const measure = () => setTitleTaken(heading.getBoundingClientRect().bottom <= BAR_HEIGHT);
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [pathname, chrome.title]);

  const pageChrome = useMemo(() => ({ publish, back }), [publish, back]);

  return (
    <PageChromeContext.Provider value={pageChrome}>
      <div className={cx(styles.shell, fullBleed && styles.fullBleed)} onClickCapture={handleRouteIntent}>
        {/* Three sources, one line: a click heading elsewhere, the session
            check on a cold load, and the page's own fetch. */}
        {routePending || !ready || busy ? (
          <div aria-live="polite" className={styles.progress} role="status"><span aria-hidden="true" /><span className={styles.srOnly}>Loading</span></div>
        ) : null}

        <Tabs currentTripId={currentTrip?.id ?? navTripId} name={name} />

        <div className={styles.workspace}>
          <div className={styles.bar}>
            {back ? (
              <Link aria-label={`Back to ${back.label}`} className={styles.barAction} href={back.href}><ArrowLeft aria-hidden="true" size={22} /></Link>
            ) : <span className={styles.barMark}><Mark size={34} /></span>}
            <span className={styles.barTitle}>
              {titleTaken && chrome.title ? (
                <><strong>{chrome.title}</strong>{chrome.subtitle ? <small>{chrome.subtitle}</small> : null}</>
              ) : back ? <small>{back.label}</small> : <b>Trippy</b>}
            </span>
            <IconButton icon={Search} label="Search bookings" onClick={() => setSearchOpen(true)} tone="ghost" />
            <BarActions actions={chrome.actions} />
          </div>

          {searchOpen ? <BookingSearch onClose={() => setSearchOpen(false)} variant="sheet" /> : null}

          <header className={styles.top}><BookingSearch /></header>

          <main className={styles.content} ref={contentRef}>
            {/* First, because whatever follows is only as current as it says. */}
            <OfflineNotice />
            <UploadActivity />
            {/* Not while something blocking is outstanding: that screen settles
                every document at once, so this would ask twice. */}
            <LegalNotice documents={user?.legal?.blocking ? [] : (user?.legal?.outstanding ?? []).filter((doc) => !doc.blocking)} />
            {children}
          </main>
        </div>
      </div>
    </PageChromeContext.Provider>
  );
}
