import type { TimelineItemType } from "../types";

/**
 * Reads one typed or pasted line as a plan: "Dinner at Biarritz Sunday 21:00".
 *
 * Plain rules, in the browser. Nothing is sent anywhere and nothing is saved
 * from here: whoever typed it sees what was understood and confirms it. A rule
 * that is not sure takes nothing, because a wrong date is worse than none.
 */
export type ReadPlan = {
  type: TimelineItemType;
  title: string;
  /** `YYYY-MM-DD`. Null when the text names no day and there is none to assume. */
  date: string | null;
  /** `HH:mm`, as it is where the plan happens. */
  time: string | null;
  endDate: string | null;
  endTime: string | null;
  from: string;
  to: string;
  where: string;
  reference: string;
  provider: string;
  cost: string;
  currency: string;
  notes: string;
  /** The hours of a stay were not in the text, so the usual ones stand in. */
  usualHours: boolean;
};

export type ReadPlanContext = {
  /** Today where the trip is, `YYYY-MM-DD`. */
  today: string;
  start?: string | null;
  end?: string | null;
  /** The day Add was opened on, else the day to assume. */
  day?: string | null;
};

const KINDS: Array<[TimelineItemType, RegExp]> = [
  ["hotel", /\b(hotel|hostal|hostel|airbnb|apartment|motel|guest ?house|b&b|check(?:ing)?[ -]?in|stay(?:ing)?)\b/i],
  ["flight", /\b(flights?|fly(?:ing)?|plane)\b/i],
  ["train", /\b(train|rail|eurostar)\b/i],
  ["bus", /\b(bus|coach)\b/i],
  ["transport", /\b(taxi|cab|uber|bolt|transfer|ride|drive|ferry|metro|shuttle|rental car|car hire)\b/i],
  ["restaurant", /\b(dinner|lunch|breakfast|brunch|tapas|table|restaurant|drinks|coffee|supper)\b/i],
  ["event", /\b(concert|show|match|game|theatre|theater|opera|festival|tickets?|cinema)\b/i],
  ["reminder", /\b(remind(?: me)?(?: to)?|remember to|don'?t forget(?: to)?)\b/i],
  ["activity", /\b(museum|tour|visit|hike|walk|beach|gallery|class|park|spa|market)\b/i],
];

/** Words that say what it is and are not part of a place's name. */
const RIDE_WORDS = /\b(flights?|fly(?:ing)?|plane|train|rail|bus|coach|taxi|cab|uber|bolt|transfer|ride|drive|ferry|metro|shuttle|rental car|car hire)\b/gi;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WEEKDAY = "(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)";
const CURRENCY_SIGNS: Record<string, string> = { "€": "EUR", "$": "USD", "£": "GBP", "¥": "JPY", euro: "EUR", euros: "EUR", lek: "ALL" };

/** Past this a line is a pasted message: its words are notes, not a name. */
const LONG = 110;

const pad = (value: number) => String(value).padStart(2, "0");
const dayKey = (year: number, month: number, day: number) => {
  const date = new Date(Date.UTC(year, month, day));
  return date.getUTCMonth() === month ? date.toISOString().slice(0, 10) : null;
};
const moveDay = (key: string, days: number) => new Date(Date.parse(`${key}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const clock = (hour: number, minute: number) => (hour < 24 && minute < 60 ? `${pad(hour)}:${pad(minute)}` : null);

export function readPlan(text: string, { today, start, end, day }: ReadPlanContext): ReadPlan | null {
  const source = text.replace(/\s+/g, " ").trim();
  if (source.length < 3) return null;

  let rest = ` ${source} `;
  /** Runs a rule, and takes what it used out of the text when it was sure. */
  const take = (rule: RegExp, use: (match: RegExpExecArray) => boolean | void) => {
    const match = rule.exec(rest);
    if (!match || use(match) === false) return false;
    rest = `${rest.slice(0, match.index)} ${rest.slice(match.index + match[0].length)}`;
    return true;
  };

  // The word that comes first says it: "Uber from Hostal Plaza Mayor" is a ride.
  const kinds = KINDS
    .map(([kind, rule]) => ({ kind, at: rule.exec(source)?.index ?? -1 }))
    .filter(({ at }) => at >= 0)
    .sort((one, two) => one.at - two.at);
  const type = kinds.find(({ kind }) => kind === "reminder")?.kind ?? kinds[0]?.kind
    // A flight number, or two airport codes, is a flight whatever else it says.
    ?? (/\b[A-Z][A-Z0-9] ?\d{2,4}\b/.test(source) && /\b[A-Z]{3} ?[-–→>] ?[A-Z]{3}\b/.test(source) ? "flight" : "activity");
  const travels = type === "flight" || type === "train" || type === "bus" || type === "transport";

  let reference = "";
  let provider = "";
  let cost = "";
  let currency = "";
  let date: string | null = null;
  let endDate: string | null = null;
  let time: string | null = null;
  let endTime: string | null = null;

  /* The year is seldom written: the one that lands in the trip, else ahead. */
  const inYear = (month: number, dayOfMonth: number, year?: string) => {
    if (year) return dayKey(Number(year.length === 2 ? `20${year}` : year), month, dayOfMonth);
    const from = start ?? moveDay(today, -31);
    const first = Number(from.slice(0, 4));
    const guess = dayKey(first, month, dayOfMonth);
    return guess && guess < from && !(end && start && guess >= moveDay(start, -7)) ? dayKey(first + 1, month, dayOfMonth) : guess;
  };
  const monthOf = (word: string) => MONTHS.indexOf(word.slice(0, 3).toLowerCase());

  // Money first: "12.50 EUR" would otherwise read as a time.
  take(/([€$£¥]) ?(\d+(?:[.,]\d{1,2})?)(?!\d)/, (match) => { currency = CURRENCY_SIGNS[match[1]]; cost = match[2].replace(",", "."); });
  if (!cost) {
    take(/\b(\d+(?:[.,]\d{1,2})?) ?(€|£|euros?\b|lek\b|EUR\b|USD\b|GBP\b|CHF\b|ALL\b|JPY\b|SEK\b|NOK\b|DKK\b|PLN\b)/, (match) => {
      currency = CURRENCY_SIGNS[match[2].toLowerCase()] ?? match[2];
      cost = match[1].replace(",", ".");
    });
  }

  take(/\b(?:booking|reservation|confirmation|reference|record locator|pnr|ref|code)(?: ?(?:number|code|reference|no\.?))?(?: is)?[ :#.]+((?=[A-Z0-9-]*[A-Z0-9])[A-Z0-9][A-Z0-9.-]{3,17})\b/i, (match) => {
    if (!/\d/.test(match[1]) && match[1] !== match[1].toUpperCase()) return false;
    reference = match[1];
    return true;
  });
  if (type === "flight" || type === "train" || type === "bus") {
    take(/\b([A-Z][A-Z0-9]|[A-Z0-9][A-Z]) ?(\d{2,4})\b(?![:.]\d)/, (match) => { provider = `${match[1]}${match[2]}`; });
  }
  if (!reference) take(/\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9][A-Z0-9-]{4,11}\b/, (match) => { reference = match[0]; });

  // Days: a stretch, then one written out, then one counted from today.
  take(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? ?(?:-|–|to|until) ?(\\d{1,2})(?:st|nd|rd|th)? ${MONTH}\\b(?: (\\d{4}))?`, "i"), (match) => {
    date = inYear(monthOf(match[3]), Number(match[1]), match[4]);
    endDate = inYear(monthOf(match[3]), Number(match[2]), match[4]);
    return Boolean(date && endDate);
  });
  const oneDay = (use: (key: string) => void) => (
    take(/\b(20\d{2})-(\d{2})-(\d{2})\b/, (match) => { const key = dayKey(Number(match[1]), Number(match[2]) - 1, Number(match[3])); if (!key) return false; use(key); return true; })
    || take(new RegExp(`(?:\\b${WEEKDAY},? )?\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MONTH}\\b(?:,? (\\d{4}))?`, "i"), (match) => { const key = inYear(monthOf(match[3]), Number(match[2]), match[4]); if (!key) return false; use(key); return true; })
    || take(new RegExp(`(?:\\b${WEEKDAY},? )?\\b${MONTH} (\\d{1,2})(?:st|nd|rd|th)?\\b(?![:.]\\d)(?:,? (\\d{4}))?`, "i"), (match) => { const key = inYear(monthOf(match[2]), Number(match[3]), match[4]); if (!key) return false; use(key); return true; })
    || take(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})\b|\b(\d{1,2})\/(\d{1,2})\b/, (match) => {
      const [first, second] = [Number(match[1] ?? match[4]), Number(match[2] ?? match[5])];
      // Day first, as it is written nearly everywhere, unless it cannot be.
      const key = second > 12 ? inYear(first - 1, second, match[3]) : inYear(second - 1, first, match[3]);
      if (!key || first > 31) return false;
      use(key);
      return true;
    })
  );
  if (!date) oneDay((key) => { date = key; });
  if (date && !endDate) oneDay((key) => { if (key >= (date as string)) endDate = key; });
  if (!date) take(/\b(today|tonight|tomorrow)\b/i, (match) => { date = moveDay(today, match[1].toLowerCase() === "tomorrow" ? 1 : 0); });
  if (!date) {
    take(new RegExp(`\\b(?:on |this |next )?${WEEKDAY}\\b`, "i"), (match) => {
      const from = start && start > today ? start : today;
      const ahead = (WEEKDAYS.indexOf(match[1].slice(0, 3).toLowerCase()) - new Date(`${from}T00:00:00Z`).getUTCDay() + 7) % 7;
      date = moveDay(from, ahead);
    });
  }
  take(/\b(\d{1,2}) nights?\b/i, (match) => {
    if (type !== "hotel") return false;
    const from: string | null = date ?? day ?? null;
    if (from) endDate = moveDay(from, Number(match[1]));
    return true;
  });

  // Hours: a stretch, then up to two single ones.
  const readTimes: string[] = [];
  const later = (hour: number, half?: string) => (half ? (hour % 12) + (/p/i.test(half) ? 12 : 0) : hour);
  for (let round = 0; round < 2; round += 1) {
    take(/\b(\d{1,2})[:.h](\d{2})\b ?([ap]\.?m\b\.?)?/i, (match) => {
      const value = clock(later(Number(match[1]), match[3]), Number(match[2]));
      if (!value) return false;
      readTimes.push(value);
      return true;
    }) || take(/\b(\d{1,2}) ?([ap]\.?m)\b\.?/i, (match) => {
      const value = clock(later(Number(match[1]), match[2]), 0);
      if (!value) return false;
      readTimes.push(value);
      return true;
    }) || take(/\b(\d{1,2})h\b/i, (match) => { const value = clock(Number(match[1]), 0); if (!value) return false; readTimes.push(value); return true; });
  }
  if (!readTimes.length) {
    take(/\bat (\d{1,2})\b(?! [a-z]+ (?:st|street|road|avenue)\b)/i, (match) => {
      const hour = Number(match[1]);
      const evening = (/\b(dinner|drinks|concert|supper|tonight)\b/i.test(source) && hour >= 5 && hour < 12) || (/\blunch\b/i.test(source) && hour < 5);
      const value = clock(evening ? hour + 12 : hour, 0);
      if (!value) return false;
      readTimes.push(value);
      return true;
    });
  }
  [time = null, endTime = null] = readTimes as [string | null, string | null];

  // What is left is what it is and where.
  const long = rest.trim().length > LONG;
  const tidy = (value: string) => value
    .replace(/\(\s*\)/g, " ").replace(/\s+/g, " ")
    .replace(/^(?:[\s,;:.–-]|\b(?:on|at|from|to|the day|by|with|and)\b(?=[\s,]|$))+/i, "")
    .replace(/(?:[\s,;:.–-]|\b(?:on|at|from|to|by|with|and|until|for)\b)+$/i, "")
    .trim();
  const upper = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

  let from = "";
  let to = "";
  let where = "";
  if (travels && !long) {
    const route = rest.replace(RIDE_WORDS, " ").replace(/\s+/g, " ");
    const pair = /\b([A-Z]{3}) ?[-–→>] ?([A-Z]{3})\b/.exec(route) ?? /^(.*?)(?:\s+to\s+|\s*[→>]\s*|\s+[-–]\s+)(.+)$/i.exec(route);
    if (pair) [from, to] = [upper(tidy(pair[1])), upper(tidy(pair[2].replace(/^the /i, "")))];
    else to = /\bfrom\b/i.test(route) ? "" : upper(tidy(route));
    if (!pair && /\bfrom\b/i.test(route)) from = upper(tidy(route));
  } else if (!long && type !== "reminder") {
    const place = type === "hotel"
      ? rest.replace(/\b(?:check(?:ing)?[ -]?in|check(?:ing)?[ -]?out|stay(?:ing)?|airbnb)\b/gi, " ")
      : /\b(?:at|in)\s+(?!the end\b)(.+)$/i.exec(rest)?.[1] ?? "";
    where = upper(tidy(place));
  }

  const label = KINDS.find(([kind]) => kind === type)?.[1].exec(source)?.[0] ?? "";
  const named = upper(tidy(type === "reminder" ? rest.replace(/\b(?:remind(?: me)?(?: to)?|remember to|don'?t forget(?: to)?)\b/i, " ") : rest));
  const usualHours = type === "hotel" && !time && Boolean(date ?? day);
  if (usualHours) [time, endTime] = ["15:00", endDate ? "11:00" : null];
  if (type === "hotel" && endDate && !endTime) endTime = "11:00";

  return {
    type,
    title: long ? upper(label || "Plan") : type === "hotel" ? where || "Stay" : named || upper(label || "Plan"),
    date: date ?? day ?? null,
    time,
    endDate: endDate && endDate !== date ? endDate : null,
    endTime,
    from,
    to,
    where,
    reference,
    provider,
    cost,
    currency,
    notes: long ? text.trim() : "",
    usualHours,
  };
}
