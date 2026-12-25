"use client";

import { useEffect, useState } from "react";

import { BellRing, DatabaseBackup, ImageIcon, KeyRound, LogOut, Scale, ShieldCheck, UserRound } from "lucide-react";

import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { Button, ConfirmDialog, Line, Lines, Narrow, Note, Section } from "../kit";
import { Shell } from "../layout/shell";
import { PageHeading } from "../layout/page-heading";
import type { CompressionId } from "../../lib/media-images";
import { photoSizeLabel, PhotoSizeSheet, readPhotoSize } from "./photo-size";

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
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [photoSize, setPhotoSize] = useState<CompressionId | null>(null);
  const [choosingSize, setChoosingSize] = useState(false);
  useEffect(() => setPhotoSize(readPhotoSize()), []);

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

        <Narrow>
          <Section title="Your account">
            <Lines>
              <Line
                icon={UserRound}
                meta={user?.username ? `Signed in as ${user.username}` : "Your name and username"}
                title="Personal details"
                to="/profile/details"
              />
              <Line
                icon={KeyRound}
                meta="You choose whether other devices stay signed in"
                title="Password"
                to="/profile/password"
              />
              <Line
                icon={BellRing}
                meta="Which devices receive your trip reminders"
                title="Reminders"
                to="/profile/notifications"
              />
              <Line
                icon={ImageIcon}
                meta={photoSizeLabel(photoSize)}
                onOpen={() => setChoosingSize(true)}
                title="Photo size"
              />
              <Line
                icon={DatabaseBackup}
                meta="Export everything, or close your account"
                title="Your data"
                to="/profile/data"
              />
            </Lines>
          </Section>

          <Section title="About">
            <Lines>
              {/* These left the account menu when it stopped being a dropdown,
                  and this is where somebody signed in goes looking for them. */}
              <Line href="/privacy" icon={ShieldCheck} title="Privacy Policy" />
              <Line href="/terms" icon={Scale} title="Terms of Service" />
            </Lines>
          </Section>

          <Note>
            Questions about any of it go to <a href="mailto:info@kvn.onl">info@kvn.onl</a>.
          </Note>

          {/* Apart from the rest, because it is the one control here that ends
              the session rather than opening something. */}
          <Button icon={LogOut} onClick={() => setConfirmingLogout(true)} variant="secondary" wide>Log out</Button>
        </Narrow>

        {choosingSize ? (
          <PhotoSizeSheet
            onChosen={(size) => {
              setPhotoSize(size);
              setChoosingSize(false);
            }}
            onClose={() => setChoosingSize(false)}
          />
        ) : null}

        {confirmingLogout ? (
          <ConfirmDialog
            /* What somebody hesitating at this button is actually unsure of is
               whether it costs them anything. It does not, and saying so is
               more use than asking "are you sure?". */
            body="Your trips, memories and reminders stay exactly as they are. The copy kept on this device for offline use is removed. You will need your password to get back in."
            cancelLabel="Stay signed in"
            confirmIcon={LogOut}
            confirmLabel="Log out"
            onCancel={() => setConfirmingLogout(false)}
            onConfirm={() => void logout()}
            title="Log out of Trippy?"
          />
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
