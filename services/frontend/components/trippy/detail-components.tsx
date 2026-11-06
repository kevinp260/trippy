import { Check, ChevronDown, ChevronRight, ExternalLink } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import disclosureStyles from "./item-page.module.css";
import styles from "./ui.module.css";

export function DetailSection({
  title,
  eyebrow,
  actions,
  tone,
  children,
}: {
  /**
   * Optional, because a header earns its place only when a page holds more
   * than one card. On a page with a single section the page's own heading has
   * already said the name, and repeating it in the card says it twice.
   */
  title?: string;
  eyebrow?: string;
  actions?: ReactNode;
  /** Carries the weight of an irreversible section, so its button need not. */
  tone?: "danger";
  children: ReactNode;
}) {
  return (
    <section className={`${styles.detailSection} ${tone === "danger" ? styles.detailSectionDanger : ""}`}>
      {title || actions ? (
        <header className={styles.detailSectionHeader}>
          <div>
            {eyebrow ? <span>{eyebrow}</span> : null}
            {title ? <h2>{title}</h2> : null}
          </div>
          {actions ? <div className={styles.detailSectionActions}>{actions}</div> : null}
        </header>
      ) : null}
      <div className={styles.detailSectionBody}>{children}</div>
    </section>
  );
}

export function FactGrid({ children }: { children: ReactNode }) {
  return <dl className={styles.factGrid}>{children}</dl>;
}

export function Fact({
  label,
  value,
  wide = false,
}: {
  label: string;
  value: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`${styles.fact} ${wide ? styles.factWide : ""}`}>
      <dt>{label}</dt>
      <dd>{value || "Not set"}</dd>
    </div>
  );
}

export function ResourceList({ children }: { children: ReactNode }) {
  return <div className={styles.resourceList}>{children}</div>;
}

export function ResourceRow({
  icon: Icon,
  title,
  meta,
  href,
  to,
  onOpen,
  trailing,
}: {
  icon: LucideIcon;
  title: string;
  meta?: string | null;
  /** Somewhere outside Trippy. Opens in a new tab and says so. */
  href?: string;
  /**
   * Somewhere inside Trippy. Kept apart from `href` because the two mean
   * different things to the reader: one leaves, one goes deeper, and the
   * arrow at the end of the row is how they tell them apart.
   */
  to?: string;
  onOpen?: () => void;
  trailing?: ReactNode;
}) {
  const content = (
    <>
      <span className={styles.resourceIcon}><Icon aria-hidden="true" size={17} /></span>
      <span className={styles.resourceCopy}>
        <strong>{title}</strong>
        {meta ? <small>{meta}</small> : null}
      </span>
      {href ? <ExternalLink aria-hidden="true" className={styles.resourceOpenIcon} size={15} /> : null}
      {to ? <ChevronRight aria-hidden="true" className={styles.resourceOpenIcon} size={16} /> : null}
    </>
  );

  return (
    <div className={styles.resourceRow}>
      {href ? (
        <a href={href} rel="noreferrer" target="_blank">{content}</a>
      ) : to ? (
        <Link href={to}>{content}</Link>
      ) : onOpen ? (
        <button onClick={onOpen} type="button">{content}</button>
      ) : (
        <div className={styles.resourceStatic}>{content}</div>
      )}
      {trailing ? <div className={styles.resourceTrailing}>{trailing}</div> : null}
    </div>
  );
}

export function InlineEmpty({ children }: { children: ReactNode }) {
  return <p className={styles.inlineEmpty}>{children}</p>;
}

export function ChecklistRow({
  checked,
  children,
  disabled,
  onChange,
  trailing,
}: {
  checked: boolean;
  children: ReactNode;
  disabled?: boolean;
  onChange?: () => void;
  trailing?: ReactNode;
}) {
  return (
    <div className={`${styles.checklistRow} ${checked ? styles.checklistRowDone : ""}`}>
      <label>
        <input checked={checked} disabled={disabled} onChange={onChange} type="checkbox" />
        <span className={styles.checklistMarker}>{checked ? <Check aria-hidden="true" size={12} /> : null}</span>
        <span>{children}</span>
      </label>
      {trailing ? <div>{trailing}</div> : null}
    </div>
  );
}

/**
 * A section folded shut by default, for what a page keeps but rarely needs:
 * on the item page, the record's housekeeping (last updated, generated
 * moments, map data). The summary says what is inside so it can be found.
 */
export function DetailDisclosure({
  title,
  summary,
  children,
}: {
  title: string;
  summary?: string;
  children: ReactNode;
}) {
  return (
    <details className={disclosureStyles.details}>
      <summary>
        <span>
          <strong>{title}</strong>
          {summary ? <small>{summary}</small> : null}
        </span>
        <ChevronDown aria-hidden="true" size={18} />
      </summary>
      <div className={disclosureStyles.detailsBody}>{children}</div>
    </details>
  );
}
