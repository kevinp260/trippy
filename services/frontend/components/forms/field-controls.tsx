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
  useLocale,
} from "react-aria-components";
import { parseDate, parseDateTime } from "@internationalized/date";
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
  return (
    <AriaDatePicker
      className="tripline-aria-picker"
      granularity="day"
      id={id}
      isDisabled={disabled}
      name={name}
      value={value ? parseDate(value) : null}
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
 * Reads a `datetime-local`-shaped string, but does not use a native input.
 *
 * `<input type="datetime-local">` takes its field order from the operating
 * system, ignoring the `I18nProvider` the rest of the app is wrapped in, so it
 * rendered MM/dd/yyyy beside a `DateInput` showing dd/MM/yyyy on the same page,
 * with the browser's own popup instead of ours. Built on the same picker as
 * `DateInput`, it inherits the app locale and calendar.
 *
 * The value contract is unchanged — `"YYYY-MM-DDTHH:mm"` in and out — so
 * `formatDateTimeInput` and `parseDateTimeInput` still apply.
 */
export function DateTimeInput({
  value,
  onChange,
  disabled,
  name,
  id,
}: DatePickerProps) {
  // `parseDateTime` throws on anything malformed, and a half-typed value is a
  // normal state for a controlled field, so an unparseable string reads as
  // empty rather than breaking the render.
  const parsed = useMemo(() => {
    if (!value) {
      return null;
    }
    try {
      return parseDateTime(value);
    } catch {
      return null;
    }
  }, [value]);

  return (
    <AriaDatePicker
      className="tripline-aria-picker"
      granularity="minute"
      hideTimeZone
      id={id}
      isDisabled={disabled}
      name={name}
      shouldForceLeadingZeros
      value={parsed}
      onChange={(nextValue) => {
        if (!nextValue) {
          onChange("");
          return;
        }
        // A minute-granularity value still stringifies with seconds, which the
        // formatters do not expect; keep it to "YYYY-MM-DDTHH:mm".
        onChange(nextValue.toString().slice(0, 16));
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
      setIsOpen(true);
    }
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
          onClick={() => setIsOpen((current) => !current)}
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
        <div className="select-dropdown" id={listboxId} role="listbox">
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
