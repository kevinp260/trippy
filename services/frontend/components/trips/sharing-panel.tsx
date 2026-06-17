"use client";

import { Share2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import type { Trip, TripCollaboratorsResponse, TripMembership, TripShareLink } from "../../types";
import { SelectInput } from "../forms/field-controls";
import { FormMessage } from "../ui/form-message";
import { StatusBadge } from "../ui/status-badge";

export function SharingPanel({
  trip,
  authorizedRequest,
  onTripChange,
}: {
  trip: Trip;
  authorizedRequest: <T>(path: string, options?: RequestInit) => Promise<T>;
  onTripChange: (trip: Trip) => void;
}) {
  const [shareRole, setShareRole] = useState<"reader" | "editor">("reader");
  const [collaborators, setCollaborators] = useState<TripCollaboratorsResponse | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<TripMembership | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  async function loadSharingData() {
    setLoading(true);
    setError(null);

    try {
      const members = await authorizedRequest<TripCollaboratorsResponse>(`/trips/${trip.id}/members/`);
      setCollaborators(members);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load sharing settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSharingData();
  }, [trip.id]);

  async function refreshTrip() {
    const nextTrip = await authorizedRequest<Trip>(`/trips/${trip.id}/`);
    onTripChange(nextTrip);
  }

  async function copyLink(joinUrl: string) {
    await navigator.clipboard.writeText(joinUrl);
  }

  async function shareInvite() {
    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      const link = await authorizedRequest<TripShareLink>(`/trips/${trip.id}/share-links/`, {
        method: "POST",
        body: JSON.stringify({ role: shareRole }),
      });
      const shareLabel = shareRole === "editor" ? "editor" : "reader";
      const shareTitle = `${trip.title} on Tripline`;
      const shareText = `Join "${trip.title}" as a ${shareLabel}. This invite stays active for 24 hours.`;

      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        try {
          await navigator.share({
            title: shareTitle,
            text: shareText,
            url: link.join_url,
          });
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
      setError(submitError instanceof Error ? submitError.message : "Unable to prepare a share link.");
    } finally {
      setSubmitting(false);
    }
  }

  async function updateMembershipRole(membership: TripMembership, role: "reader" | "editor") {
    setError(null);

    try {
      const updated = await authorizedRequest<TripMembership>(
        `/trips/${trip.id}/members/${membership.id}/`,
        {
          method: "PATCH",
          body: JSON.stringify({ role }),
        },
      );
      setCollaborators((current) =>
        current
          ? {
              ...current,
              memberships: current.memberships.map((entry) =>
                entry.id === membership.id ? updated : entry,
              ),
            }
          : current,
      );
      await refreshTrip();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Unable to update this collaborator.");
    }
  }

  async function removeMembership(membership: TripMembership) {
    setError(null);
    setNotice(null);
    setRemovingId(membership.id);

    try {
      await authorizedRequest(`/trips/${trip.id}/members/${membership.id}/`, {
        method: "DELETE",
      });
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
      setError(deleteError instanceof Error ? deleteError.message : "Unable to remove this collaborator.");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="surface-card detail-panel stack-column">
      <div className="section-heading compact sharing-heading">
        <div className="sharing-heading-copy">
          <div className="sharing-heading-row">
            <h2>Sharing</h2>
            <StatusBadge tone={trip.visibility === "shared" ? "warning" : "accent"}>
              {trip.visibility}
            </StatusBadge>
          </div>
          <p>Invite readers or editors without crowding the itinerary. Links expire after 24 hours.</p>
        </div>
      </div>

      <div className="share-link-builder">
        <SelectInput
          ariaLabel="Share role"
          options={[
            { value: "reader", label: "Reader access" },
            { value: "editor", label: "Editor access" },
          ]}
          value={shareRole}
          onValueChange={(value) => setShareRole(value as "reader" | "editor")}
        />
        <button
          aria-label={`Share ${shareRole} invite`}
          className="button button-primary share-trigger-button"
          disabled={submitting}
          onClick={shareInvite}
          title={`Share ${shareRole} invite`}
          type="button"
        >
          <Share2 size={16} />
        </button>
      </div>

      {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
      {error ? <FormMessage>{error}</FormMessage> : null}

      {loading ? <p className="muted-copy">Loading sharing settings...</p> : null}

      {!loading && collaborators ? (
        <div className="stack-list sharing-members-list">
          <div className="share-owner-row">
            <div className="share-person">
              <strong>{collaborators.owner.username}</strong>
              <p>{collaborators.owner.email}</p>
            </div>
            <StatusBadge tone="accent">owner</StatusBadge>
          </div>

          {collaborators.memberships.length ? (
            collaborators.memberships.map((membership) => (
              <div className="share-member-row" key={membership.id}>
                <div className="share-person">
                  <strong>{membership.user.username}</strong>
                  <p>{membership.user.email}</p>
                </div>
                <div className="share-member-actions">
                  <div
                    aria-label={`Role for ${membership.user.username}`}
                    className="share-role-switch"
                    role="group"
                  >
                    <button
                      aria-pressed={membership.role === "reader"}
                      className={`share-role-option ${membership.role === "reader" ? "is-active" : ""}`}
                      onClick={() =>
                        membership.role !== "reader"
                          ? void updateMembershipRole(membership, "reader")
                          : undefined
                      }
                      type="button"
                    >
                      Reader
                    </button>
                    <button
                      aria-pressed={membership.role === "editor"}
                      className={`share-role-option ${membership.role === "editor" ? "is-active" : ""}`}
                      onClick={() =>
                        membership.role !== "editor"
                          ? void updateMembershipRole(membership, "editor")
                          : undefined
                      }
                      type="button"
                    >
                      Editor
                    </button>
                  </div>
                  <button
                    aria-label={`Remove ${membership.user.username}`}
                    className="button button-secondary share-remove-button"
                    onClick={() => setPendingRemoval(membership)}
                    type="button"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <p className="muted-copy">No collaborators have joined yet.</p>
          )}
        </div>
      ) : null}

      {pendingRemoval ? (
        <div
          aria-modal="true"
          className="confirm-modal-overlay"
          role="dialog"
          aria-label={`Remove ${pendingRemoval.user.username}`}
        >
          <div className="confirm-modal-card surface-card">
            <h3>Remove collaborator?</h3>
            <p>
              {pendingRemoval.user.username} will lose access to this trip immediately.
            </p>
            <div className="confirm-modal-actions">
              <button
                className="button button-secondary"
                onClick={() => setPendingRemoval(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="button button-primary"
                disabled={removingId === pendingRemoval.id}
                onClick={() => void removeMembership(pendingRemoval)}
                type="button"
              >
                {removingId === pendingRemoval.id ? "Removing..." : "Remove"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
