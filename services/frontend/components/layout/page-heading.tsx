"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { Button, cx, LinkButton, Menu } from "../kit";
import type { PageAction } from "./page-chrome";
import { useBackTarget, usePageChrome } from "./page-chrome";
import styles from "./page-heading.module.css";

/** A page's actions beside its title, on a screen with room for words. */
export function PageActions({ actions, className }: { actions: PageAction[]; className?: string }) {
  const router = useRouter();
  const shown = actions.length <= 3 ? actions : actions.filter((action) => action.weight);
  const rest = actions.filter((action) => !shown.includes(action));
  return (
    <div className={cx(styles.actions, className)}>
      {shown.map(({ id, label, icon, href, onClick, disabled, weight }) => {
        const variant = weight === "primary" ? "primary" as const : "secondary" as const;
        return href
          ? <LinkButton href={href} icon={icon} key={id} variant={variant}>{label}</LinkButton>
          : <Button disabled={disabled} icon={icon} key={id} onClick={onClick} variant={variant}>{label}</Button>;
      })}
      {rest.length ? <Menu actions={rest.map((action) => ({ ...action, onClick: action.href ? () => router.push(action.href as string) : action.onClick, href: undefined }))} /> : null}
    </div>
  );
}

export function PageHeading({
  title, eyebrow, subtitle, copy, actions, pageActions, status,
}: {
  title: string;
  /** Only when it says something the title does not: the trip a page belongs to. */
  eyebrow?: string;
  /** The second line of the phone's bar once the title has scrolled away. */
  subtitle?: string;
  copy?: ReactNode;
  /** Heading content that is not a list of actions. */
  actions?: ReactNode;
  /** Declared once: buttons here, icons in the phone's bar. */
  pageActions?: PageAction[];
  /** A condition rather than an action: the weather. */
  status?: ReactNode;
}) {
  usePageChrome({ title, subtitle, actions: pageActions });
  const back = useBackTarget();
  return (
    <header className={styles.heading}>
      <div className={styles.copy}>
        {back ? <Link className={styles.back} href={back.href}><ArrowLeft aria-hidden="true" size={18} />{back.label}</Link> : null}
        {eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}
        <h1 data-page-heading>{title}</h1>
        {copy ? <p>{copy}</p> : null}
      </div>
      {status || actions ? <div className={styles.side}>{status}{actions}</div> : null}
      {pageActions?.length ? <PageActions actions={pageActions} className={styles.wideOnly} /> : null}
    </header>
  );
}
