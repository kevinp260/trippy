"use client";

import { EllipsisVertical } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button as AriaButton, Menu as AriaMenu, MenuItem, MenuTrigger, Popover } from "react-aria-components";

import { cx } from "./cx";
import buttons from "./button.module.css";
import styles from "./fields.module.css";

export type MenuAction = {
  id: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  danger?: boolean;
};

/** The things there is no room for, behind three dots. */
export function Menu({ label = "More actions", actions, tone = "soft" }: { label?: string; actions: MenuAction[]; tone?: "soft" | "ghost" }) {
  const router = useRouter();
  if (!actions.length) return null;
  return (
    <MenuTrigger>
      <AriaButton aria-label={label} className={cx(buttons.icon, buttons[tone])}>
        <EllipsisVertical aria-hidden="true" size={20} />
      </AriaButton>
      <Popover className={styles.popover} offset={6} placement="bottom end">
        <AriaMenu
          aria-label={label}
          className={styles.list}
          disabledKeys={actions.filter((action) => action.disabled).map((action) => action.id)}
          onAction={(key) => {
            const action = actions.find((entry) => entry.id === key);
            if (action?.href) router.push(action.href);
            else action?.onClick?.();
          }}
        >
          {actions.map(({ id, label: text, icon: Icon, danger }) => (
            <MenuItem className={cx(styles.option, danger && styles.optionDanger)} id={id} key={id} textValue={text}>
              <Icon aria-hidden="true" size={18} />
              <span>{text}</span>
            </MenuItem>
          ))}
        </AriaMenu>
      </Popover>
    </MenuTrigger>
  );
}
