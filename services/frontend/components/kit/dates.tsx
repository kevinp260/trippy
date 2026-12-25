"use client";

import { CalendarDate, parseDate, parseDateTime, Time } from "@internationalized/date";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  Button as AriaButton,
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  CalendarStateContext,
  DateInput as AriaDateInput,
  DatePicker as AriaDatePicker,
  DateSegment,
  Dialog,
  Group as AriaGroup,
  Popover,
  TimeField as AriaTimeField,
  useLocale,
} from "react-aria-components";

import { cx } from "./cx";
import { useFieldLabel } from "./fields";
import styles from "./fields.module.css";

type DatePickerProps = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  name?: string;
  id?: string;
};

/** How far the year list reaches: enough to file an old trip, or plan ahead. */
const YEARS_BACK = 50;
const YEARS_AHEAD = 10;

/**
 * The calendar's month and year, as two lists instead of a label.
 *
 * The header used to be a static heading between two arrows, so reaching a date
 * a few years out meant clicking "next" once per month.
 *
 * Native selects rather than `SelectInput`: they are never clipped by the
 * popover they sit in, and on a phone they open the platform's own wheel.
 */
function CalendarJump() {
  const state = useContext(CalendarStateContext);
  const { locale } = useLocale();
  const focused = state?.focusedDate ?? null;
  const timeZone = state?.timeZone ?? "UTC";

  const monthFormatter = useMemo(
    () => new Intl.DateTimeFormat(locale, { month: "long", timeZone }),
    [locale, timeZone],
  );

  const months = useMemo(() => {
    if (!focused) return [];
    const count = focused.calendar.getMonthsInYear(focused);
    return Array.from({ length: count }, (_, index) => {
      const month = index + 1;
      return { month, label: monthFormatter.format(focused.set({ month }).toDate(timeZone)) };
    });
  }, [focused, monthFormatter, timeZone]);

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    const first = current - YEARS_BACK;
    const last = current + YEARS_AHEAD;
    const span = Array.from({ length: last - first + 1 }, (_, index) => first + index);
    // A value outside the range would otherwise silently show as blank.
    if (focused && !span.includes(focused.year)) {
      span.push(focused.year);
      span.sort((a, b) => a - b);
    }
    return span;
  }, [focused]);

  if (!state || !focused) {
    return null;
  }

  return (
    <div className={styles.jump}>
      <select
        aria-label="Month"
        value={focused.month}
        onChange={(event) => state.setFocusedDate(focused.set({ month: Number(event.target.value) }))}
      >
        {months.map((entry) => (
          <option key={entry.month} value={entry.month}>
            {entry.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Year"
        value={focused.year}
        onChange={(event) => state.setFocusedDate(focused.set({ year: Number(event.target.value) }))}
      >
        {years.map((year) => (
          <option key={year} value={year}>
            {year}
          </option>
        ))}
      </select>
    </div>
  );
}

function CalendarPopover() {
  return (
    <Popover className={styles.popover} offset={6} placement="bottom start">
      <Dialog aria-label="Choose a date" className={styles.calendarDialog}>
        <Calendar className={styles.calendar}>
          <header className={styles.calendarHead}>
            <AriaButton className={styles.dateButton} slot="previous"><ChevronLeft aria-hidden="true" size={22} /></AriaButton>
            <CalendarJump />
            <AriaButton className={styles.dateButton} slot="next"><ChevronRight aria-hidden="true" size={22} /></AriaButton>
          </header>
          <CalendarGrid>
            <CalendarGridHeader>
              {(day) => <CalendarHeaderCell className={styles.weekday}>{day}</CalendarHeaderCell>}
            </CalendarGridHeader>
            <CalendarGridBody>
              {(date) => <CalendarCell className={styles.cell} date={date} />}
            </CalendarGridBody>
          </CalendarGrid>
        </Calendar>
      </Dialog>
    </Popover>
  );
}

/** The day, typed part by part or picked from the calendar beside it. */
function DateGroup() {
  return (
    <>
      <AriaGroup className={cx(styles.control, styles.dateGroup)}>
        <AriaDateInput className={styles.dateParts}>
          {(segment) => <DateSegment className={styles.segment} segment={segment} />}
        </AriaDateInput>
        <AriaButton className={styles.dateButton}><CalendarDays aria-hidden="true" size={20} /></AriaButton>
      </AriaGroup>
      <CalendarPopover />
    </>
  );
}

export function DateInput({
  value,
  onChange,
  disabled,
  name,
  id,
  near,
}: DatePickerProps & {
  /** A day the calendar opens around while this one is empty. */
  near?: string;
}) {
  const labelId = useFieldLabel();
  // Guarded the same way as `DateTimeInput` below: `parseDate` throws on
  // anything malformed, and this is a controlled field, so one bad value from a
  // caller took the whole render down rather than showing an empty picker.
  const parsed = useMemo(() => {
    if (!value) {
      return null;
    }
    try {
      return parseDate(value);
    } catch {
      return null;
    }
  }, [value]);

  return (
    <AriaDatePicker
      aria-labelledby={labelId}
      className={styles.date}
      granularity="day"
      id={id}
      isDisabled={disabled}
      name={name}
      placeholderValue={safeParseDate(near) ?? undefined}
      value={parsed}
      onChange={(nextValue) => onChange(nextValue?.toString() ?? "")}
    >
      <DateGroup />
    </AriaDatePicker>
  );
}

/**
 * A date and a time, as two parts of one field.
 *
 * The value contract is `"YYYY-MM-DDTHH:mm"` in and out, so
 * `formatDateTimeInput` and `parseDateTimeInput` still apply. Built on
 * react-aria rather than `<input type="datetime-local">`, which takes its field
 * order from the operating system and ignored the app's locale.
 *
 * Two parts so the date can be known before the time is: `defaultDate`
 * (`YYYY-MM-DD`) fills the date when the field is empty, and only the time is
 * left to type. A date without a time is not a value: the field reports `""`
 * until both are there, so a pre-filled date never saves as a made-up time.
 */
function safeParseDate(value: string | null | undefined) {
  if (!value) return null;
  try {
    return parseDate(value.slice(0, 10));
  } catch {
    return null;
  }
}

function splitDateTime(value: string) {
  if (!value) return null;
  try {
    const parsed = parseDateTime(value);
    return {
      date: new CalendarDate(parsed.year, parsed.month, parsed.day),
      time: new Time(parsed.hour, parsed.minute),
    };
  } catch {
    return null;
  }
}

function joinDateTime(date: CalendarDate | null, time: Time | null) {
  if (!date || !time) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.toString()}T${pad(time.hour)}:${pad(time.minute)}`;
}

export function DateTimeInput({
  value,
  onChange,
  disabled,
  name,
  id,
  defaultDate,
}: DatePickerProps & {
  /** The day to start on when there is no value yet, as `YYYY-MM-DD`. */
  defaultDate?: string | null;
}) {
  const split = useMemo(() => splitDateTime(value), [value]);
  const [date, setDate] = useState<CalendarDate | null>(() => split?.date ?? safeParseDate(defaultDate));
  const [time, setTime] = useState<Time | null>(() => split?.time ?? null);
  // What this field last reported, so a value coming back from the parent is
  // told apart from one the parent set (a preset, a reset, a shifted time).
  const lastEmitted = useRef(value);
  // Once someone picks a date it is theirs; a changing default no longer moves it.
  const dateTouched = useRef(false);

  useEffect(() => {
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    if (split) {
      setDate(split.date);
      setTime(split.time);
    } else {
      dateTouched.current = false;
      setDate(safeParseDate(defaultDate));
      setTime(null);
    }
  }, [defaultDate, split, value]);

  useEffect(() => {
    if (value || dateTouched.current) return;
    setDate(safeParseDate(defaultDate));
  }, [defaultDate, value]);

  function report(nextDate: CalendarDate | null, nextTime: Time | null) {
    const next = joinDateTime(nextDate, nextTime);
    if (next === lastEmitted.current) return;
    lastEmitted.current = next;
    onChange(next);
  }

  return (
    <div className={styles.dateTime}>
      <AriaDatePicker
        aria-label="Date"
        className={styles.date}
        granularity="day"
        id={id}
        isDisabled={disabled}
        name={name}
        value={date}
        onChange={(nextValue) => {
          dateTouched.current = true;
          const nextDate = nextValue ? new CalendarDate(nextValue.year, nextValue.month, nextValue.day) : null;
          setDate(nextDate);
          report(nextDate, time);
        }}
      >
        <DateGroup />
      </AriaDatePicker>
      <AriaTimeField
        aria-label="Time"
        className={styles.date}
        hourCycle={24}
        isDisabled={disabled}
        shouldForceLeadingZeros
        value={time}
        onChange={(nextValue) => {
          const nextTime = nextValue ? new Time(nextValue.hour, nextValue.minute) : null;
          setTime(nextTime);
          report(date, nextTime);
        }}
      >
        <AriaDateInput className={cx(styles.control, styles.dateParts, styles.time)}>
          {(segment) => <DateSegment className={styles.segment} segment={segment} />}
        </AriaDateInput>
      </AriaTimeField>
    </div>
  );
}
