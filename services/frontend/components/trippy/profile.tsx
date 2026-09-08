"use client";

import { BellRing, DatabaseBackup, KeyRound, LogOut, Scale, ShieldCheck, UserRound } from "lucide-react";

import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { DetailSection, ResourceList, ResourceRow } from "./detail-components";
import styles from "./styles.module.css";
import { PageHeading } from "./common";
import { Button, Shell } from "./ui";

/**
 * The account, as a place you navigate rather than a page you scan.
 *
 * This used to be one column holding four unrelated jobs — your name, your
 * password, your reminders, and closing your account — with a read-only
 * sidebar beside them. Four jobs on one page means everybody scrolls past
 * three of them, and the one that ends your account sat at the bottom of the
 * same scroll as your first name.
 *
 * Each row says what is behind it rather than naming a category, because the
 * useful question at this screen is "which one has the thing I came for".
 */
export function Profile() {
  const { user, logout } = useAuth();

  const name = [user?.first_name, user?.last_name].filter(Boolean).join(" ").trim();
  const displayName = name || user?.username || "Your account";

  return (
    <AuthGuard>
      <Shell>
        <PageHeading
          copy={user?.email ? `Signed in as ${user.email}.` : undefined}
          eyebrow="Account"
          title={displayName}
        />

        <div className={styles.accountMenu}>
          <DetailSection eyebrow="Settings" title="Your account">
            <ResourceList>
              <ResourceRow
                icon={UserRound}
                meta={user?.username ? `Signed in as ${user.username}` : "Your name and username"}
                title="Personal details"
                to="/profile/details"
              />
              <ResourceRow
                icon={KeyRound}
                meta="Changing it signs out other devices"
                title="Password"
                to="/profile/password"
              />
              <ResourceRow
                icon={BellRing}
                meta="Which devices receive your trip reminders"
                title="Reminders"
                to="/profile/notifications"
              />
              <ResourceRow
                icon={DatabaseBackup}
                meta="Export everything, or close your account"
                title="Your data"
                to="/profile/data"
              />
            </ResourceList>
          </DetailSection>

          <DetailSection eyebrow="Trippy" title="About">
            <ResourceList>
              {/* These left the account menu when it stopped being a dropdown,
                  and this is where somebody signed in goes looking for them. */}
              <ResourceRow href="/privacy" icon={ShieldCheck} title="Privacy Policy" />
              <ResourceRow href="/terms" icon={Scale} title="Terms of Service" />
            </ResourceList>
            <p className={styles.mutedCopy}>
              Questions about any of it go to <a href="mailto:info@kvn.onl">info@kvn.onl</a>.
            </p>
          </DetailSection>

          {/* Apart from the rest, because it is the one control here that ends
              the session rather than opening something. */}
          <div className={styles.accountSignOut}>
            <Button icon={LogOut} onClick={() => void logout()} variant="secondary">
              Log out
            </Button>
          </div>
        </div>
      </Shell>
    </AuthGuard>
  );
}
