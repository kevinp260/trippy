/**
 * What is open over a page lives in the address: `/today?item=<id>`.
 *
 * So the phone's back button closes a sheet, a reload keeps it, and a link can
 * open one. The address changes through the browser's own history, which Next
 * follows without asking the server, so a sheet also opens without a connection.
 */
export type SheetParams = {
  /** A plan item, by id. */
  item?: string;
  /** Anything else a page or the shell knows by name: `map`, `sort`. */
  open?: string;
  /** For a sheet that starts somewhere: a kind, a day, a gap. */
  kind?: string;
  date?: string;
  after?: string;
  before?: string;
  notice?: string;
};

const KEYS: Array<keyof SheetParams> = ["item", "open", "kind", "date", "after", "before", "notice"];

type SheetState = { trippySheets?: number } | null;

/** How many sheets deep this page has gone since it was opened. */
function depth() {
  return (window.history.state as SheetState)?.trippySheets ?? 0;
}

function withParams(params: SheetParams) {
  const url = new URL(window.location.href);
  KEYS.forEach((key) => url.searchParams.delete(key));
  KEYS.forEach((key) => { if (params[key]) url.searchParams.set(key, params[key] as string); });
  return `${url.pathname}${url.search}`;
}

/** The address of this page with a sheet open, for a link that can be copied. */
export function sheetHref(path: string, params: SheetParams) {
  const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])));
  return `${path}?${query.toString()}`;
}

/** Opens a sheet here. From inside another one, back returns to that. */
export function openSheet(params: SheetParams) {
  window.history.pushState({ trippySheets: depth() + 1 }, "", withParams(params));
}

/** Shows something else in the sheet that is open, without a step to go back to. */
export function replaceSheet(params: SheetParams) {
  window.history.replaceState({ trippySheets: depth() }, "", withParams(params));
}

/** Closes whatever is open and leaves the page as it was. */
export function closeSheet() {
  const steps = depth();
  if (steps) window.history.go(-steps);
  // Opened by a link: there is no page underneath to go back to.
  else window.history.replaceState(null, "", withParams({}));
}

/** One step back: to the sheet this one was opened from, or out of it. */
export function backFromSheet() {
  if (depth()) window.history.back();
  else closeSheet();
}
