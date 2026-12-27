"use client";

import { Maximize2, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

import { closeSheet, openSheet } from "../../lib/sheet-url";
import { cx, IconButton } from "../kit";
import { SheetParams } from "../layout/sheet-params";
import styles from "./trips.module.css";

/** What the page's title and the line under it need above the globe. */
const HEADROOM = 88;

/**
 * The globe behind the head of the list. There it is a picture under cloud that
 * scrolls away with the page; a tap opens it over the whole screen, where it can
 * be turned and pinched. `/trips?open=globe`, so back closes it.
 */
export function TripsGlobe(props: {
  globe: (where: { still: boolean; headroom: number }) => ReactNode;
  /** The trip whose place was tapped. */
  picked: ReactNode;
}) {
  return <SheetParams>{(params) => <World {...props} open={params.get("open") === "globe"} />}</SheetParams>;
}

function World({ globe, picked, open }: { globe: (where: { still: boolean; headroom: number }) => ReactNode; picked: ReactNode; open: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // One element in both places, because moving the globe to another would start
  // it again. In the page the dialog is just a box; `showModal` lifts it over
  // everything, keeps the focus in and makes the page behind it still.
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.close();
    if (open) {
      element.showModal();
      // Not on the map, which would take the arrow keys and ring the whole screen.
      element.querySelector<HTMLElement>("[data-close] button")?.focus();
    } else element.setAttribute("open", "");
  }, [open]);

  useEffect(() => {
    if (wasOpen.current && !open) opener.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);

  return (
    <dialog
      aria-label="Your trips on the globe"
      className={cx(styles.globe, open && styles.open)}
      onCancel={(event) => { event.preventDefault(); closeSheet(); }}
      ref={dialog}
      role={open ? undefined : "group"}
    >
      {globe({ still: !open, headroom: open ? 0 : HEADROOM })}
      {open ? (
        <>
          <div className={styles.close} data-close><IconButton icon={X} label="Close the globe" onClick={closeSheet} /></div>
          <div aria-live="polite" className={styles.picked}>{picked ?? <p>Tap a place to see its trip</p>}</div>
        </>
      ) : (
        <>
          <span aria-hidden="true" className={styles.haze} />
          <span aria-hidden="true" className={styles.far} />
          <span aria-hidden="true" className={styles.bank} />
          <button aria-label="Open the globe" className={styles.opener} onClick={() => openSheet({ open: "globe" })} ref={opener} type="button">
            <span><Maximize2 aria-hidden="true" size={19} /></span>
          </button>
        </>
      )}
    </dialog>
  );
}
