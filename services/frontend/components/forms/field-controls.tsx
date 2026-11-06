"use client";

import { Check, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import {
  Button as AriaButton,
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  DateInput as AriaDateInput,
  DatePicker as AriaDatePicker,
  DateSegment,
  Dialog,
  Group as AriaGroup,
  CalendarStateContext,
  Popover,
  TimeField as AriaTimeField,
  useLocale,
} from "react-aria-components";
import { CalendarDate, parseDate, parseDateTime, Time } from "@internationalized/date";
import type {
  InputHTMLAttributes,
  KeyboardEvent,
  ReactNode,
  TextareaHTMLAttributes,
} from "react";
import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";

function joinClasses(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

function ControlShell({
  children,
  icon,
  multiline = false,
  className,
}: {
  children: ReactNode;
  icon?: ReactNode;
  multiline?: boolean;
  className?: string;
}) {
  return (
    <div
      className={joinClasses(
        "field-control",
        icon ? "has-icon" : undefined,
        multiline && "field-control-textarea",
        className,
      )}
    >
      {children}
      {icon ? <span className="field-control-icon">{icon}</span> : null}
    </div>
  );
}

export function Field({
  label,
  helpText,
  fullWidth = false,
  className,
  children,
}: {
  label: string;
  helpText?: string;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={joinClasses("field", fullWidth && "field-full", className)}>
      <span className="field-label">{label}</span>
      {children}
      {helpText ? <small className="field-help">{helpText}</small> : null}
    </label>
  );
}

export function TextInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <ControlShell>
      <input className={joinClasses("field-input", className)} {...props} />
    </ControlShell>
  );
}

export function SearchInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <ControlShell icon={<Search size={18} strokeWidth={1.75} />}>
      <input className={joinClasses("field-input", className)} {...props} />
    </ControlShell>
  );
}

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
 * These are native selects rather than the app's SelectInput because
 * `.tripline-aria-calendar-shell` sets `overflow: hidden`, which would clip a
 * dropdown rendered inside the popover. A native list is drawn by the browser
 * and cannot be clipped — and on a phone it opens the platform's own wheel,
 * which is the behaviour being asked for here.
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
    return <span className="tripline-aria-calendar-heading" />;
  }

  return (
    <div className="tripline-aria-calendar-jump">
      <select
        aria-label="Month"
        className="tripline-aria-jump-select"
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
        className="tripline-aria-jump-select"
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

function CalendarPopover({
  sideContent,
}: {
  sideContent?: ReactNode;
}) {
  return (
    <Popover className="tripline-aria-popover" offset={8} placement="bottom start">
      <Dialog className="tripline-aria-dialog">
        <div
          className={joinClasses(
            "tripline-aria-calendar-shell",
            Boolean(sideContent) && "tripline-aria-calendar-shell-wide",
          )}
        >
          <Calendar className="tripline-aria-calendar">
            <header className="tripline-aria-calendar-header">
              <AriaButton className="tripline-aria-nav-button" slot="previous">
                <ChevronLeft size={22} strokeWidth={2.4} />
              </AriaButton>
              <CalendarJump />
              <AriaButton className="tripline-aria-nav-button" slot="next">
                <ChevronRight size={22} strokeWidth={2.4} />
              </AriaButton>
            </header>
            <CalendarGrid className="tripline-aria-calendar-grid">
              <CalendarGridHeader className="tripline-aria-weekdays">
                {(day) => <CalendarHeaderCell className="tripline-aria-weekday">{day}</CalendarHeaderCell>}
              </CalendarGridHeader>
              <CalendarGridBody className="tripline-aria-calendar-body">
                {(date) => <CalendarCell className="tripline-aria-calendar-cell" date={date} />}
              </CalendarGridBody>
            </CalendarGrid>
          </Calendar>
          {sideContent ? <aside className="tripline-aria-side-panel">{sideContent}</aside> : null}
        </div>
      </Dialog>
    </Popover>
  );
}

export function DateInput({
  value,
  onChange,
  disabled,
  name,
  id,
}: DatePickerProps) {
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
      className="tripline-aria-picker"
      granularity="day"
      id={id}
      isDisabled={disabled}
      name={name}
      value={parsed}
      onChange={(nextValue) => onChange(nextValue?.toString() ?? "")}
    >
      <AriaGroup className="field-control has-icon tripline-aria-picker-group">
        <AriaDateInput className="tripline-aria-date-input">
          {(segment) => <DateSegment className="tripline-aria-date-segment" segment={segment} />}
        </AriaDateInput>
        <AriaButton className="tripline-aria-picker-button">
          <CalendarDays size={18} strokeWidth={1.75} />
        </AriaButton>
      </AriaGroup>
      <CalendarPopover />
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
    <div className="tripline-datetime">
      <AriaDatePicker
        aria-label="Date"
        className="tripline-aria-picker"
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
        <AriaGroup className="field-control has-icon tripline-aria-picker-group">
          <AriaDateInput className="tripline-aria-date-input">
            {(segment) => <DateSegment className="tripline-aria-date-segment" segment={segment} />}
          </AriaDateInput>
          <AriaButton className="tripline-aria-picker-button">
            <CalendarDays size={18} strokeWidth={1.75} />
          </AriaButton>
        </AriaGroup>
        <CalendarPopover />
      </AriaDatePicker>
      <AriaTimeField
        aria-label="Time"
        className="tripline-aria-picker"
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
        <AriaDateInput className="field-control tripline-aria-picker-group tripline-aria-date-input tripline-time-input">
          {(segment) => <DateSegment className="tripline-aria-date-segment" segment={segment} />}
        </AriaDateInput>
      </AriaTimeField>
    </div>
  );
}

/**
 * Offers values already entered elsewhere on the same form, as one-tap chips.
 *
 * Built for legs of one booking, where the carrier and reference usually repeat
 * — but a single booking can also be two tickets across four legs, and which
 * legs pair up is not something the form can know. So nothing is ever filled in
 * automatically: the values are offered, and the choice stays with the person
 * who has the tickets in front of them.
 *
 * Renders nothing once the field has a value, so it never competes with what is
 * already there.
 */
export function ValueSuggestions({
  value,
  suggestions,
  onSelect,
  label = "Use again",
}: {
  value: string;
  suggestions: string[];
  onSelect: (next: string) => void;
  label?: string;
}) {
  const options = useMemo(() => {
    const seen = new Set<string>();
    return suggestions
      .map((entry) => entry.trim())
      .filter((entry) => {
        if (!entry || seen.has(entry.toLowerCase())) {
          return false;
        }
        seen.add(entry.toLowerCase());
        return true;
      });
  }, [suggestions]);

  if (value.trim() || options.length === 0) {
    return null;
  }

  return (
    <div className="value-suggestions">
      <span className="value-suggestions-label">{label}</span>
      {options.map((option) => (
        <button
          key={option}
          className="value-suggestion"
          type="button"
          onClick={() => onSelect(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

/** Below this the list is too cramped to be worth keeping on that side. */
const MIN_DROPDOWN_HEIGHT = 180;

export type SelectOption = {
  value: string;
  label: string;
  icon?: ReactNode;
};

export function SelectInput({
  className,
  value,
  onValueChange,
  options,
  placeholder,
  ariaLabel,
  disabled = false,
  name,
}: {
  className?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  name?: string;
}) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [placement, setPlacement] = useState<"below" | "above">("below");
  const [availableHeight, setAvailableHeight] = useState<number | null>(null);
  const selectedOption = useMemo(
    () => options.find((option) => option.value === value) ?? null,
    [options, value],
  );

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
      event.preventDefault();
      openList();
    }
  }

  /**
   * Opens the list where there is actually room for it.
   *
   * A native select draws its popup at the OS level, so it never gets cut off.
   * This one is a positioned element, so inside a scrolling dialog it hung 263
   * of its 320 pixels below the panel and only the first option could be
   * reached. Measure the space the nearest clipping ancestor allows, drop the
   * list upward when there is more room there, and cap its height either way.
   */
  function openList() {
    const shell = containerRef.current;
    if (shell) {
      const trigger = shell.getBoundingClientRect();
      let limit = { top: 0, bottom: window.innerHeight };
      for (let node = shell.parentElement; node; node = node.parentElement) {
        const overflow = getComputedStyle(node).overflow;
        if (overflow !== "visible") {
          const clip = node.getBoundingClientRect();
          limit = { top: Math.max(limit.top, clip.top), bottom: Math.min(limit.bottom, clip.bottom) };
          break;
        }
      }

      const GAP = 8;
      const below = limit.bottom - trigger.bottom - GAP;
      const above = trigger.top - limit.top - GAP;
      // The threshold picks the side; the cap is whatever that side really has.
      // Rounding the cap up to the threshold instead would push the list back
      // out of the panel it was just moved to fit inside.
      const dropUp = below < MIN_DROPDOWN_HEIGHT && above > below;
      setPlacement(dropUp ? "above" : "below");
      setAvailableHeight(Math.max(0, Math.round(dropUp ? above : below)));
    }
    setIsOpen(true);
  }

  return (
    <div className="select-field-shell" ref={containerRef}>
      {name ? <input name={name} type="hidden" value={value} /> : null}
      <div
        className={joinClasses(
          "field-control has-icon select-trigger-shell",
          className,
        )}
        data-open={isOpen}
      >
        <button
          aria-controls={listboxId}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-label={ariaLabel}
          className="select-trigger"
          disabled={disabled}
          type="button"
          onClick={() => (isOpen ? setIsOpen(false) : openList())}
          onKeyDown={handleKeyDown}
        >
          <span className="select-trigger-content">
            {selectedOption?.icon ? <span className="select-option-icon">{selectedOption.icon}</span> : null}
            <span
              className={joinClasses(
                "select-trigger-label",
                !selectedOption && "select-trigger-placeholder",
              )}
            >
              {selectedOption?.label ?? placeholder ?? "Select an option"}
            </span>
          </span>
        </button>
        <span className="field-control-icon select-trigger-icon">
          <ChevronDown size={18} strokeWidth={1.75} />
        </span>
      </div>
      {isOpen ? (
        <div
          className="select-dropdown"
          data-placement={placement}
          id={listboxId}
          role="listbox"
          style={availableHeight ? { maxHeight: `${availableHeight}px` } : undefined}
        >
          {options.map((option) => (
            <button
              aria-selected={option.value === value}
              className="select-option"
              data-selected={option.value === value}
              key={option.value}
              role="option"
              type="button"
              onClick={() => {
                onValueChange(option.value);
                setIsOpen(false);
              }}
            >
              <span className="select-option-content">
                {option.icon ? <span className="select-option-icon">{option.icon}</span> : null}
                <span>{option.label}</span>
              </span>
              {option.value === value ? (
                <span className="select-option-check">
                  <Check size={16} strokeWidth={2.2} />
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function TextareaInput({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <ControlShell multiline>
      <textarea className={joinClasses("field-textarea", className)} {...props} />
    </ControlShell>
  );
}
