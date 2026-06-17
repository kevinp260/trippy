"use client";

import Link from "next/link";
import { Download, Link2, Plus, Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { SelectInput, TextInput } from "../../../../../components/forms/field-controls";
import { TimelineItemForm } from "../../../../../components/forms/timeline-item-form";
import { AuthGuard } from "../../../../../components/layout/auth-guard";
import { AppShell } from "../../../../../components/layout/app-shell";
import { useAuth } from "../../../../../components/layout/auth-provider";
import { FormMessage } from "../../../../../components/ui/form-message";
import { LoadingCard } from "../../../../../components/ui/loading-card";
import { StatusBadge } from "../../../../../components/ui/status-badge";
import { formatDateTime } from "../../../../../lib/formatters";
import type { ChecklistItem, TimelineAttachment, TimelineItem, TimelineLink } from "../../../../../types";

export default function TimelineItemDetailPage() {
  const params = useParams<{ tripId: string; itemId: string }>();
  const router = useRouter();
  const { authorizedRequest } = useAuth();
  const [item, setItem] = useState<TimelineItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [linkDraft, setLinkDraft] = useState({ label: "", url: "", link_type: "ticket" });
  const [checklistDraft, setChecklistDraft] = useState("");
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const canEdit = item ? item.trip_access_role !== "reader" : false;

  async function loadItem() {
    setLoading(true);
    setError(null);
    try {
      const response = await authorizedRequest<TimelineItem>(`/timeline-items/${params.itemId}/`);
      setItem(response);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load this timeline item.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadItem();
  }, [params.itemId]);

  useEffect(() => {
    router.prefetch(`/trips/${params.tripId}`);
  }, [params.tripId, router]);

  async function handleUpdate(payload: Record<string, string | number | null>) {
    const updated = await authorizedRequest<TimelineItem>(`/timeline-items/${params.itemId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    setItem(updated);
  }

  async function createLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await authorizedRequest<TimelineLink>(`/timeline-items/${params.itemId}/links/`, {
      method: "POST",
      body: JSON.stringify(linkDraft),
    });
    setLinkDraft({ label: "", url: "", link_type: "ticket" });
    await loadItem();
  }

  async function deleteLink(id: string) {
    await authorizedRequest(`/links/${id}/`, { method: "DELETE" });
    await loadItem();
  }

  async function createChecklistItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await authorizedRequest<ChecklistItem>(`/timeline-items/${params.itemId}/checklist/`, {
      method: "POST",
      body: JSON.stringify({ text: checklistDraft, order: item?.checklist_items.length ?? 0 }),
    });
    setChecklistDraft("");
    await loadItem();
  }

  async function toggleChecklistItem(entry: ChecklistItem) {
    await authorizedRequest<ChecklistItem>(`/checklist/${entry.id}/`, {
      method: "PATCH",
      body: JSON.stringify({ is_done: !entry.is_done }),
    });
    await loadItem();
  }

  async function deleteChecklistItem(id: string) {
    await authorizedRequest(`/checklist/${id}/`, { method: "DELETE" });
    await loadItem();
  }

  async function uploadAttachment(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("attachment_type", "ticket");
    setAttachmentError(null);

    try {
      await authorizedRequest<TimelineAttachment>(`/timeline-items/${params.itemId}/attachments/`, {
        method: "POST",
        body: formData,
      });
      await loadItem();
    } catch (uploadError) {
      setAttachmentError(uploadError instanceof Error ? uploadError.message : "Unable to upload this attachment.");
    } finally {
      event.target.value = "";
    }
  }

  async function deleteAttachment(id: string) {
    await authorizedRequest(`/attachments/${id}/`, { method: "DELETE" });
    await loadItem();
  }

  async function downloadAttachment(attachment: TimelineAttachment) {
    const response = await fetch(`/api/proxy/attachments/${attachment.id}/download/`);

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = attachment.original_filename;
    link.click();
    window.URL.revokeObjectURL(url);
  }

  return (
    <AuthGuard>
      <AppShell
        title={item?.title ?? "Timeline item"}
        subtitle="Adjust one item and keep its links, files, and prep tasks close by."
        action={
          <Link className="button button-secondary" href={`/trips/${params.tripId}`}>
            Timeline
          </Link>
        }
      >
        {loading ? <LoadingCard message="Loading timeline item..." /> : null}
        {error ? <FormMessage>{error}</FormMessage> : null}
        {!loading && item ? (
          <section className="two-column-layout">
            <div className="stack-column">
              {canEdit ? (
                <TimelineItemForm
                  item={item}
                  submitLabel="Update timeline item"
                  tripTimezone={item.trip_timezone}
                  onSubmit={handleUpdate}
                />
              ) : (
                <div className="surface-card detail-panel">
                  <div className="section-heading compact">
                    <h2>Read-only item</h2>
                    <StatusBadge tone="neutral">{item.trip_access_role}</StatusBadge>
                  </div>
                  <p className="muted-copy">
                    This trip was shared with read-only access, so item edits stay with the owner or editors.
                  </p>
                </div>
              )}
            </div>
            <aside className="stack-column detail-sidebar">
              <div className="surface-card detail-panel">
                <h2>At a glance</h2>
                <div className="badge-row">
                  <StatusBadge tone="neutral">{item.type}</StatusBadge>
                  <StatusBadge tone="accent">{item.status}</StatusBadge>
                </div>
                <p className="muted-copy">
                  {item.be_there_at ? `Be there ${formatDateTime(item.be_there_at)}` : formatDateTime(item.start_at || item.end_at)}
                </p>
              </div>

              <div className="surface-card detail-panel">
                <div className="section-heading compact">
                  <h2>Links</h2>
                  <StatusBadge tone="accent">{item.links.length}</StatusBadge>
                </div>
                {canEdit ? (
                  <form className="stack-form" onSubmit={createLink}>
                    <TextInput
                      aria-label="Link label"
                      placeholder="Label"
                      value={linkDraft.label}
                      onChange={(event) => setLinkDraft((current) => ({ ...current, label: event.target.value }))}
                    />
                    <TextInput
                      aria-label="Link URL"
                      placeholder="https://..."
                      value={linkDraft.url}
                      onChange={(event) => setLinkDraft((current) => ({ ...current, url: event.target.value }))}
                    />
                    <SelectInput
                      ariaLabel="Link type"
                      options={[
                        { value: "ticket", label: "Ticket" },
                        { value: "map", label: "Map" },
                        { value: "booking", label: "Booking" },
                        { value: "website", label: "Website" },
                        { value: "app_link", label: "App link" },
                        { value: "other", label: "Other" },
                      ]}
                      value={linkDraft.link_type}
                      onValueChange={(value) => setLinkDraft((current) => ({ ...current, link_type: value }))}
                    />
                    <button className="button button-secondary" type="submit">
                      <Plus size={16} />
                      Add link
                    </button>
                  </form>
                ) : null}
                <div className="stack-list">
                  {item.links.map((link) => (
                    <div className="list-row" key={link.id}>
                      <a href={link.url} rel="noreferrer" target="_blank">
                        <Link2 size={16} />
                        {link.label}
                      </a>
                      {canEdit ? (
                        <button className="icon-button" onClick={() => deleteLink(link.id)} type="button">
                          <Trash2 size={16} />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>

              <div className="surface-card detail-panel">
                <div className="section-heading compact">
                  <h2>Checklist</h2>
                  <StatusBadge tone="warning">{item.checklist_open_count} open</StatusBadge>
                </div>
                {canEdit ? (
                  <form className="stack-form inline-form" onSubmit={createChecklistItem}>
                    <TextInput
                      aria-label="Checklist task"
                      placeholder="Add a checklist task"
                      value={checklistDraft}
                      onChange={(event) => setChecklistDraft(event.target.value)}
                    />
                    <button className="button button-secondary" type="submit">
                      Add
                    </button>
                  </form>
                ) : null}
                <div className="stack-list">
                  {item.checklist_items.map((entry) => (
                    <div className="list-row checklist-row" key={entry.id}>
                      <label>
                        <input checked={entry.is_done} disabled={!canEdit} onChange={() => toggleChecklistItem(entry)} type="checkbox" />
                        <span className={entry.is_done ? "done-text" : ""}>{entry.text}</span>
                      </label>
                      {canEdit ? (
                        <button className="icon-button" onClick={() => deleteChecklistItem(entry.id)} type="button">
                          <Trash2 size={16} />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>

              <div className="surface-card detail-panel">
                <div className="section-heading compact">
                  <h2>Attachments</h2>
                  <StatusBadge tone="accent">{item.attachments.length}</StatusBadge>
                </div>
                {canEdit ? (
                  <label className="button button-secondary file-picker">
                    Add attachment
                    <input accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={uploadAttachment} type="file" />
                  </label>
                ) : null}
                {attachmentError ? <FormMessage>{attachmentError}</FormMessage> : null}
                <div className="stack-list">
                  {item.attachments.map((attachment) => (
                    <div className="list-row" key={attachment.id}>
                      <button className="link-button" onClick={() => downloadAttachment(attachment)} type="button">
                        <Download size={16} />
                        {attachment.original_filename}
                      </button>
                      {canEdit ? (
                        <button className="icon-button" onClick={() => deleteAttachment(attachment.id)} type="button">
                          <Trash2 size={16} />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          </section>
        ) : null}
      </AppShell>
    </AuthGuard>
  );
}
