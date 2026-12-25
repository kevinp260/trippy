/** Said when something was added to a trip, so the page showing it can catch up. */
export type PlanChange = { tripId: string; /** The day it is on. */ day: string | null };

const NAME = "trippy:plan-changed";

export function announcePlanChange(change: PlanChange) {
  window.dispatchEvent(new CustomEvent<PlanChange>(NAME, { detail: change }));
}

export function onPlanChange(listener: (change: PlanChange) => void) {
  const handle = (event: Event) => listener((event as CustomEvent<PlanChange>).detail);
  window.addEventListener(NAME, handle);
  return () => window.removeEventListener(NAME, handle);
}
