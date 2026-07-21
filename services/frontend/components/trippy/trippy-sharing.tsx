"use client";

import { ArrowLeft, Copy, Mail, RefreshCcw, Share2, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import type { Trip, TripCollaboratorsResponse, TripMembership, TripShareLink } from "../../types";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { TrippyDetailSection, TrippyInlineEmpty, TrippyResourceList, TrippyResourceRow } from "./trippy-detail-components";
import { formatRequestError, TrippyPageHeading, TrippyRequestSurface } from "./trippy-integrated-common";
import styles from "./trippy-prototypes.module.css";
import { TrippyBadge, TrippyButton, TrippyIconButton, TrippyLinkButton, TrippyShell } from "./trippy-ui";

function visibilityTone(visibility: Trip["visibility"]): "neutral" | "warning" {
  return visibility === "shared" ? "warning" : "neutral";
}

export function TrippySharing({ tripId }: { tripId: string }) {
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
      <TrippyShell currentTrip={trip}>
        <TrippyPageHeading
          actions={<TrippyLinkButton href={`/trips/${tripId}`} icon={ArrowLeft} variant="secondary">Timeline</TrippyLinkButton>}
          copy="Invite readers or editors, review active collaborators, and remove access without leaving the upgraded trip workspace."
          eyebrow="Sharing"
          title={trip?.title ?? "Sharing"}
        />

        {loading ? <TrippyRequestSurface noun="sharing settings" state="loading" /> : null}
        {!loading && error && !trip ? (
          <TrippyRequestSurface error={error} noun="sharing settings" onRetry={() => void loadTrip()} state="error" />
        ) : null}
        {!loading && !error && !trip ? <TrippyRequestSurface noun="trip" state="empty" /> : null}

        {!loading && trip ? (
          trip.is_owner ? (
            <div className={styles.editorWorkspace}>
              <main>
                <TrippyDetailSection
                  actions={<TrippyBadge tone={visibilityTone(trip.visibility)}>{trip.visibility}</TrippyBadge>}
                  eyebrow="Owner controls"
                  title="Invite link"
                >
                  <div className={styles.shareBuilder}>
                    <label>
                      <span>Invite role</span>
                      <select onChange={(event) => setShareRole(event.target.value as "reader" | "editor")} value={shareRole}>
                        <option value="reader">Reader access</option>
                        <option value="editor">Editor access</option>
                      </select>
                    </label>
                    <TrippyButton disabled={submitting} icon={canNativeShare ? Share2 : Copy} onClick={shareInvite}>
                      {submitting ? "Preparing" : canNativeShare ? "Share invite" : "Copy invite"}
                    </TrippyButton>
                  </div>
                  <p className={styles.mutedCopy}>Invite links expire after 24 hours.</p>
                  {notice ? <p className={styles.formSuccess}>{notice}</p> : null}
                  {error ? <p className={styles.formError}>{error}</p> : null}
                </TrippyDetailSection>

                <TrippyDetailSection
                  actions={<TrippyButton disabled={sharingLoading} icon={RefreshCcw} onClick={() => void loadSharing()} variant="secondary">Refresh</TrippyButton>}
                  eyebrow="Access list"
                  title="Collaborators"
                >
                  {sharingLoading ? <TrippyRequestSurface noun="collaborators" state="loading" /> : null}
                  {!sharingLoading && collaborators ? (
                    <TrippyResourceList>
                      <TrippyResourceRow
                        icon={ShieldCheck}
                        meta={collaborators.owner.email}
                        title={collaborators.owner.username}
                        trailing={<TrippyBadge tone="info">owner</TrippyBadge>}
                      />
                      {collaborators.memberships.map((membership) => (
                        <TrippyResourceRow
                          icon={UserRound}
                          key={membership.id}
                          meta={membership.user.email}
                          title={membership.user.username}
                          trailing={
                            <div className={styles.shareMemberControls}>
                              <div aria-label={`Role for ${membership.user.username}`} className={styles.shareRoleSwitch} role="group">
                                <button
                                  aria-pressed={membership.role === "reader"}
                                  onClick={() => membership.role !== "reader" ? void updateMembershipRole(membership, "reader") : undefined}
                                  type="button"
                                >
                                  Reader
                                </button>
                                <button
                                  aria-pressed={membership.role === "editor"}
                                  onClick={() => membership.role !== "editor" ? void updateMembershipRole(membership, "editor") : undefined}
                                  type="button"
                                >
                                  Editor
                                </button>
                              </div>
                              <TrippyIconButton icon={Trash2} label={`Remove ${membership.user.username}`} onClick={() => setPendingRemoval(membership)} />
                            </div>
                          }
                        />
                      ))}
                    </TrippyResourceList>
                  ) : null}
                  {!sharingLoading && collaborators && !collaborators.memberships.length ? (
                    <TrippyInlineEmpty>No collaborators have joined yet.</TrippyInlineEmpty>
                  ) : null}
                </TrippyDetailSection>
              </main>
              <aside>
                <TrippyDetailSection eyebrow="Permissions" title="Access model">
                  <TrippyResourceList>
                    <TrippyResourceRow icon={ShieldCheck} meta="Can change sharing, trip details, and all timeline items." title="Owner" />
                    <TrippyResourceRow icon={UserRound} meta="Can edit trip and timeline content, but cannot manage sharing." title="Editor" />
                    <TrippyResourceRow icon={Mail} meta="Can view the itinerary without editing it." title="Reader" />
                  </TrippyResourceList>
                </TrippyDetailSection>
              </aside>
            </div>
          ) : (
            <TrippyRequestSurface backHref={`/trips/${tripId}`} noun="owner sharing controls" state="empty" />
          )
        ) : null}

        {pendingRemoval ? (
          <div aria-label={`Remove ${pendingRemoval.user.username}`} aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
            <div className={styles.v2ConfirmDialog}>
              <h2>Remove collaborator?</h2>
              <p>{pendingRemoval.user.username} will lose access to this trip immediately.</p>
              <div className={styles.headingActions}>
                <TrippyButton onClick={() => setPendingRemoval(null)} variant="secondary">Cancel</TrippyButton>
                <TrippyButton disabled={removingId === pendingRemoval.id} onClick={() => void removeMembership(pendingRemoval)} variant="danger">
                  {removingId === pendingRemoval.id ? "Removing" : "Remove"}
                </TrippyButton>
              </div>
            </div>
          </div>
        ) : null}
      </TrippyShell>
    </AuthGuard>
  );
}
