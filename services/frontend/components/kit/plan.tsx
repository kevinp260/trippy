"use client";

import type { LucideIcon } from "lucide-react";
import { Moon, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";

import { cx } from "./cx";
import styles from "./plan.module.css";

/**
 * A plain tap opens here; a new tab or a copied link still gets the address.
 * Works without a connection, which following the link would not.
 */
function openHere(onOpen?: () => void) {
  if (!onOpen) return undefined;
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onOpen();
  };
}

/** Where a moment sits relative to now. One row in a plan is `now` or `next`. */
export type TimeState = "past" | "now" | "next" | "later";

/**
 * The pass: the one thing that is next, torn off the plan like a ticket. The
 * time is the largest thing on the screen, and what you need for it (the
 * reference, the ticket, the way there) sits under the tear.
 */
export function Pass({ label, when, time, title, place, onOpen, children }: {
  /** Read out as the name of the card: "Next up: Lunch at Casa Lucio". */
  label: string;
  when: ReactNode;
  time: string | null;
  title: string;
  place?: ReactNode;
  /** The top of the card opens the thing itself. */
  onOpen?: () => void;
  children?: ReactNode;
}) {
  return (
    <article aria-label={label} className={styles.pass}>
      <p className={styles.when}><span aria-hidden="true" className={styles.dot} />{when}</p>
      <div className={styles.big}>
        {time ? <strong>{time}</strong> : null}
        <div>
          <h2>{onOpen ? <button onClick={onOpen} type="button">{title}</button> : title}</h2>
          {place ? <p>{place}</p> : null}
        </div>
      </div>
      {children ? <div className={styles.tear}>{children}</div> : null}
    </article>
  );
}

/** A day of the plan: its name, what is on it, and its rows. */
export function PlanDay({ title, note, action, children, id }: {
  title: ReactNode;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section className={styles.day} id={id}>
      <header>
        <div><h3>{title}</h3>{note ? <span>{note}</span> : null}</div>
        {action}
      </header>
      {children}
    </section>
  );
}

/** The rows of a day, joined by the route line. */
export function PlanList({ children, apart = false }: {
  children: ReactNode;
  /** Rows that are not one after the other, so nothing joins them. */
  apart?: boolean;
}) {
  return <ol className={cx(styles.list, apart && styles.apart)}>{children}</ol>;
}

/**
 * One moment: its time, what kind of thing it is, its name and a line about
 * it. The whole row opens it; one quick button at most sits at the end.
 */
export function PlanRow({ time, timeNote, tile, title, meta, href, onOpen, state = "later", trailing, children }: {
  time: ReactNode;
  /** What the time means when it is not simply the start: "Be there". */
  timeNote?: ReactNode;
  tile: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  href: string;
  /** Opens it over the plan instead of following the link. */
  onOpen?: () => void;
  state?: TimeState;
  trailing?: ReactNode;
  /** Under the row's own text: a hint or a badge that asks for something. */
  children?: ReactNode;
}) {
  return (
    <li className={cx(styles.row, styles[state])}>
      <time>{time}{timeNote ? <small>{timeNote}</small> : null}</time>
      {tile}
      <div className={styles.what}>
        <Link className={styles.open} href={href} onClick={openHere(onOpen)}>
          <b>{title}</b>
          {meta ? <span>{meta}</span> : null}
        </Link>
        {children ? <div className={styles.extra}>{children}</div> : null}
      </div>
      {state === "now" || state === "next" ? (
        <em className={styles.srOnly}>{state === "now" ? "Now" : "Next"}</em>
      ) : null}
      {trailing ? <div className={styles.trailing}>{trailing}</div> : null}
    </li>
  );
}

export type GapKind = "free" | "tight" | "overnight" | "overlap";

/**
 * The space between two rows. Free time is a dashed stretch of the line and a
 * few quiet words. Only a tight or overlapping one is coloured, because only
 * those need something done.
 */
export function PlanGap({ kind, children, action }: {
  kind: GapKind;
  children: ReactNode;
  action?: ReactNode;
}) {
  const urgent = kind === "tight" || kind === "overlap";
  return (
    <li className={cx(styles.gap, urgent && styles.gapUrgent)}>
      {urgent ? <TriangleAlert aria-hidden="true" size={16} /> : kind === "overnight" ? <Moon aria-hidden="true" size={15} /> : null}
      <span>{children}</span>
      {action}
    </li>
  );
}

/** The present moment, on the line. */
export function PlanNow({ label }: { label: string }) {
  return (
    <li className={styles.nowRow}>
      <time>{label}</time>
      <span aria-hidden="true" className={styles.nowDot} />
      <b>Now</b>
    </li>
  );
}

/** Where you sleep, at the end of a day. */
export function PlanNight({ children, href, onOpen }: { children: ReactNode; href?: string; onOpen?: () => void }) {
  const content = <><Moon aria-hidden="true" size={18} />{children}</>;
  return href ? <Link className={styles.night} href={href} onClick={openHere(onOpen)}>{content}</Link> : <p className={styles.night}>{content}</p>;
}

/** An empty stretch that can be filled: the dashed outline means "add here". */
export function PlanAdd({ icon: Icon, href, onOpen, children }: { icon: LucideIcon; href: string; onOpen?: () => void; children: ReactNode }) {
  return <Link className={styles.add} href={href} onClick={openHere(onOpen)}><Icon aria-hidden="true" size={18} />{children}</Link>;
}

type StripDay = { key: string; weekday: string; day: number; today?: boolean; label: string; city?: string | null };

/** Days in a row that share a city, in order. */
function byCity(days: StripDay[]) {
  const groups: Array<{ city: string | null; days: StripDay[] }> = [];
  for (const day of days) {
    const last = groups[groups.length - 1];
    if (last && last.city === (day.city ?? null)) last.days.push(day);
    else groups.push({ city: day.city ?? null, days: [day] });
  }
  return groups;
}

/**
 * The days of a trip in a row. The chosen one is filled and kept in view, today
 * has the dot. A trip through more than one city says which over its days.
 */
export function DayStrip({ days, value, onChange }: {
  days: StripDay[];
  value: string;
  onChange: (key: string) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = strip.current;
    const chosen = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    // By hand, because scrollIntoView would move the page as well.
    if (row && chosen) row.scrollLeft = chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;
  }, [value]);
  const groups = byCity(days);
  const cities = new Set(groups.map((group) => group.city).filter(Boolean)).size > 1;
  return (
    <div aria-label="Days" className={styles.strip} ref={strip} role="group">
      {groups.map((group) => (
        <div className={styles.city} key={group.days[0].key} style={{ flexGrow: group.days.length }}>
          {cities ? <span><i>{group.city}</i></span> : null}
          <div>
            {group.days.map((day) => (
              <button
                aria-label={day.city && cities ? `${day.label}, ${day.city}` : day.label}
                aria-pressed={day.key === value}
                data-today={day.today || undefined}
                key={day.key}
                onClick={() => onChange(day.key)}
                type="button"
              >
                <small>{day.weekday}</small>
                <b>{day.day}</b>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** From here to there, with both times large. One end alone reads the same. */
export function Legs({ from, to, note }: {
  from: { label: string; time: string; detail?: ReactNode };
  to?: { label: string; time: string; detail?: ReactNode };
  note?: ReactNode;
}) {
  return (
    <div className={cx(styles.legs, !to && styles.legsOne)}>
      <div><small>{from.label}</small><b>{from.time}</b>{from.detail ? <span>{from.detail}</span> : null}</div>
      {to ? <i>{note ? <span>{note}</span> : null}</i> : null}
      {to ? <div><small>{to.label}</small><b>{to.time}</b>{to.detail ? <span>{to.detail}</span> : null}</div> : null}
    </div>
  );
}
