"use client";

import Link from "next/link";

import { Avatar } from "../kit";
import { useAuth } from "./auth-provider";
import styles from "./page-heading.module.css";

/** Your account, in the corner of a phone's main pages. The rail has it elsewhere. */
export function AccountLink() {
  const { user } = useAuth();
  const name = user?.first_name || user?.username || "";
  return (
    <Link aria-label={name ? `Account: ${name}` : "Account"} className={styles.account} href="/profile"><Avatar name={name || " "} size="small" /></Link>
  );
}
