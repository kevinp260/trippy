"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { Button, cx, IconLink, LinkButton, Menu } from "../kit";
import { AccountLink } from "./account-link";
import { useBackTarget, type PageAction } from "./page-chrome";
import styles from "./page-heading.module.css";

/** A page's actions beside its title. */
function PageActions({ actions }: { actions: PageAction[] }) {
  const router = useRouter();
  const shown = actions.length <= 2 ? actions : actions.filter((action) => action.weight);
  const rest = actions.filter((action) => !shown.includes(action));
  return (
    <div className={styles.actions}>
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

/**
 * A page's name, the way back before it and what can be done after it. A page
 * the tabs lead to has no way back, and carries the account instead.
 */
export function PageHeading({ title, eyebrow, copy, pageActions, children }: {
  title: string;
  /** Only when it says something the title does not: the trip a page belongs to. */
  eyebrow?: string;
  copy?: ReactNode;
  pageActions?: PageAction[];
  /** Buttons of the page's own, in place of `pageActions`. On a phone they take the account's spot. */
  children?: ReactNode;
}) {
  const back = useBackTarget();
  return (
    <header className={styles.heading}>
      {back ? <IconLink href={back.href} icon={ArrowLeft} label={`Back to ${back.label}`} tone="ghost" /> : null}
      <div className={styles.copy}>
        {eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}
        <h1>{title}</h1>
      </div>
      {pageActions?.length ? <PageActions actions={pageActions} /> : null}
      {children ? <div className={cx(styles.actions, styles.own)}>{children}</div> : null}
      {back || children ? null : <AccountLink />}
      {copy ? <p className={styles.about}>{copy}</p> : null}
    </header>
  );
}
