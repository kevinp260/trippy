"use client";

import { CloudOff, Globe2, ImageIcon, Plus, RotateCw, Route, Search, Settings, ShieldCheck, Upload } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { DISPLAY_LOCALE } from "../../lib/formatters";
import { getFromDevice, resetFromDevice, subscribeFromDevice } from "../../lib/offline";
import type { LegalDocumentState } from "../../types";
import { openSheet } from "../../lib/sheet-url";
import { Avatar, Button, cx, Notice } from "../kit";
import { AddSheet } from "../trippy/add-sheet";
import { useUploadQueue } from "../upload/upload-queue-provider";
import { useAuth } from "./auth-provider";
import { backTarget, BackContext } from "./page-chrome";
import { SheetParams } from "./sheet-params";
import styles from "./shell.module.css";

function Mark({ size = 36 }: { size?: number }) {
  return <Image alt="" className={styles.mark} height={size} src="/pwa/trippy-mark-light.svg" width={size} />;
}

/** Which tab owns the current path. */
function isActive(label: string, href: string, pathname: string) {
  if (label === "Trips") return pathname === href || (pathname.startsWith(`${href}/`) && !pathname.endsWith("/memories"));
  if (label === "Memories") return pathname.endsWith("/memories");
  if (label === "Account") return pathname.startsWith("/profile");
  return pathname === href;
}

/**
 * The one navigation: a bar along the bottom of a phone, a rail down the side
 * of anything wider. Four places, and adding something in the middle of them,
 * where the thumb is.
 */
function Tabs({ currentTripId, name }: { currentTripId?: string; name: string }) {
  const pathname = usePathname();
  const place = ({ label, icon: Icon, href }: { label: string; icon: typeof Route; href: string }) => (
    <Link aria-current={isActive(label, href, pathname) ? "page" : undefined} data-wide={label === "Kit" || undefined} href={href} key={label}>
      <Icon aria-hidden="true" size={23} />
      {label}
    </Link>
  );
  return (
    <nav aria-label="Trippy" className={styles.tabs}>
      <Link aria-label="Trippy, home" className={styles.home} href="/today"><Mark size={40} /></Link>
      {place({ label: "Now", icon: Route, href: "/today" })}
      {place({ label: "Trips", icon: Globe2, href: "/trips" })}
      <button aria-label="Add" className={styles.add} onClick={() => openSheet({ open: "add" })} title="Add" type="button"><Plus aria-hidden="true" size={27} /></button>
      {place({ label: "Memories", icon: ImageIcon, href: currentTripId ? `/trips/${currentTripId}/memories` : "/memories" })}
      {place({ label: "Find", icon: Search, href: "/find" })}
      {process.env.NODE_ENV === "development" ? place({ label: "Kit", icon: Settings, href: "/design-system" }) : null}
      <Link aria-current={isActive("Account", "/profile", pathname) ? "page" : undefined} aria-label={name ? `Account: ${name}` : "Account"} className={styles.account} href="/profile">
        <Avatar name={name || " "} size="small" />
      </Link>
    </nav>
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
  const pathname = usePathname();
  // Memories shows them itself, by name.
  if (activeCount === 0 || pathname.endsWith("/memories")) return null;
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
  // The same page with another sheet open is not a journey.
  if (url.pathname === window.location.pathname) return;

  window.dispatchEvent(new Event("trippy:navigation-start"));
}

export function Shell({
  children, currentTrip, navTripId, busy = false, bleed = false,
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
  /** The page draws to the edges itself: a trip's band, the globe. */
  bleed?: boolean;
}) {
  const pathname = usePathname();
  const { user, ready } = useAuth();
  const routePending = useRoutePending(pathname);
  // Before the session check settles there is no name to show, so the account
  // tab stays nameless rather than painting a stand-in that then changes.
  const name = user?.first_name || user?.username || "";
  const back = backTarget(pathname, currentTrip);
  const tripId = currentTrip?.id ?? navTripId;

  return (
    <BackContext.Provider value={back}>
      <div className={styles.shell} onClickCapture={handleRouteIntent}>
        {/* Three sources, one line: a click heading elsewhere, the session
            check on a cold load, and the page's own fetch. */}
        {routePending || !ready || busy ? (
          <div aria-live="polite" className={styles.progress} role="status"><span aria-hidden="true" /><span className={styles.srOnly}>Loading</span></div>
        ) : null}

        <Tabs currentTripId={tripId} name={name} />

        <main className={cx(styles.content, bleed && styles.bleed)}>
          {/* First, because whatever follows is only as current as it says. */}
          <div className={styles.notices}>
            <OfflineNotice />
            <UploadActivity />
            {/* Not while something blocking is outstanding: that screen settles
                every document at once, so this would ask twice. */}
            <LegalNotice documents={user?.legal?.blocking ? [] : (user?.legal?.outstanding ?? []).filter((doc) => !doc.blocking)} />
          </div>
          {children}
        </main>

        <SheetParams>
          {(params) => (params.get("open") === "add" ? (
            <AddSheet after={params.get("after")} before={params.get("before")} date={params.get("date")} kind={params.get("kind")} tripId={tripId} />
          ) : null)}
        </SheetParams>
      </div>
    </BackContext.Provider>
  );
}
