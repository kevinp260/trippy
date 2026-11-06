"use client";

import {
  CalendarClock,
  CheckSquare,
  Download,
  FileText,
  Link2,
  MapPin,
  Pencil,
  Plus,
  Ticket,
  Trash2,
  Upload,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { SelectInput } from "../forms/field-controls";
import { ItemReminderSection } from "./item-reminder";
import { TimelineItemForm } from "../forms/timeline-item-form";
import { attachTicket } from "../forms/attach-ticket";
import { TimelinePlanForm, type TicketDraft } from "../forms/timeline-plan-form";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { buildCanonicalKnownPlaces } from "../../lib/known-places";
import { formatDateTime, formatMoney } from "../../lib/formatters";
import type {
  ChecklistItem,
  LinkType,
  TimelineAttachment,
  TimelineItem,
  TimelineLink,
  TimelinePlan,
  TimelineResponse,
  TripPlace,
} from "../../types";
import {
  ChecklistRow,
  DetailDisclosure,
  DetailSection,
  Fact,
  FactGrid,
  InlineEmpty,
  ResourceList,
  ResourceRow,
} from "./detail-components";
import styles from "./styles.module.css";
import { formatRequestError, PageHeading, RequestSurface } from "./common";
import { AtAGlance } from "./at-a-glance";
import { ConfirmDialog } from "./confirm-dialog";
import { Badge, Button, IconButton, LinkButton, Shell } from "./ui";

function bookingSectionTitle(type: TimelineItem["type"]) {
  if (["flight", "train", "bus"].includes(type)) return "Ticket and booking";
  if (type === "hotel") return "Reservation";
  if (type === "restaurant") return "Reservation";
  return "Booking details";
}

const linkTypes: Array<{ value: LinkType; label: string }> = [
  { value: "ticket", label: "Ticket" },
  { value: "booking", label: "Booking" },
  { value: "map", label: "Map" },
  { value: "website", label: "Website" },
  { value: "app_link", label: "App link" },
  { value: "other", label: "Other" },
];

function readable(value: string | null | undefined) {
  return value ? value.replaceAll("_", " ") : null;
}

function attachmentSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function TimelineEdit({ tripId, itemId }: { tripId: string; itemId: string }) {
  const router = useRouter();
  const { authorizedRequest } = useAuth();
  const [item, setItem] = useState<TimelineItem | null>(null);
  const [plan, setPlan] = useState<TimelinePlan | null>(null);
  const [timelineItems, setTimelineItems] = useState<TimelineItem[]>([]);
  const [tripPlaces, setTripPlaces] = useState<TripPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resourceError, setResourceError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [linkDraft, setLinkDraft] = useState<{ label: string; url: string; link_type: LinkType }>({
    label: "",
    url: "",
    link_type: "ticket",
  });
  const [checklistDraft, setChecklistDraft] = useState("");

  const loadItem = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [itemResponse, timelineResponse, placesResponse] = await Promise.all([
        authorizedRequest<TimelineItem>(`/timeline-items/${itemId}/`),
        authorizedRequest<TimelineResponse>(`/trips/${tripId}/timeline/`),
        authorizedRequest<TripPlace[]>(`/trips/${tripId}/places/`),
      ]);
      const planResponse = itemResponse.plan
        ? await authorizedRequest<TimelinePlan>(`/timeline-plans/${itemResponse.plan}/`)
        : null;
      setItem(itemResponse);
      setTimelineItems(timelineResponse.items);
      setTripPlaces(placesResponse);
      setPlan(planResponse);
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load this timeline item."));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, itemId, tripId]);

  useEffect(() => { void loadItem(); }, [loadItem]);

  const knownPlaces = useMemo(
    () => buildCanonicalKnownPlaces(timelineItems, { excludeItemIds: [itemId] }),
    [itemId, timelineItems],
  );
  const placeNames = useMemo(
    () => new Map(tripPlaces.map((entry) => [entry.place.id, entry.label || entry.place.name])),
    [tripPlaces],
  );
  const canEdit = plan ? plan.trip_access_role !== "reader" : item?.trip_access_role !== "reader";
  const source = plan ?? item;
  const links = plan?.links ?? item?.links ?? [];
  const attachments = plan?.attachments ?? item?.attachments ?? [];

  function placeName(placeId: string | null | undefined) {
    return placeId ? placeNames.get(placeId) ?? null : null;
  }

  // Set by the add page when the plan saved but its ticket did not attach.
  useEffect(() => {
    const notice = new URLSearchParams(window.location.search).get("notice");
    if (notice === "ticket-failed") {
      setResourceError("The item was created, but the ticket could not be attached. Add it under Attachments or Links.");
    }
  }, []);

  async function refreshResources() {
    setResourceError(null);
    await loadItem();
  }

  async function updatePlan(payload: Record<string, unknown>, extras?: { ticket: TicketDraft }) {
    if (!plan) return;
    let updated = await authorizedRequest<TimelinePlan>(`/timeline-plans/${plan.id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    if (extras && (extras.ticket.file || extras.ticket.url.trim())) {
      // Saved either way; a ticket that did not attach is said here, not by
      // failing the save.
      if (!(await attachTicket(authorizedRequest, plan.id, extras.ticket))) {
        setResourceError("Saved, but the ticket could not be attached. Add it under Attachments or Links.");
      }
      updated = await authorizedRequest<TimelinePlan>(`/timeline-plans/${plan.id}/`);
      await loadItem();
    }
    setPlan(updated);
    setItem(updated.timeline_items.find((entry) => entry.id === itemId) ?? updated.timeline_items[0] ?? null);
    setTripPlaces(await authorizedRequest<TripPlace[]>(`/trips/${tripId}/places/`));
    setSaved(true);
    setEditing(false);
  }

  async function updateItem(payload: Record<string, unknown>) {
    const updated = await authorizedRequest<TimelineItem>(`/timeline-items/${itemId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    setItem(updated);
    setTripPlaces(await authorizedRequest<TripPlace[]>(`/trips/${tripId}/places/`));
    setSaved(true);
    setEditing(false);
  }

  async function updateOccurrenceStatus(targetId: string, status: TimelineItem["status"]) {
    const updated = await authorizedRequest<TimelineItem>(`/timeline-items/${targetId}/`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    if (updated.plan) {
      const refreshedPlan = await authorizedRequest<TimelinePlan>(`/timeline-plans/${updated.plan}/`);
      const refreshedItemsById = new Map(refreshedPlan.timeline_items.map((entry) => [entry.id, entry]));
      setPlan(refreshedPlan);
      setTimelineItems((current) => current.map((entry) => refreshedItemsById.get(entry.id) ?? entry));
      setItem(refreshedItemsById.get(itemId) ?? refreshedPlan.timeline_items[0] ?? updated);
      return;
    }
    setTimelineItems((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
    setPlan((current) => current ? {
      ...current,
      timeline_items: current.timeline_items.map((entry) => entry.id === updated.id ? updated : entry),
    } : current);
    if (updated.id === itemId) setItem(updated);
  }

  async function createLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item) return;
    setResourceError(null);
    try {
      const ownerPath = plan ? `timeline-plans/${plan.id}` : `timeline-items/${item.id}`;
      await authorizedRequest<TimelineLink>(`/${ownerPath}/links/`, {
        method: "POST",
        body: JSON.stringify(linkDraft),
      });
      setLinkDraft({ label: "", url: "", link_type: "ticket" });
      await refreshResources();
    } catch (linkError) {
      setResourceError(formatRequestError(linkError, "Unable to add this link."));
    }
  }

  async function deleteLink(id: string) {
    setResourceError(null);
    try {
      await authorizedRequest(`/links/${id}/`, { method: "DELETE" });
      await refreshResources();
    } catch (linkError) {
      setResourceError(formatRequestError(linkError, "Unable to remove this link."));
    }
  }

  async function createChecklistItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item || !checklistDraft.trim()) return;
    setResourceError(null);
    try {
      await authorizedRequest<ChecklistItem>(`/timeline-items/${item.id}/checklist/`, {
        method: "POST",
        body: JSON.stringify({ text: checklistDraft.trim(), order: item.checklist_items.length }),
      });
      setChecklistDraft("");
      await refreshResources();
    } catch (checklistError) {
      setResourceError(formatRequestError(checklistError, "Unable to add this checklist item."));
    }
  }

  async function toggleChecklistItem(entry: ChecklistItem) {
    await authorizedRequest<ChecklistItem>(`/checklist/${entry.id}/`, {
      method: "PATCH",
      body: JSON.stringify({ is_done: !entry.is_done }),
    });
    await refreshResources();
  }

  async function deleteChecklistItem(id: string) {
    await authorizedRequest(`/checklist/${id}/`, { method: "DELETE" });
    await refreshResources();
  }

  async function uploadAttachment(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !item) return;
    const formData = new FormData();
    formData.append("file", file);
    formData.append("attachment_type", "ticket");
    setResourceError(null);
    try {
      const ownerPath = plan ? `timeline-plans/${plan.id}` : `timeline-items/${item.id}`;
      await authorizedRequest<TimelineAttachment>(`/${ownerPath}/attachments/`, {
        method: "POST",
        body: formData,
      });
      await refreshResources();
    } catch (uploadError) {
      setResourceError(formatRequestError(uploadError, "Unable to upload this attachment."));
    } finally {
      event.target.value = "";
    }
  }

  async function deleteAttachment(id: string) {
    await authorizedRequest(`/attachments/${id}/`, { method: "DELETE" });
    await refreshResources();
  }

  async function deleteItem() {
    setDeleting(true);
    try {
      await authorizedRequest(plan ? `/timeline-plans/${plan.id}/` : `/timeline-items/${itemId}/`, { method: "DELETE" });
      router.replace(`/trips/${tripId}`);
    } catch (deleteError) {
      setError(formatRequestError(deleteError, "Unable to delete this timeline item."));
      setDeleting(false);
      setDeleteOpen(false);
    }
  }

  const locationName = source
    ? placeName(source.place) || source.location_name || source.address
    : null;
  const originName = source
    ? placeName(source.origin_place) || source.origin_name
    : null;
  const destinationName = source
    ? placeName(source.destination_place) || source.destination_name
    : null;
  const money = source ? formatMoney(source.cost_amount, source.cost_currency) : null;
  const primaryTicketLink = item?.primary_ticket_url || links.find((link) => link.link_type === "ticket")?.url || null;
  const coordinateValue = source?.latitude && source.longitude
    ? `${source.latitude}, ${source.longitude}`
    : null;

  return (
    <AuthGuard>
      <Shell busy={loading} currentTrip={item ? { id: tripId, title: item.trip_title } : null}>
        <PageHeading
          pageActions={canEdit && item ? [{
            id: "edit",
            label: editing ? "View details" : "Edit item",
            icon: editing ? FileText : Pencil,
            onClick: () => setEditing((current) => !current),
            variant: editing ? "secondary" : "primary",
            primary: true,
          }] : undefined}
          eyebrow="Timeline item"
          title={plan?.display_title ?? item?.display_title ?? "Item details"}
        />
        {!loading && error ? <RequestSurface error={error} noun="timeline item" onRetry={() => void loadItem()} state="error" /> : null}

        {!loading && !error && item && source ? (
          editing && canEdit ? (
            <div className={styles.editorWorkspace}>
              <main>
                <DetailSection eyebrow="Timeline editor" title={plan ? "Booking plan" : "Item details"}>
                  <div className={styles.trippyFormBridge}>
                    {plan ? (
                      <TimelinePlanForm
                        embedded
                        footerAction={<Button icon={Trash2} onClick={() => setDeleteOpen(true)} type="button" variant="danger">Delete</Button>}
                        knownPlaces={knownPlaces}
                        onOccurrenceStatusChange={updateOccurrenceStatus}
                        onSubmit={updatePlan}
                        plan={plan}
                        submitLabel="Save changes"
                        tripId={tripId}
                        tripPlaces={tripPlaces}
                        tripTimezone={plan.trip_timezone}
                      />
                    ) : (
                      <TimelineItemForm
                        embedded
                        item={item}
                        knownPlaces={knownPlaces}
                        onSubmit={updateItem}
                        submitLabel="Save changes"
                        tripPlaces={tripPlaces}
                        tripTimezone={item.trip_timezone}
                      />
                    )}
                  </div>
                </DetailSection>
              </main>
              <aside>
                <DetailSection eyebrow="Editing" title="Record context">
                    <ResourceList>
                      <ResourceRow icon={FileText} meta={readable(source.type)} title="Item type" />
                      <ResourceRow icon={CheckSquare} meta={readable(item.status)} title="Current status" />
                      <ResourceRow icon={MapPin} meta={locationName || [originName, destinationName].filter(Boolean).join(" to ") || "Not set"} title="Location" />
                    </ResourceList>
                </DetailSection>
              </aside>
            </div>
          ) : (
            <div className={styles.itemDetailPage}>
              {saved ? <p className={styles.editorSaved}>Changes saved.</p> : null}
              {resourceError ? <p className={styles.formError}>{resourceError}</p> : null}
              <div className={styles.itemDetailLayout}>
                <main className={styles.itemDetailMain}>
                  <AtAGlance
                    canRemind
                    item={item}
                    placeName={placeName}
                    plan={plan}
                    ticketUrl={primaryTicketLink}
                  />

                  {/* What the booking costs and who it is with. Times, places and
                      the reference are on the card above and not repeated here. */}
                  {source.provider_name || money || source.payment_status !== "unknown" || source.description ? (
                    <DetailSection eyebrow="Access" title={bookingSectionTitle(item.type)}>
                      <FactGrid>
                        {source.provider_name ? <Fact label="Provider" value={source.provider_name} /> : null}
                        {money ? <Fact label="Cost" value={money} /> : null}
                        {source.payment_status !== "unknown" ? <Fact label="Payment" value={readable(source.payment_status)} /> : null}
                        {source.description ? <Fact label="Notes" value={source.description} wide /> : null}
                      </FactGrid>
                    </DetailSection>
                  ) : null}

                  <div id="reminder">
                    <ItemReminderSection item={item} />
                  </div>

                  <DetailSection
                    actions={<Badge tone={item.checklist_open_count ? "warning" : "neutral"}>{item.checklist_open_count} open</Badge>}
                    eyebrow="Preparation"
                    title="Checklist"
                  >
                    {item.checklist_items.length ? item.checklist_items.map((entry) => (
                      <ChecklistRow
                        checked={entry.is_done}
                        disabled={!canEdit}
                        key={entry.id}
                        onChange={() => void toggleChecklistItem(entry)}
                        trailing={canEdit ? <IconButton label={`Delete ${entry.text}`} icon={Trash2} onClick={() => void deleteChecklistItem(entry.id)} /> : null}
                      >
                        {entry.text}
                      </ChecklistRow>
                    )) : <InlineEmpty>No checklist tasks yet.</InlineEmpty>}
                    {canEdit ? (
                      <form className={`${styles.detailComposer} ${styles.detailComposerCompact}`} onSubmit={createChecklistItem}>
                        <input aria-label="Checklist task" onChange={(event) => setChecklistDraft(event.target.value)} placeholder="Add a task" required value={checklistDraft} />
                        <Button icon={Plus} type="submit" variant="secondary">Add task</Button>
                      </form>
                    ) : null}
                  </DetailSection>
                  <DetailSection
                    actions={<Badge>{links.length}</Badge>}
                    eyebrow="Access"
                    title="Links"
                  >
                    {links.length ? (
                      <ResourceList>
                        {links.map((link) => (
                          <ResourceRow
                            href={link.url}
                            icon={link.link_type === "ticket" ? Ticket : Link2}
                            key={link.id}
                            meta={readable(link.link_type)}
                            title={link.label}
                            trailing={canEdit ? <IconButton label={`Delete ${link.label}`} icon={Trash2} onClick={() => void deleteLink(link.id)} /> : null}
                          />
                        ))}
                      </ResourceList>
                    ) : <InlineEmpty>No links have been added.</InlineEmpty>}
                    {canEdit ? (
                      <form className={styles.detailComposer} onSubmit={createLink}>
                        <input aria-label="Link label" onChange={(event) => setLinkDraft((current) => ({ ...current, label: event.target.value }))} placeholder="Label" required value={linkDraft.label} />
                        <input aria-label="Link URL" onChange={(event) => setLinkDraft((current) => ({ ...current, url: event.target.value }))} placeholder="https://..." required type="url" value={linkDraft.url} />
                        <SelectInput
                          ariaLabel="Link type"
                          options={linkTypes}
                          value={linkDraft.link_type}
                          onValueChange={(value) => setLinkDraft((current) => ({ ...current, link_type: value as LinkType }))}
                        />
                        <Button icon={Plus} type="submit" variant="secondary">Add link</Button>
                      </form>
                    ) : null}
                  </DetailSection>

                </main>

                <aside className={styles.itemDetailAside}>
                  <DetailSection actions={<Badge>{attachments.length}</Badge>} eyebrow="Documents" title="Attachments">
                    {attachments.length ? (
                      <ResourceList>
                        {attachments.map((attachment) => (
                          <ResourceRow
                            icon={Download}
                            key={attachment.id}
                            meta={`${readable(attachment.attachment_type)} · ${attachmentSize(attachment.size_bytes)}`}
                            onOpen={() => window.open(`/api/proxy/attachments/${attachment.id}/download/?inline=true`, "_blank", "noopener,noreferrer")}
                            title={attachment.original_filename}
                            trailing={canEdit ? <IconButton label={`Delete ${attachment.original_filename}`} icon={Trash2} onClick={() => void deleteAttachment(attachment.id)} /> : null}
                          />
                        ))}
                      </ResourceList>
                    ) : <InlineEmpty>No attachments have been uploaded.</InlineEmpty>}
                    {canEdit ? (
                      <label className={styles.detailUpload}>
                        <Upload aria-hidden="true" size={16} />
                        Add attachment
                        <input accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={uploadAttachment} type="file" />
                      </label>
                    ) : null}
                  </DetailSection>

                  <DetailDisclosure
                    summary={[
                      "Last updated",
                      plan?.timeline_items.length ? "generated moments" : null,
                      "time zone and map data",
                    ].filter(Boolean).join(", ")}
                    title="Details"
                  >
                    <ResourceList>
                      <ResourceRow icon={CalendarClock} meta={formatDateTime(source.updated_at)} title="Last updated" />
                    </ResourceList>
                    {plan?.timeline_items.length ? (
                      <>
                        <h3>Generated moments</h3>
                        <div className={styles.occurrenceList}>
                          {plan.timeline_items.map((occurrence) => (
                            <div className={`${styles.occurrenceRow} ${occurrence.id === item.id ? styles.occurrenceCurrent : ""}`} key={occurrence.id}>
                              <span><strong>{occurrence.display_title}</strong><small>{formatDateTime(occurrence.be_there_at || occurrence.start_at || occurrence.end_at)}</small></span>
                              {canEdit ? (
                                <button
                                  onClick={() => void updateOccurrenceStatus(occurrence.id, occurrence.status === "completed" ? "planned" : "completed")}
                                  type="button"
                                >
                                  {occurrence.status === "completed" ? "Completed" : "Mark done"}
                                </button>
                              ) : <Badge>{readable(occurrence.status)}</Badge>}
                            </div>
                          ))}
                        </div>
                      </>
                    ) : null}
                    <h3>Map and time data</h3>
                    <FactGrid>
                      <Fact label="Timezone" value={source.timezone || item.trip_timezone} />
                      <Fact label="Manual order" value={String(source.manual_order)} />
                      {item.placement_note ? <Fact label="Timeline placement" value={item.placement_note} wide /> : null}
                      {coordinateValue ? <Fact label="Coordinates" value={coordinateValue} /> : null}
                      {source.maps_url ? <Fact label="Map URL" value={source.maps_url} wide /> : null}
                    </FactGrid>
                  </DetailDisclosure>

                  {canEdit ? (
                    <Button icon={Trash2} onClick={() => setDeleteOpen(true)} variant="danger">Delete item</Button>
                  ) : null}
                </aside>
              </div>
            </div>
          )
        ) : null}

        {deleteOpen ? (
          <ConfirmDialog
            body={plan
              ? "Every timeline moment generated by this plan will be removed."
              : "This timeline item will be removed."}
            busy={deleting}
            busyLabel="Deleting"
            confirmIcon={Trash2}
            confirmLabel="Delete"
            onCancel={() => setDeleteOpen(false)}
            onConfirm={() => void deleteItem()}
            title="Delete this item?"
          />
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
