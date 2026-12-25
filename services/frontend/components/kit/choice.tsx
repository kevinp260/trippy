import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cx } from "./cx";
import styles from "./choice.module.css";

export type Choice<T extends string> = { value: T; label: string; icon?: LucideIcon };

/** Two to four ways to see or set one thing, all on show. */
export function Segmented<T extends string>({ label, value, options, onChange, disabled, iconsOnly = false }: {
  label: string;
  value: T;
  options: Array<Choice<T>>;
  onChange: (value: T) => void;
  disabled?: boolean;
  iconsOnly?: boolean;
}) {
  return (
    <div aria-label={label} className={cx(styles.segmented, iconsOnly && styles.iconsOnly)} role="group">
      {options.map(({ value: option, label: text, icon: Icon }) => (
        <button
          aria-label={iconsOnly ? text : undefined}
          aria-pressed={option === value}
          disabled={disabled}
          key={option}
          onClick={() => onChange(option)}
          title={iconsOnly ? text : undefined}
          type="button"
        >
          {Icon ? <Icon aria-hidden="true" size={18} /> : null}
          {iconsOnly ? null : text}
        </button>
      ))}
    </div>
  );
}

/** Filters in a row that scrolls sideways rather than wrapping. */
export function Chips<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: Array<Choice<T> & { note?: ReactNode }>;
  onChange: (value: T) => void;
}) {
  return (
    <div aria-label={label} className={styles.chips} role="group">
      {options.map(({ value: option, label: text, icon: Icon, note }) => (
        <button aria-pressed={option === value} key={option} onClick={() => onChange(option)} type="button">
          {Icon ? <Icon aria-hidden="true" size={16} /> : null}
          {text}
          {note !== undefined ? <small>{note}</small> : null}
        </button>
      ))}
    </div>
  );
}

/** On or off, at once. Not for something that waits for Save. */
export function Switch({ label, checked, onChange, disabled }: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      aria-checked={checked}
      aria-label={label}
      className={styles.switch}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      role="switch"
      type="button"
    />
  );
}

/** The kinds of thing there are, each under its own tile. One tap chooses. */
export function KindGrid({ label, options, value, onChoose }: {
  label: string;
  options: Array<{ value: string; label: string; note?: string; tile: ReactNode }>;
  value?: string;
  onChoose: (value: string) => void;
}) {
  return (
    <div aria-label={label} className={styles.kinds} role="group">
      {options.map((option) => (
        <button aria-pressed={value === undefined ? undefined : option.value === value} key={option.value} onClick={() => onChoose(option.value)} type="button">
          {option.tile}
          <b>{option.label}</b>
          {option.note ? <small>{option.note}</small> : null}
        </button>
      ))}
    </div>
  );
}

/** Ready answers, each with what it comes to: "2 hours before, Tue 15:20". */
export function Answers({ options }: {
  options: Array<{ key: string; label: string; note?: ReactNode; onPress: () => void; disabled?: boolean; chosen?: boolean }>;
}) {
  return (
    <div className={styles.answers}>
      {options.map(({ key, label, note, onPress, disabled, chosen }) => (
        <button aria-pressed={chosen} disabled={disabled} key={key} onClick={onPress} type="button"><b>{label}</b>{note ? <small>{note}</small> : null}</button>
      ))}
    </div>
  );
}
