"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { PublicFooter, PublicHeader } from "../public/public-chrome";
import { cx, LinkButton } from "../kit";
import styles from "./auth-landing.module.css";
import globeEurope from "../../public/trippy/globe-europe.png";

// One real Friday. Gap heights on the rail are driven by `minutes`, so the
// page's vertical rhythm is the trip's actual timing.
type RailEntry =
  | { kind: "stop"; time: string; title: string; meta: string }
  | { kind: "gap"; minutes: number; label: string; note: string; tight?: boolean };

const RAIL: RailEntry[] = [
  { kind: "stop", time: "07:20", title: "Charles de Gaulle, Terminal 2E", meta: "Be there by 07:20 \u00b7 bag drop closes 08:05" },
  { kind: "gap", minutes: 115, label: "1h 55m", note: "Breakfast, once you are through security." },
  { kind: "stop", time: "09:15", title: "Paris to Barcelona", meta: "AF1348 \u00b7 CDG to BCN \u00b7 ref 4KJ2P1" },
  { kind: "gap", minutes: 160, label: "2h 40m", note: "Landed, too early to check in. The bags stay with you." },
  { kind: "stop", time: "13:35", title: "Check in at Nobu Barcelona", meta: "Passeig de Joan de Borb\u00f3 \u00b7 8 min from Barceloneta" },
  { kind: "gap", minutes: 55, label: "55m", note: "Tight. The tour meets on the other side of the city.", tight: true },
  { kind: "stop", time: "15:10", title: "Gothic Quarter walking tour", meta: "Pla\u00e7a Nova \u00b7 ticket saved to the item" },
];

/**
 * The marketing page, and only that.
 *
 * The sign-in and register forms used to sit at the bottom of this page, below
 * the hero and the demo timeline, which put a screenful of pitch between a
 * returning visitor and the form they came for. They are their own pages now;
 * this one's job is to argue for the product and point at /register.
 */
export function AuthLanding() {
  return (
    <main className={styles.landing}>
      <div className={styles.shell}>
        <PublicHeader trailing={<Link href="/login">Log in</Link>} />

        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <h1 className={styles.headline}>Everything you booked, and the time in between.</h1>
            <p className={styles.lead}>
              Trippy lays your flights, stays, transfers and tickets on one timeline, then shows you
              the gaps you would otherwise discover at the gate.
            </p>
            <LinkButton href="/register" icon={ArrowRight}>Get started</LinkButton>
          </div>

          <div className={styles.visual}>
            <Image
              alt="Western Europe seen from orbit, with the route from Paris to Barcelona marked."
              className={styles.image}
              placeholder="blur"
              priority
              sizes="(max-width: 860px) 100vw, 520px"
              src={globeEurope}
            />
            {/* Same viewBox and fit as the photo, so the route stays locked to the geography. */}
            <svg
              aria-hidden="true"
              className={styles.route}
              preserveAspectRatio="xMidYMid slice"
              viewBox="0 0 1568 980"
            >
              <path className={styles.arc} d="M 951 350 Q 968 500 830 645" />
              <circle className={styles.pin} cx="951" cy="350" r="9" />
              <circle className={styles.pin} cx="830" cy="645" r="9" />
            </svg>
          </div>
        </section>

        <section className={styles.day} aria-labelledby="landing-day-heading">
          <h2 className={styles.dayHeading} id="landing-day-heading">
            One Friday, Paris to Barcelona
          </h2>
          <p className={styles.dayNote}>
            Spacing below is to scale. A longer gap takes up more of the page, because it takes up more
            of your day.
          </p>

          <ol className={styles.rail}>
            {RAIL.map((entry, index) =>
              entry.kind === "stop" ? (
                <li className={styles.stop} key={entry.time} style={{ "--i": index } as React.CSSProperties}>
                  <span className={styles.dot} aria-hidden="true" />
                  <time className={styles.time}>{entry.time}</time>
                  <div className={styles.detail}>
                    <strong>{entry.title}</strong>
                    <span>{entry.meta}</span>
                  </div>
                </li>
              ) : (
                <li
                  className={cx(styles.gap, entry.tight && styles.tight)}
                  key={`${entry.label}-${index}`}
                  style={{ "--minutes": entry.minutes, "--i": index } as React.CSSProperties}
                >
                  <span className={styles.rule} aria-hidden="true" />
                  <span className={styles.duration}>{entry.label}</span>
                  <span className={styles.gapNote}>
                    {entry.tight ? <b>Tight. </b> : null}
                    {entry.tight ? entry.note.replace("Tight. ", "") : entry.note}
                  </span>
                </li>
              ),
            )}
          </ol>
        </section>

      </div>

      {/* The legal pages have to be reachable without an account, and this is
          the only page someone signed out ever sees. */}
      <PublicFooter />
    </main>
  );
}
