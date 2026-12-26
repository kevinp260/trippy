"use client";

import { Eye, EyeOff, Search } from "lucide-react";
import { createContext, useContext, useId, useMemo, useState } from "react";
import type { FormEvent, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

import { IconButton } from "./button";
import { cx } from "./cx";
import styles from "./fields.module.css";

/** The id of the label around a control that is not a native input. */
const FieldLabelContext = createContext<string | undefined>(undefined);

export function useFieldLabel() {
  return useContext(FieldLabelContext);
}

/**
 * A label, one control, and a line of help.
 *
 * `group` is for a control made of several parts (a date and its calendar
 * button). A real `<label>` would hand every tap inside it to the first button
 * it holds, so a tap on the day would open the calendar.
 */
export function Field({
  label, helpText, fullWidth = false, group = false, className, children,
}: {
  label: string;
  helpText?: string;
  fullWidth?: boolean;
  group?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const body = (
    <>
      <span className={styles.label} id={id}>{label}</span>
      <FieldLabelContext.Provider value={id}>{children}</FieldLabelContext.Provider>
      {helpText ? <small className={styles.help}>{helpText}</small> : null}
    </>
  );
  const classes = cx(styles.field, fullWidth && styles.full, className);
  return group
    ? <div aria-labelledby={id} className={classes} role="group">{body}</div>
    : <label className={classes}>{body}</label>;
}

/** Fields side by side where there is room, one under the other where not. */
export function FieldGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx(styles.grid, className)}>{children}</div>;
}

/** The filled box around whatever is typed or chosen. */
export function Control({
  children, icon, className, ...props
}: { children: ReactNode; icon?: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx(styles.control, className)} {...props}>
      {icon ? <span className={styles.controlIcon}>{icon}</span> : null}
      {children}
    </div>
  );
}

export function TextInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <Control><input className={cx(styles.input, className)} {...props} /></Control>;
}

/** A password, which can be looked at while it is typed. */
export function PasswordInput({ className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [shown, setShown] = useState(false);
  // By name, or the label around it would read the button out as well.
  const label = useFieldLabel();
  return (
    <Control className={styles.password}>
      <input
        aria-labelledby={label}
        autoCapitalize="none"
        className={cx(styles.input, className)}
        spellCheck={false}
        {...props}
        type={shown ? "text" : "password"}
      />
      <IconButton icon={shown ? EyeOff : Eye} label={shown ? "Hide the password" : "Show the password"} onClick={() => setShown((value) => !value)} tone="ghost" />
    </Control>
  );
}

export function SearchInput({
  trailing, className, ...props
}: InputHTMLAttributes<HTMLInputElement> & { trailing?: ReactNode }) {
  return (
    <Control icon={<Search aria-hidden="true" size={20} />}>
      <input className={cx(styles.input, className)} {...props} />
      {trailing}
    </Control>
  );
}

export function TextareaInput({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <Control className={styles.multiline}><textarea className={cx(styles.input, className)} {...props} /></Control>;
}

/** A box to tick, with what ticking it does. */
export function CheckField({
  label, helpText, className, ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: ReactNode; helpText?: ReactNode }) {
  return (
    <label className={cx(styles.check, className)}>
      <input type="checkbox" {...props} />
      <span>
        <span>{label}</span>
        {helpText ? <small className={styles.help}>{helpText}</small> : null}
      </span>
    </label>
  );
}

/** What the form has to say: what went wrong, or that it worked. */
export function FormMessage({ tone = "error", children }: { tone?: "error" | "success"; children: ReactNode }) {
  return <p className={cx(styles.message, tone === "success" && styles.messageGood)} role={tone === "error" ? "alert" : "status"}>{children}</p>;
}

/**
 * Offers values already entered elsewhere on the same form, as one-tap chips.
 *
 * Built for legs of one booking, where the carrier and reference usually
 * repeat. Which legs pair up is not something the form can know, so nothing is
 * filled in by itself: the values are offered and the choice stays with the
 * person holding the tickets. Nothing shows once the field has a value.
 */
export function ValueSuggestions({
  value, suggestions, onSelect, label = "Use again",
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
        if (!entry || seen.has(entry.toLowerCase())) return false;
        seen.add(entry.toLowerCase());
        return true;
      });
  }, [suggestions]);

  if (value.trim() || options.length === 0) return null;

  return (
    <QuickFill
      label={label}
      options={options.map((option) => ({ key: option, label: option, onPress: () => onSelect(option) }))}
    />
  );
}

/** Adding one thing to a list where the list is: a field or two and the button. */
export function Composer({ children, onSubmit }: { children: ReactNode; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return <form className={styles.composer} onSubmit={onSubmit}>{children}</form>;
}

/** A form's fields one under the other, with room between them. */
export function FormStack({ children, id, onSubmit }: {
  children: ReactNode;
  /** For a button that sits outside it, in the foot of a sheet. */
  id?: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return <form className={styles.stack} id={id} onSubmit={onSubmit}>{children}</form>;
}

/** A titled part of a form. `minor` sits inside another part: one leg of a journey. */
export function FormPart({ title, description, actions, minor = false, children }: {
  title: string;
  description?: string;
  actions?: ReactNode;
  minor?: boolean;
  children: ReactNode;
}) {
  const Title = minor ? "h3" : "h2";
  return (
    <section className={cx(styles.part, styles.full, minor && styles.minor)}>
      <header>
        <Title>{title}</Title>
        {actions}
        {description ? <p>{description}</p> : null}
      </header>
      <FieldGrid>{children}</FieldGrid>
    </section>
  );
}

/** Values one tap away from the field above them. */
export function QuickFill({ label, options }: {
  label?: string;
  options: Array<{ key: string; label: string; onPress: () => void; disabled?: boolean; chosen?: boolean }>;
}) {
  return (
    <div className={styles.suggestions}>
      {options.map(({ key, label: text, onPress, disabled, chosen }) => (
        <button aria-pressed={chosen} disabled={disabled} key={key} onClick={onPress} type="button">{text}</button>
      ))}
      {label ? <span>{label}</span> : null}
    </div>
  );
}
