"use client";

import { PageHeading } from "../layout/page-heading";
import { Shell } from "../layout/shell";
import { SkeletonBand, SkeletonChips, SkeletonList, SkeletonMosaic } from "../kit";
import memoryStyles from "./memories.module.css";
import styles from "./plan-screens.module.css";

/*
 * What a page looks like before its data is in: the same parts in the same
 * places, so nothing jumps when they fill. Shown from the tap on, by
 * `loading.tsx` while the page itself is on its way, then by the page.
 */

export function TripWaiting() {
  return (
    <>
      <SkeletonBand />
      <div className={styles.plan}><SkeletonList /></div>
    </>
  );
}

export function TripLoading() {
  return <Shell bleed busy><TripWaiting /></Shell>;
}

export function MemoriesWaiting() {
  return <div className={memoryStyles.page}><SkeletonChips /><SkeletonMosaic className={memoryStyles.edge} /></div>;
}

export function MemoriesLoading() {
  return (
    <Shell busy>
      <PageHeading title="Memories" />
      <MemoriesWaiting />
    </Shell>
  );
}
