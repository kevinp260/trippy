"use client";

import { BellRing, DatabaseBackup, ImageIcon, KeyRound, LogOut, Scale, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";

import type { CompressionId } from "../../lib/media-images";
import { closeSheet, openSheet } from "../../lib/sheet-url";
import { Avatar, Button, ConfirmDialog, Line, Lines, Narrow, Note, Section, Sheet } from "../kit";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { PageHeading } from "../layout/page-heading";
import { SheetParams } from "../layout/sheet-params";
import { Shell } from "../layout/shell";
import { AccountDeletionSection } from "./account-deletion";
import { NotificationSettingsSection } from "./notification-settings";
import { photoSizeLabel, PhotoSizeSheet, readPhotoSize } from "./photo-size";
import { ProfileDetails } from "./profile-details";
import { ProfilePassword } from "./profile-password";

/**
 * The account on one page. Each row says what is behind it, and opens it as a
 * sheet: they are small things, seen rarely and one at a time.
 */
export function Profile() {
  const { user, logout } = useAuth();
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [photoSize, setPhotoSize] = useState<CompressionId | null>(null);
  useEffect(() => setPhotoSize(readPhotoSize()), []);

  const name = [user?.first_name, user?.last_name].filter(Boolean).join(" ").trim() || user?.username || "Your account";

  return (
    <AuthGuard>
      <Shell>
        <PageHeading title="Account" />

        <Narrow>
          <Lines>
            <Line deeper leading={<Avatar name={name} />} meta={user?.email} onOpen={() => openSheet({ open: "name" })} title={name} />
            <Line deeper icon={KeyRound} onOpen={() => openSheet({ open: "password" })} title="Password" />
          </Lines>

          <Section title="On your devices">
            <Lines>
              <Line deeper icon={BellRing} meta="Which devices they arrive on" onOpen={() => openSheet({ open: "reminders" })} title="Reminders" />
              <Line deeper icon={ImageIcon} meta={photoSizeLabel(photoSize)} onOpen={() => openSheet({ open: "photos" })} title="Photo size" />
            </Lines>
          </Section>

          <Section title="Your data">
            <Lines>
              <Line deeper icon={DatabaseBackup} meta="Take a copy, or delete your account" onOpen={() => openSheet({ open: "data" })} title="Export or delete" />
              <Line href="/privacy" icon={ShieldCheck} title="Privacy Policy" />
              <Line href="/terms" icon={Scale} title="Terms of Service" />
            </Lines>
            <Note>Questions? Write to <a href="mailto:info@kvn.onl">info@kvn.onl</a>.</Note>
          </Section>

          <Button icon={LogOut} onClick={() => setConfirmingLogout(true)} variant="secondary" wide>Log out</Button>
        </Narrow>

        <SheetParams>
          {(params) => {
            switch (params.get("open")) {
              case "name": return <ProfileDetails onClose={closeSheet} />;
              case "password": return <ProfilePassword onClose={closeSheet} />;
              case "reminders": return <Sheet onClose={closeSheet} title="Reminders"><NotificationSettingsSection /></Sheet>;
              case "data": return <Sheet onClose={closeSheet} title="Your data"><AccountDeletionSection /></Sheet>;
              case "photos": return <PhotoSizeSheet onChosen={(size) => { setPhotoSize(size); closeSheet(); }} onClose={closeSheet} />;
              default: return null;
            }
          }}
        </SheetParams>

        {confirmingLogout ? (
          <ConfirmDialog
            /* What somebody hesitating here is unsure of is whether it costs
               them anything. */
            body="Your trips, memories and reminders stay as they are. The copy kept on this device for offline use is removed."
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
