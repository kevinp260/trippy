"use client";

import { Check, ChevronDown, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Button as AriaButton,
  Dialog,
  DialogTrigger,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
} from "react-aria-components";

import { cx } from "./cx";
import { SearchInput, useFieldLabel } from "./fields";
import styles from "./fields.module.css";

export type SelectOption = { value: string; label: string; icon?: ReactNode };

// An empty value is a real choice here ("No city"), but not a usable list key.
const toKey = (value: string) => `v:${value}`;
const fromKey = (key: React.Key) => String(key).slice(2);

/** One choice from a short list. */
export function SelectInput({
  className, value, onValueChange, options, placeholder = "Choose one", ariaLabel, disabled = false, name,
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
  const labelId = useFieldLabel();
  const selected = options.find((option) => option.value === value) ?? null;
  return (
    <AriaSelect
      aria-label={ariaLabel}
      aria-labelledby={ariaLabel ? undefined : labelId}
      className={className}
      isDisabled={disabled}
      onSelectionChange={(key) => { if (key !== null) onValueChange(fromKey(key)); }}
      selectedKey={selected ? toKey(selected.value) : null}
    >
      {name ? <input name={name} type="hidden" value={value} /> : null}
      <AriaButton className={cx(styles.control, styles.trigger)}>
        <SelectValue className={styles.triggerValue}>
          {selected ? <>{selected.icon}{selected.label}</> : <span className={styles.placeholder}>{placeholder}</span>}
        </SelectValue>
        <ChevronDown aria-hidden="true" size={20} />
      </AriaButton>
      <Popover className={styles.popover} offset={6}>
        <ListBox className={styles.list}>
          {options.map((option) => (
            <ListBoxItem className={styles.option} id={toKey(option.value)} key={option.value} textValue={option.label}>
              {option.icon}
              <span>{option.label}</span>
              {option.value === value ? <Check aria-hidden="true" size={18} strokeWidth={2.4} /> : null}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}

/** One choice from a list too long to read, found by typing. */
export function SearchSelect({
  value, valueLabel, onValueChange, search, placeholder = "Choose one", searchLabel, clearLabel, emptyText = "Nothing matches.",
}: {
  value: string;
  valueLabel?: string | null;
  onValueChange: (value: string) => void;
  /** The options for what has been typed so far. */
  search: (query: string) => Array<{ value: string; label: string }>;
  placeholder?: string;
  searchLabel: string;
  clearLabel?: string;
  emptyText?: string;
}) {
  const labelId = useFieldLabel();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const results = useMemo(() => (open ? search(query) : []), [open, query, search]);

  function choose(next: string) {
    onValueChange(next);
    setQuery("");
    setOpen(false);
  }

  return (
    <div className={styles.withClear}>
      <DialogTrigger isOpen={open} onOpenChange={setOpen}>
        <AriaButton aria-labelledby={labelId} className={cx(styles.control, styles.trigger)}>
          <span className={cx(styles.triggerValue, !value && styles.placeholder)}>{valueLabel || value || placeholder}</span>
          <ChevronDown aria-hidden="true" size={20} />
        </AriaButton>
        <Popover className={styles.popover} offset={6} placement="bottom start">
          <Dialog aria-label={searchLabel} className={styles.calendarDialog}>
            <div className={styles.popoverSearch}>
              <SearchInput
                aria-label={searchLabel}
                autoFocus
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchLabel}
                spellCheck={false}
                value={query}
              />
            </div>
            <div className={styles.list} role="listbox">
              {results.length ? results.map((option) => (
                <button
                  aria-selected={option.value === value}
                  className={styles.option}
                  key={option.value}
                  onClick={() => choose(option.value)}
                  role="option"
                  type="button"
                >
                  <span>{option.label}</span>
                  {option.value === value ? <Check aria-hidden="true" size={18} strokeWidth={2.4} /> : null}
                </button>
              )) : <p className={styles.none}>{emptyText}</p>}
            </div>
          </Dialog>
        </Popover>
      </DialogTrigger>
      {value && clearLabel ? (
        <button aria-label={clearLabel} className={styles.clear} onClick={() => choose("")} type="button">
          <X aria-hidden="true" size={18} />
        </button>
      ) : null}
    </div>
  );
}
