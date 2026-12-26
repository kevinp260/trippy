/**
 * The locale every date and time on screen is written in: the browser's.
 *
 * Formatters used to say "en", which Intl reads as American English, so a
 * traveller in Madrid saw "09:10 PM" and "Nov 3". Leaving the locale to the
 * browser gives the clock and date order its owner is used to. Helpers that
 * parse Intl's output (`zonedInputToUtc`, `utcToZonedInput`) or need a fixed
 * shape (`YYYY-MM-DD` keys) keep their explicit locale on purpose.
 */
export const DISPLAY_LOCALE: string | undefined = undefined;

/** "Spain" for "ES", in the reader's own language; the code when it is not one. */
export function countryName(code: string | null | undefined) {
  if (!code) return null;
  try {
    return new Intl.DisplayNames(DISPLAY_LOCALE ?? [], { type: "region" }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

const dateTimeFormatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const dateFormatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function padDateTimePart(value: number) {
  return String(value).padStart(2, "0");
}

export function formatDate(value: string | null | undefined) {
  if (!value) {
    return "Not set";
  }
  return dateFormatter.format(new Date(value));
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) {
    return "No time set";
  }
  return dateTimeFormatter.format(new Date(value));
}

export function formatDateInput(value: string | null | undefined) {
  return value ? value.slice(0, 10) : "";
}

export function formatDateTimeInput(value: string | null | undefined) {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return [
    date.getFullYear(),
    padDateTimePart(date.getMonth() + 1),
    padDateTimePart(date.getDate()),
  ].join("-") + `T${padDateTimePart(date.getHours())}:${padDateTimePart(date.getMinutes())}`;
}

/**
 * The local calendar date of a stored datetime, for a date-only picker.
 *
 * Not `formatDateInput`, which slices the raw ISO string and so answers in UTC:
 * a memory captured at 23:30 on the 2nd in Tirane is stored as 21:30Z and would
 * come back as the 2nd there but the 2nd everywhere west of it too. This goes
 * through the same local conversion the datetime picker uses.
 */
export function formatLocalDateInput(value: string | null | undefined) {
  return formatDateTimeInput(value).slice(0, 10);
}

/**
 * A date the reader picked, carrying forward the time already on the record.
 *
 * `captured_at` is a datetime and this form only edits the date, so the time
 * has to come from somewhere. Taking it from the existing value keeps whatever
 * the camera recorded rather than flattening every edited memory to midnight;
 * a memory that never had one starts at local midnight.
 */
export function parseDateInputPreservingTime(
  value: string | null | undefined,
  previous: string | null | undefined,
) {
  if (!value) {
    return null;
  }

  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) {
    return null;
  }

  const carried = previous ? new Date(previous) : null;
  const hasTime = carried !== null && !Number.isNaN(carried.getTime());
  const date = new Date(
    year,
    month - 1,
    day,
    hasTime ? carried.getHours() : 0,
    hasTime ? carried.getMinutes() : 0,
    hasTime ? carried.getSeconds() : 0,
  );

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
}

export function parseDateTimeInput(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const [datePart, timePart] = value.split("T");
  if (!datePart || !timePart) {
    return null;
  }

  const [year, month, day] = datePart.split("-").map(Number);
  const [hours, minutes] = timePart.split(":").map(Number);
  const date = new Date(year, month - 1, day, hours, minutes);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
}

export function formatMoney(amount: string | null, currency: string | null) {
  if (!amount) {
    return null;
  }
  return `${amount} ${currency ?? ""}`.trim();
}

/**
 * Reads a naive "YYYY-MM-DDTHH:mm" as a wall clock in a named zone.
 *
 * The form's inputs have no zone: typing 13:40 for an Istanbul arrival used to
 * be read as 13:40 wherever the browser happened to be, so the instant stored
 * was wrong by the difference between the two zones. A Tirana to Istanbul hop
 * came out hours longer than it is, and the return came out negative, because
 * the duration is the difference between two instants that were never measured
 * from the same place.
 *
 * Works by asking what wall clock the guessed instant shows in the target zone
 * and correcting by the difference. That resolves daylight saving for the date
 * in question rather than assuming today's offset. The one case it cannot
 * decide is the repeated hour when clocks go back, where a wall clock genuinely
 * names two instants; it takes the first.
 */
export function zonedInputToUtc(value: string, timeZone: string | null | undefined) {
  if (!value) {
    return null;
  }
  if (!timeZone) {
    return parseDateTimeInput(value);
  }

  const guess = new Date(`${value}:00Z`);
  if (Number.isNaN(guess.getTime())) {
    return null;
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(guess);

  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  // Intl reports hour 24 for midnight in some locales; normalise it.
  const hour = get("hour") % 24;
  const shown = Date.UTC(get("year"), get("month") - 1, get("day"), hour, get("minute"), get("second"));

  return new Date(guess.getTime() - (shown - guess.getTime())).toISOString();
}

/** The short zone name for a moment, e.g. "GMT+2", for labelling two ends of a trip. */
export function zoneAbbreviation(value: string, timeZone: string | null | undefined) {
  if (!timeZone) {
    return null;
  }
  const parts = new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "short" })
    .formatToParts(new Date(value));
  return parts.find((part) => part.type === "timeZoneName")?.value ?? null;
}

/**
 * The inverse of `zonedInputToUtc`: a stored instant as a wall clock in a zone.
 *
 * Needed so the form shows a leg the way it was entered. Without it, loading a
 * flight would render its times in the browser's zone and saving would read
 * them back against the place's, moving every time on an edit that changed
 * nothing.
 */
export function utcToZonedInput(value: string | null | undefined, timeZone: string | null | undefined) {
  if (!value) {
    return "";
  }
  if (!timeZone) {
    return formatDateTimeInput(value);
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);

  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  const hour = String(Number(get("hour")) % 24).padStart(2, "0");
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}
