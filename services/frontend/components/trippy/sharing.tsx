"use client";

import { Copy, RefreshCcw, Share2, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import type { Trip, TripCollaboratorsResponse, TripMembership, TripShareLink } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { formatRequestError, RequestSurface } from "./common";
import {
  Avatar, Badge, Button, ConfirmDialog, Field, FormMessage, IconButton, Line, Lines, Narrow, Note, Section, Segmented,
} from "../kit";
import { Shell } from "../layout/shell";
import { PageHeading } from "../layout/page-heading";

export function Sharing({ tripId }: { tripId: string }) {
  const { authorizedRequest } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [collaborators, setCollaborators] = useState<TripCollaboratorsResponse | null>(null);
  const [shareRole, setShareRole] = useState<"reader" | "editor">("reader");
  const [loading, setLoading] = useState(true);
  const [sharingLoading, setSharingLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<TripMembership | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const loadSharing = useCallback(async () => {
    setSharingLoading(true);
    setError(null);
    try {
      const members = await authorizedRequest<TripCollaboratorsResponse>(`/trips/${tripId}/members/`);
      setCollaborators(members);
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load sharing settings."));
    } finally {
      setSharingLoading(false);
    }
  }, [authorizedRequest, tripId]);

  const loadTrip = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await authorizedRequest<Trip>(`/trips/${tripId}/`);
      setTrip(response);
      if (response.is_owner) {
        await loadSharing();
      }
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load this trip."));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, loadSharing, tripId]);

  useEffect(() => {
    void loadTrip();
  }, [loadTrip]);

  async function refreshTrip() {
    const nextTrip = await authorizedRequest<Trip>(`/trips/${tripId}/`);
    setTrip(nextTrip);
  }

  async function copyLink(joinUrl: string) {
    await navigator.clipboard.writeText(joinUrl);
  }

  async function shareInvite() {
    if (!trip) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      const link = await authorizedRequest<TripShareLink>(`/trips/${trip.id}/share-links/`, {
        method: "POST",
        body: JSON.stringify({ role: shareRole }),
      });
      const shareLabel = shareRole === "editor" ? "editor" : "reader";
      const shareTitle = `${trip.title} on Trippy`;
      const shareText = `Join "${trip.title}" as a ${shareLabel}. This invite stays active for 24 hours.`;

      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        try {
          await navigator.share({ title: shareTitle, text: shareText, url: link.join_url });
          setNotice(`Shared a ${shareLabel} invite. It expires in 24 hours.`);
        } catch (shareError) {
          if (!(shareError instanceof DOMException && shareError.name === "AbortError")) {
            await copyLink(link.join_url);
            setNotice(`Copied a ${shareLabel} invite. It expires in 24 hours.`);
          }
        }
      } else {
        await copyLink(link.join_url);
        setNotice(`Copied a ${shareLabel} invite. It expires in 24 hours.`);
      }

      await refreshTrip();
    } catch (submitError) {
      setError(formatRequestError(submitError, "Unable to prepare a share link."));
    } finally {
      setSubmitting(false);
    }
  }

  async function updateMembershipRole(membership: TripMembership, role: "reader" | "editor") {
    if (!trip) return;
    setError(null);

    try {
      const updated = await authorizedRequest<TripMembership>(`/trips/${trip.id}/members/${membership.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      setCollaborators((current) =>
        current
          ? {
              ...current,
              memberships: current.memberships.map((entry) => (entry.id === membership.id ? updated : entry)),
            }
          : current,
      );
      await refreshTrip();
    } catch (updateError) {
      setError(formatRequestError(updateError, "Unable to update this collaborator."));
    }
  }

  async function removeMembership(membership: TripMembership) {
    if (!trip) return;
    setError(null);
    setNotice(null);
    setRemovingId(membership.id);

    try {
      await authorizedRequest(`/trips/${trip.id}/members/${membership.id}/`, { method: "DELETE" });
      setCollaborators((current) =>
        current
          ? {
              ...current,
              memberships: current.memberships.filter((entry) => entry.id !== membership.id),
            }
          : current,
      );
      setNotice(`${membership.user.username} was removed from the trip.`);
      setPendingRemoval(null);
      await refreshTrip();
    } catch (deleteError) {
      setError(formatRequestError(deleteError, "Unable to remove this collaborator."));
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <AuthGuard>
      <Shell busy={loading || sharingLoading} currentTrip={trip}>
        <PageHeading
          copy="Invite people, choose what they can do, or remove them."
          eyebrow="Sharing"
          title={trip?.title ?? "Sharing"}
        />

        {!loading && error && !trip ? (
          <RequestSurface error={error} noun="sharing settings" onRetry={() => void loadTrip()} state="error" />
        ) : null}
        {!loading && !error && !trip ? <RequestSurface noun="trip" state="empty" /> : null}

        {!loading && trip ? (
          trip.is_owner ? (
            <Narrow>
              <Section
                actions={trip.visibility === "private" ? null : <Badge tone="info">Shared</Badge>}
                title="Invite someone"
              >
                <Field group label="People who use the link">
                  <Segmented
                    label="People who use the link"
                    onChange={setShareRole}
                    options={[{ value: "reader", label: "Can view" }, { value: "editor", label: "Can edit" }]}
                    value={shareRole}
                  />
                </Field>
                <Button disabled={submitting} icon={canNativeShare ? Share2 : Copy} onClick={shareInvite} wide>
                  {submitting ? "Preparing" : canNativeShare ? "Share the invite" : "Copy the invite link"}
                </Button>
                <Note>The link works for 24 hours. Only you can change who is on the trip.</Note>
                {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
                {error ? <FormMessage>{error}</FormMessage> : null}
              </Section>

              <Section
                actions={<IconButton disabled={sharingLoading} icon={RefreshCcw} label="Refresh" onClick={() => void loadSharing()} />}
                title="On this trip"
              >
                {!sharingLoading && collaborators ? (
                  <Lines>
                    <Line
                      leading={<Avatar name={collaborators.owner.username} />}
                      meta={collaborators.owner.email}
                      title={collaborators.owner.username}
                      trailing={<Badge tone="info">Owner</Badge>}
                    />
                    {collaborators.memberships.map((membership, index) => (
                      <Line
                        key={membership.id}
                        leading={<Avatar name={membership.user.username} tint={index + 1} />}
                        meta={membership.user.email}
                        title={membership.user.username}
                        trailing={
                          <>
                            <Segmented
                              label={`Role for ${membership.user.username}`}
                              onChange={(role) => { if (role !== membership.role) void updateMembershipRole(membership, role); }}
                              options={[{ value: "reader", label: "View" }, { value: "editor", label: "Edit" }]}
                              value={membership.role === "editor" ? "editor" : "reader"}
                            />
                            <IconButton icon={Trash2} label={`Remove ${membership.user.username}`} onClick={() => setPendingRemoval(membership)} />
                          </>
                        }
                      />
                    ))}
                  </Lines>
                ) : null}
                {!sharingLoading && collaborators && !collaborators.memberships.length ? (
                  <Note>Nobody else has joined yet.</Note>
                ) : null}
              </Section>
            </Narrow>
          ) : (
            <RequestSurface backHref={`/trips/${tripId}`} noun="owner sharing controls" state="empty" />
          )
        ) : null}

        {pendingRemoval ? (
          <ConfirmDialog
            body={`${pendingRemoval.user.username} will lose access to this trip immediately.`}
            busy={removingId === pendingRemoval.id}
            busyLabel="Removing"
            confirmLabel="Remove"
            onCancel={() => setPendingRemoval(null)}
            onConfirm={() => void removeMembership(pendingRemoval)}
            title="Remove from the trip?"
          />
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
