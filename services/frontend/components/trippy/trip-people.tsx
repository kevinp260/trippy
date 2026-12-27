"use client";

import { Link2, Share2, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import type { Trip, TripCollaboratorsResponse, TripMembership, TripShareLink } from "../../types";
import { Avatar, Badge, Button, ConfirmDialog, FormMessage, IconButton, Line, Lines, Note, Section, Segmented, Switch, TextInput, useToast } from "../kit";
import { useAuth } from "../layout/auth-provider";
import { formatRequestError } from "./common";

type Role = "reader" | "editor";

/**
 * Who is on a trip, and the way to ask somebody in: one link, to look at the
 * trip unless its owner says they can change it too. For the owner alone.
 */
export function TripPeople({ trip, onChanged }: { trip: Trip; onChanged: () => void }) {
  const { authorizedRequest } = useAuth();
  const toast = useToast();
  const [people, setPeople] = useState<TripCollaboratorsResponse | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  // One link for each kind is enough while this is open.
  const [links, setLinks] = useState<Partial<Record<Role, string>>>({});
  const [byHand, setByHand] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState<TripMembership | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canShare, setCanShare] = useState(false);
  const role: Role = canEdit ? "editor" : "reader";

  const load = useCallback(async () => {
    try {
      setPeople(await authorizedRequest<TripCollaboratorsResponse>(`/trips/${trip.id}/members/`));
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load who is on this trip."));
    }
  }, [authorizedRequest, trip.id]);

  useEffect(() => {
    setCanShare(typeof navigator.share === "function");
    void load();
  }, [load]);

  async function makeLink() {
    const ready = links[role];
    if (ready) return ready;
    const link = await authorizedRequest<TripShareLink>(`/trips/${trip.id}/share-links/`, { method: "POST", body: JSON.stringify({ role }) });
    setLinks((current) => ({ ...current, [role]: link.join_url }));
    return link.join_url;
  }

  /** Runs something with the link, and shows the link itself when the browser will not have it. */
  async function withLink(use: (link: Promise<string>) => Promise<void>) {
    setBusy(true);
    setError(null);
    const link = makeLink();
    try {
      await use(link);
    } catch (useError) {
      if (useError instanceof DOMException && useError.name === "AbortError") return;
      try {
        await link;
        setByHand(true);
      } catch (linkError) {
        setError(formatRequestError(linkError, "Unable to make an invite link."));
      }
    } finally {
      setBusy(false);
    }
  }

  const copy = () => withLink(async (link) => {
    // Safari only copies what was promised during the tap itself.
    if (typeof ClipboardItem === "function" && typeof navigator.clipboard?.write === "function") {
      const text = link.then((url) => new Blob([url], { type: "text/plain" }));
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": text })]);
    } else {
      await navigator.clipboard.writeText(await link);
    }
    toast("Invite link copied. It works for 24 hours");
  });

  const share = () => withLink(async (link) => {
    const url = await link;
    await navigator.share({ title: `${trip.title} on Trippy`, text: `Join "${trip.title}" on Trippy. The link works for 24 hours.`, url });
  });

  async function changeRole(membership: TripMembership, next: Role) {
    setError(null);
    try {
      const updated = await authorizedRequest<TripMembership>(`/trips/${trip.id}/members/${membership.id}/`, { method: "PATCH", body: JSON.stringify({ role: next }) });
      setPeople((current) => current && { ...current, memberships: current.memberships.map((entry) => (entry.id === updated.id ? updated : entry)) });
      toast(`${membership.user.username} ${next === "editor" ? "can now edit" : "can now only look"}`);
    } catch (updateError) {
      setError(formatRequestError(updateError, "Unable to change what they can do."));
    }
  }

  async function remove(membership: TripMembership) {
    setRemoving(true);
    setError(null);
    try {
      await authorizedRequest(`/trips/${trip.id}/members/${membership.id}/`, { method: "DELETE" });
      setPeople((current) => current && { ...current, memberships: current.memberships.filter((entry) => entry.id !== membership.id) });
      setLeaving(null);
      toast(`${membership.user.username} is off the trip`);
      onChanged();
    } catch (deleteError) {
      setError(formatRequestError(deleteError, "Unable to remove them."));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <>
      {people ? (
        <Lines>
          <Line leading={<Avatar name={people.owner.username} />} meta={people.owner.email} title={people.owner.username} trailing={<Badge tone="info">Owner</Badge>} />
          {people.memberships.map((membership, index) => (
            <Line
              key={membership.id}
              leading={<Avatar name={membership.user.username} tint={index + 1} />}
              meta={membership.user.email}
              title={membership.user.username}
              trailing={(
                <>
                  <Segmented
                    label={`What ${membership.user.username} can do`}
                    onChange={(next) => { if (next !== membership.role) void changeRole(membership, next); }}
                    options={[{ value: "reader", label: "View" }, { value: "editor", label: "Edit" }]}
                    value={membership.role === "editor" ? "editor" : "reader"}
                  />
                  <IconButton icon={Trash2} label={`Remove ${membership.user.username}`} onClick={() => setLeaving(membership)} tone="ghost" />
                </>
              )}
            />
          ))}
        </Lines>
      ) : null}

      <Section title="Ask someone in">
        <Lines>
          <Line
            meta={canEdit ? "Whoever opens it can change the trip" : "Whoever opens it can look, and change nothing"}
            title="Let them edit"
            trailing={<Switch checked={canEdit} label="Let them edit" onChange={(checked) => { setCanEdit(checked); setByHand(false); }} />}
          />
        </Lines>
        <Button disabled={busy} icon={Link2} onClick={() => void copy()} wide>Copy invite link</Button>
        {canShare ? <Button disabled={busy} icon={Share2} onClick={() => void share()} variant="secondary" wide>Send it</Button> : null}
        {byHand && links[role] ? <TextInput aria-label="Invite link" onFocus={(event) => event.target.select()} readOnly value={links[role]} /> : null}
        <Note>The link works for 24 hours. They need a Trippy account to open the trip.</Note>
        {error ? <FormMessage>{error}</FormMessage> : null}
      </Section>

      {leaving ? (
        <ConfirmDialog
          body={`${leaving.user.username} loses access to this trip at once.`}
          busy={removing}
          busyLabel="Removing"
          confirmLabel="Remove"
          error={error}
          onCancel={() => setLeaving(null)}
          onConfirm={() => void remove(leaving)}
          title={`Remove ${leaving.user.username}?`}
        />
      ) : null}
    </>
  );
}
