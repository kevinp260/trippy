import { Check, ExternalLink } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import styles from "./trippy-ui.module.css";

export function TrippyDetailSection({
  title,
  eyebrow,
  actions,
  children,
}: {
  title: string;
  eyebrow?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={styles.detailSection}>
      <header className={styles.detailSectionHeader}>
        <div>
          {eyebrow ? <span>{eyebrow}</span> : null}
          <h2>{title}</h2>
        </div>
        {actions ? <div className={styles.detailSectionActions}>{actions}</div> : null}
      </header>
      <div className={styles.detailSectionBody}>{children}</div>
    </section>
  );
}

export function TrippyFactGrid({ children }: { children: ReactNode }) {
  return <dl className={styles.factGrid}>{children}</dl>;
}

export function TrippyFact({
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

export function TrippyResourceList({ children }: { children: ReactNode }) {
  return <div className={styles.resourceList}>{children}</div>;
}

export function TrippyResourceRow({
  icon: Icon,
  title,
  meta,
  href,
  onOpen,
  trailing,
}: {
  icon: LucideIcon;
  title: string;
  meta?: string | null;
  href?: string;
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
    </>
  );

  return (
    <div className={styles.resourceRow}>
      {href ? (
        <a href={href} rel="noreferrer" target="_blank">{content}</a>
      ) : onOpen ? (
        <button onClick={onOpen} type="button">{content}</button>
      ) : (
        <div className={styles.resourceStatic}>{content}</div>
      )}
      {trailing ? <div className={styles.resourceTrailing}>{trailing}</div> : null}
    </div>
  );
}

export function TrippyInlineEmpty({ children }: { children: ReactNode }) {
  return <p className={styles.inlineEmpty}>{children}</p>;
}

export function TrippyChecklistRow({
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
