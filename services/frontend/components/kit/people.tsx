import { cx } from "./cx";
import styles from "./people.module.css";

function initials(name: string) {
  const parts = name.trim().split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "")).toUpperCase();
}

/** Someone, as their initials. `tint` tells two people on a trip apart. */
export function Avatar({ name, tint = 0, size = "medium" }: { name: string; tint?: number; size?: "small" | "medium" }) {
  return <span aria-hidden="true" className={cx(styles.avatar, styles[size])} data-tint={tint % 3}>{initials(name)}</span>;
}

/** Everyone on a trip, overlapping. The names are read out. */
export function People({ names }: { names: string[] }) {
  return (
    <span aria-label={names.join(", ")} className={styles.people} role="img">
      {names.slice(0, 4).map((name, index) => <Avatar key={name} name={name} size="small" tint={index} />)}
      {names.length > 4 ? <span className={cx(styles.avatar, styles.small)}>+{names.length - 4}</span> : null}
    </span>
  );
}
