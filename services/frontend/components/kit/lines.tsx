import { Check, ChevronDown, ChevronRight, ExternalLink } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cx } from "./cx";
import styles from "./lines.module.css";

/**
 * A titled part of a page. No box: the title and the space around it do the
 * grouping. `danger` is the exception, tinted all the way through, for the
 * part of a page that destroys something.
 */
export function Section({
  title, note, actions, tone, children, id,
}: {
  /** Leave it out when the page's own heading already said it. */
  title?: string;
  /** A few quiet words beside the title: a count, a date. */
  note?: ReactNode;
  actions?: ReactNode;
  tone?: "danger";
  children: ReactNode;
  id?: string;
}) {
  return (
    <section className={cx(styles.section, tone === "danger" && styles.sectionDanger)} id={id}>
      {title || actions ? (
        <header className={styles.sectionHead}>
          {title ? <h2>{title}</h2> : null}
          {note ? <span className={styles.sectionNote}>{note}</span> : null}
          {actions ? <div className={styles.sectionActions}>{actions}</div> : null}
        </header>
      ) : null}
      <div className={styles.sectionBody}>{children}</div>
    </section>
  );
}

/** Rows that belong together, one line apart. */
export function Lines({ children }: { children: ReactNode }) {
  return <div className={styles.lines} data-lines>{children}</div>;
}

/**
 * One row: what it is, a line about it, and where it goes.
 *
 * `to` goes deeper into Trippy and ends in a chevron; `href` leaves, opens a
 * new tab and says so with an arrow; `onOpen` acts here, and with `deeper` it
 * shows the next step of the sheet it is in.
 */
export function Line({
  icon: Icon, leading, title, meta, href, to, onOpen, deeper = false, trailing,
}: {
  icon?: LucideIcon;
  /** Something richer than an icon: a type tile, a face. */
  leading?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  href?: string;
  to?: string;
  onOpen?: () => void;
  deeper?: boolean;
  trailing?: ReactNode;
}) {
  const content = (
    <>
      {leading ?? (Icon ? <span className={styles.lineIcon}><Icon aria-hidden="true" size={22} /></span> : null)}
      <span className={styles.lineCopy}>
        <strong>{title}</strong>
        {meta ? <small>{meta}</small> : null}
      </span>
      {href ? <ExternalLink aria-hidden="true" className={styles.lineGo} size={18} /> : null}
      {(to || deeper) && !trailing ? <ChevronRight aria-hidden="true" className={styles.lineGo} size={20} /> : null}
    </>
  );
  return (
    <div className={styles.line}>
      {href ? (
        <a className={styles.lineMain} href={href} rel="noreferrer" target="_blank">{content}</a>
      ) : to ? (
        <Link className={styles.lineMain} href={to}>{content}</Link>
      ) : onOpen ? (
        <button className={styles.lineMain} onClick={onOpen} type="button">{content}</button>
      ) : (
        <div className={styles.lineMain}>{content}</div>
      )}
      {trailing ? <div className={styles.lineTrailing}>{trailing}</div> : null}
    </div>
  );
}

/**
 * Something with a picture, picked as a whole: a trip in a list. `note` is the
 * one thing to know about it, at the end.
 */
export function PictureLine({ picture, title, meta, note, href, selected, onPoint, id }: {
  picture: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  note?: ReactNode;
  href: string;
  selected?: boolean;
  /** Pointed at or focused, for a map beside the list. */
  onPoint?: () => void;
  id?: string;
}) {
  return (
    <Link className={styles.picture} data-selected={selected || undefined} href={href} id={id} onFocus={onPoint} onPointerEnter={onPoint}>
      {picture}
      <span className={styles.lineCopy}>
        <strong>{title}</strong>
        {meta ? <small>{meta}</small> : null}
      </span>
      {note ? <em>{note}</em> : null}
    </Link>
  );
}

/** Small facts: a label and its value. */
export function Facts({ children }: { children: ReactNode }) {
  return <dl className={styles.facts}>{children}</dl>;
}

export function Fact({ label, value, wide = false }: { label: string; value: ReactNode; wide?: boolean }) {
  return (
    <div className={cx(wide && styles.factWide)}>
      <dt>{label}</dt>
      <dd>{value || "Not set"}</dd>
    </div>
  );
}

/** A quiet sentence: nothing here yet, or what something means. */
export function Note({ children }: { children: ReactNode }) {
  return <p className={styles.note}>{children}</p>;
}

/** Something to tick off. */
export function CheckLine({
  checked, children, disabled, onChange, trailing,
}: {
  checked: boolean;
  children: ReactNode;
  disabled?: boolean;
  onChange?: () => void;
  trailing?: ReactNode;
}) {
  return (
    <div className={cx(styles.line, checked && styles.checkDone)}>
      <label className={styles.lineMain}>
        <input checked={checked} className={styles.srOnly} disabled={disabled} onChange={onChange} type="checkbox" />
        <span className={styles.checkBox}>{checked ? <Check aria-hidden="true" size={16} strokeWidth={3} /> : null}</span>
        <span className={styles.lineCopy}>{children}</span>
      </label>
      {trailing ? <div className={styles.lineTrailing}>{trailing}</div> : null}
    </div>
  );
}

/** Folded away until asked for. The summary says what is inside. */
export function Disclosure({
  title, summary, children, open,
}: { title: string; summary?: string; children: ReactNode; open?: boolean }) {
  return (
    <details className={styles.disclosure} open={open}>
      <summary>
        <span className={styles.lineCopy}>
          <strong>{title}</strong>
          {summary ? <small>{summary}</small> : null}
        </span>
        <ChevronDown aria-hidden="true" size={20} />
      </summary>
      <div className={styles.disclosureBody}>{children}</div>
    </details>
  );
}

/** Two or three things to do with what is open, as tiles under the thumb. */
export function ActionGrid({ children }: { children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>;
}

export function ActionTile({ icon: Icon, children, href, newTab, onPress, onFile, accept, primary = false, disabled }: {
  icon: LucideIcon;
  children: ReactNode;
  /** A link out of Trippy opens a new tab by itself; `newTab` says so for a file of ours. */
  href?: string;
  newTab?: boolean;
  onPress?: () => void;
  /** Opens the file picker, and gets what was picked. */
  onFile?: (file: File) => void;
  accept?: string;
  primary?: boolean;
  disabled?: boolean;
}) {
  const className = cx(styles.action, primary && styles.actionPrimary);
  const content = <><Icon aria-hidden="true" size={22} /><span>{children}</span></>;
  if (onFile) {
    return (
      <label className={className} data-disabled={disabled || undefined}>
        {content}
        <input
          accept={accept}
          className={styles.srOnly}
          disabled={disabled}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onFile(file);
          }}
          type="file"
        />
      </label>
    );
  }
  if (href?.startsWith("#")) return <a className={className} href={href}>{content}</a>;
  if (href?.startsWith("/") && !newTab) return <Link className={className} href={href}>{content}</Link>;
  if (href) return <a className={className} href={href} rel="noreferrer" target="_blank">{content}</a>;
  return <button className={className} disabled={disabled} onClick={onPress} type="button">{content}</button>;
}

/** A page or a part of one with nothing to show: why, and the one way on. */
export function StatePanel({ icon: Icon, title, children, action, tone }: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  tone?: "danger";
}) {
  return (
    <section className={cx(styles.state, tone === "danger" && styles.stateDanger)}>
      <span className={styles.stateIcon}><Icon aria-hidden="true" size={26} /></span>
      <h2>{title}</h2>
      {children ? <p>{children}</p> : null}
      {action}
    </section>
  );
}

/** A strip above the page: something is true right now that changes how to read it. */
export function Notice({ icon: Icon, children, action, role }: {
  icon: LucideIcon;
  children: ReactNode;
  action?: ReactNode;
  role?: "status";
}) {
  return (
    <aside aria-live={role ? "polite" : undefined} className={styles.notice} role={role}>
      <Icon aria-hidden="true" size={20} />
      <div>{children}</div>
      {action}
    </aside>
  );
}

/** A figure and what it counts. */
export function Stat({ href, icon: Icon, label, value }: {
  href?: string | null;
  icon?: LucideIcon;
  label: string;
  value: number | string;
}) {
  const content = <>{Icon ? <Icon aria-hidden="true" size={18} /> : null}<b>{value}</b><span>{label}</span></>;
  return href ? <Link className={styles.stat} href={href}>{content}</Link> : <div className={styles.stat}>{content}</div>;
}

export function Stats({ children }: { children: ReactNode }) {
  return <div className={styles.stats}>{children}</div>;
}

/** A page's main column and what sits beside it. One under the other on a phone. */
export function Columns({ children, aside }: { children: ReactNode; aside: ReactNode }) {
  return (
    <div className={styles.columns}>
      <div>{children}</div>
      <aside>{aside}</aside>
    </div>
  );
}

/** Keeps a form or a list of settings to a width that is easy to read down. */
export function Narrow({ children }: { children: ReactNode }) {
  return <div className={styles.narrow}>{children}</div>;
}

/** How full something is, and what is about to be added to it. */
export function Meter({ label, used, pending = 0, total, title, note }: {
  label: string;
  used: number;
  pending?: number;
  total: number;
  title: ReactNode;
  note?: ReactNode;
}) {
  const share = (value: number) => (total ? Math.min(100, (value / total) * 100) : 0);
  const usedShare = share(used);
  return (
    <div className={styles.meter}>
      <p><strong>{title}</strong>{note ? <span>{note}</span> : null}</p>
      <div aria-label={label} aria-valuemax={total} aria-valuemin={0} aria-valuenow={used} className={styles.meterTrack} role="progressbar">
        <span style={{ width: `${usedShare}%` }} />
        {pending > 0 ? <span data-pending style={{ width: `${Math.min(100 - usedShare, share(pending))}%` }} /> : null}
      </div>
    </div>
  );
}
