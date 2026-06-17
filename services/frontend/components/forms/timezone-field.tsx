"use client";

import { Search, X } from "lucide-react";
import type { MouseEvent as ReactMouseEvent } from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import {
  formatTimezoneLabel,
  getCurrentTimezone,
  getSupportedTimezones,
} from "../../lib/timezones";
import { Field } from "./field-controls";

export function TimezoneField({
  value,
  onChange,
  helpText,
  placeholder = "Select timezone",
}: {
  value: string;
  onChange: (value: string) => void;
  helpText?: string;
  placeholder?: string;
}) {
  const listboxId = useId();
  const searchInputId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const currentTimezone = useMemo(() => getCurrentTimezone(), []);
  const timezones = useMemo(
    () =>
      getSupportedTimezones().map((timezone) => ({
        id: timezone,
        label: formatTimezoneLabel(timezone),
      })),
    [],
  );
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selectedTimezone = useMemo(
    () => timezones.find((timezone) => timezone.id === value) ?? null,
    [timezones, value],
  );
  const selectedLabel = selectedTimezone?.label ?? value;

  const filteredTimezones = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) {
      return timezones;
    }

    return timezones.filter(
      (timezone) =>
        timezone.id.toLowerCase().includes(normalizedQuery) ||
        timezone.label.toLowerCase().includes(normalizedQuery),
    );
  }, [query, timezones]);

  const currentTimezoneLabel = currentTimezone
    ? formatTimezoneLabel(currentTimezone)
    : null;

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    searchInputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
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

  function openDropdown() {
    setIsOpen(true);
  }

  function selectTimezone(nextValue: string) {
    onChange(nextValue);
    setQuery("");
    setIsOpen(false);
  }

  function clearTimezone(event: ReactMouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    onChange("");
    setQuery("");
    setIsOpen(false);
  }

  return (
    <Field
      helpText={
        helpText
          ? `${helpText}${currentTimezoneLabel ? ` Current: ${currentTimezoneLabel}.` : ""}`
          : currentTimezoneLabel
            ? `Current: ${currentTimezoneLabel}.`
            : undefined
      }
      label="Timezone"
    >
      <div className="timezone-field-shell" ref={containerRef}>
        <div
          className="field-control timezone-trigger-shell"
          data-open={isOpen}
          onClick={openDropdown}
        >
          <button
            aria-controls={listboxId}
            aria-expanded={isOpen}
            aria-haspopup="listbox"
            className="timezone-trigger"
            type="button"
          >
            <span
              className={
                selectedLabel ? "timezone-trigger-value" : "timezone-trigger-value timezone-trigger-placeholder"
              }
            >
              {selectedLabel || placeholder}
            </span>
          </button>
          {value ? (
            <button
              aria-label="Clear timezone"
              className="timezone-clear-button"
              type="button"
              onClick={clearTimezone}
            >
              <X size={14} strokeWidth={2.2} />
            </button>
          ) : null}
        </div>

        {isOpen ? (
          <div className="timezone-dropdown" role="dialog" aria-label="Timezone options">
            <div className="timezone-dropdown-search">
              <div className="field-control has-icon timezone-dropdown-search-shell">
                <input
                  aria-label="Search timezones"
                  className="field-input timezone-dropdown-search-input"
                  id={searchInputId}
                  placeholder="Search timezones"
                  ref={searchInputRef}
                  spellCheck={false}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <span className="field-control-icon">
                  <Search size={18} strokeWidth={1.75} />
                </span>
              </div>
            </div>
            <div className="timezone-options" id={listboxId} role="listbox">
              {filteredTimezones.length ? (
                filteredTimezones.map((timezone) => (
                  <button
                    aria-selected={timezone.id === value}
                    className="timezone-option"
                    data-selected={timezone.id === value}
                    key={timezone.id}
                    role="option"
                    type="button"
                    onClick={() => selectTimezone(timezone.id)}
                  >
                    {timezone.label}
                  </button>
                ))
              ) : (
                <p className="timezone-empty">No matching timezones.</p>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </Field>
  );
}
