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
  Heading,
  Popover,
} from "react-aria-components";
import { parseDate, parseDateTime } from "@internationalized/date";
import type {
  InputHTMLAttributes,
  KeyboardEvent,
  ReactNode,
  TextareaHTMLAttributes,
} from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

function joinClasses(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, index) => index.toString().padStart(2, "0"));
const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, index) => index.toString().padStart(2, "0"));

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
              <Heading className="tripline-aria-calendar-heading" />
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

export function DateTimeInput({
  value,
  onChange,
  disabled,
  name,
  id,
}: DatePickerProps) {
  const timeValue = value?.slice(11, 16) ?? "";
  const selectedHour = timeValue ? timeValue.slice(0, 2) : "00";
  const selectedMinute = timeValue ? timeValue.slice(3, 5) : "00";

  function updateTimePart(nextHour: string, nextMinute: string) {
    if (!value) {
      return;
    }

    onChange(`${value.slice(0, 10)}T${nextHour}:${nextMinute}`);
  }

  return (
    <AriaDatePicker
      className="tripline-aria-picker"
      granularity="minute"
      hourCycle={24}
      id={id}
      isDisabled={disabled}
      name={name}
      value={value ? parseDateTime(value) : null}
      onChange={(nextValue) => onChange(nextValue ? nextValue.toString().slice(0, 16) : "")}
    >
      <AriaGroup className="field-control has-icon tripline-aria-picker-group">
        <AriaDateInput className="tripline-aria-date-input">
          {(segment) => <DateSegment className="tripline-aria-date-segment" segment={segment} />}
        </AriaDateInput>
        <AriaButton className="tripline-aria-picker-button">
          <CalendarDays size={18} strokeWidth={1.75} />
        </AriaButton>
      </AriaGroup>
      <CalendarPopover
        sideContent={
          <>
            <header className="tripline-aria-side-header">
              <h3 className="tripline-aria-side-heading">Time</h3>
            </header>
            <div className="tripline-aria-time-grid">
              <label className="tripline-aria-time-control">
                <span className="tripline-aria-time-label">Hour</span>
                <div className="tripline-aria-time-select-shell">
                  <select
                    className="tripline-aria-time-select"
                    disabled={disabled || !value}
                    value={selectedHour}
                    onChange={(event) => updateTimePart(event.target.value, selectedMinute)}
                  >
                    {HOUR_OPTIONS.map((hour) => (
                      <option key={hour} value={hour}>
                        {hour}
                      </option>
                    ))}
                  </select>
                  <span className="tripline-aria-time-select-icon">
                    <ChevronDown size={16} strokeWidth={1.9} />
                  </span>
                </div>
              </label>
              <label className="tripline-aria-time-control">
                <span className="tripline-aria-time-label">Minute</span>
                <div className="tripline-aria-time-select-shell">
                  <select
                    className="tripline-aria-time-select"
                    disabled={disabled || !value}
                    value={selectedMinute}
                    onChange={(event) => updateTimePart(selectedHour, event.target.value)}
                  >
                    {MINUTE_OPTIONS.map((minute) => (
                      <option key={minute} value={minute}>
                        {minute}
                      </option>
                    ))}
                  </select>
                  <span className="tripline-aria-time-select-icon">
                    <ChevronDown size={16} strokeWidth={1.9} />
                  </span>
                </div>
              </label>
            </div>
          </>
        }
      />
    </AriaDatePicker>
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
