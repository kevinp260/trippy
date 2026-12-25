"use client";

import {
  CalendarClock,
  Download,
  FileText,
  Link2,
  Pencil,
  Plus,
  Ticket,
  Trash2,
  Upload,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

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
import styles from "./item-page.module.css";
import { formatRequestError, RequestSurface } from "./common";
import { AtAGlance } from "./at-a-glance";
import {
  Badge, Button, CheckLine, Columns, Composer, ConfirmDialog, Disclosure, Fact, Facts, FileButton, FormMessage, IconButton, Line, Lines, Narrow, Note, Section, SelectInput, TextInput,
} from "../kit";
import { Shell } from "../layout/shell";
import { PageHeading } from "../layout/page-heading";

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
            label: editing ? "View details" : "Edit",
            icon: editing ? FileText : Pencil,
            onClick: () => setEditing((current) => !current),
            weight: editing ? "shown" as const : "primary" as const,
          }] : undefined}
          title={plan?.display_title ?? item?.display_title ?? "Item details"}
        />
        {!loading && error ? <RequestSurface error={error} noun="timeline item" onRetry={() => void loadItem()} state="error" /> : null}

        {!loading && !error && item && source ? (
          editing && canEdit ? (
            <Narrow>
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
            </Narrow>
          ) : (
            <Columns
              aside={(
                <>
                  <Section title="Attachments">
                    {attachments.length ? (
                      <Lines>
                        {attachments.map((attachment) => (
                          <Line
                            icon={Download}
                            key={attachment.id}
                            meta={`${readable(attachment.attachment_type)} · ${attachmentSize(attachment.size_bytes)}`}
                            onOpen={() => window.open(`/api/proxy/attachments/${attachment.id}/download/?inline=true`, "_blank", "noopener,noreferrer")}
                            title={attachment.original_filename}
                            trailing={canEdit ? <IconButton label={`Delete ${attachment.original_filename}`} icon={Trash2} onClick={() => void deleteAttachment(attachment.id)} /> : null}
                          />
                        ))}
                      </Lines>
                    ) : <Note>No attachments have been uploaded.</Note>}
                    {canEdit ? (
                      <FileButton accept=".pdf,.png,.jpg,.jpeg,.webp" icon={Upload} onChange={uploadAttachment} wide>Add a file</FileButton>
                    ) : null}
                  </Section>

                  <Disclosure
                    summary={[
                      "Last updated",
                      plan?.timeline_items.length ? "moments" : null,
                      "time zone and map data",
                    ].filter(Boolean).join(", ")}
                    title="Details"
                  >
                    <Lines>
                      <Line icon={CalendarClock} meta={formatDateTime(source.updated_at)} title="Last updated" />
                    </Lines>
                    {plan?.timeline_items.length ? (
                      <>
                        <h3 className={styles.subheading}>Moments made from this plan</h3>
                        <Lines>
                          {plan.timeline_items.map((occurrence) => (
                            <Line
                              key={occurrence.id}
                              meta={formatDateTime(occurrence.be_there_at || occurrence.start_at || occurrence.end_at)}
                              title={occurrence.display_title}
                              trailing={canEdit ? (
                                <Button compact onClick={() => void updateOccurrenceStatus(occurrence.id, occurrence.status === "completed" ? "planned" : "completed")} variant="secondary">
                                  {occurrence.status === "completed" ? "Undo done" : "Mark done"}
                                </Button>
                              ) : <Badge>{readable(occurrence.status)}</Badge>}
                            />
                          ))}
                        </Lines>
                      </>
                    ) : null}
                    <h3 className={styles.subheading}>Map and time data</h3>
                    <Facts>
                      <Fact label="Timezone" value={source.timezone || item.trip_timezone} />
                      <Fact label="Manual order" value={String(source.manual_order)} />
                      {item.placement_note ? <Fact label="Timeline placement" value={item.placement_note} wide /> : null}
                      {coordinateValue ? <Fact label="Coordinates" value={coordinateValue} /> : null}
                      {source.maps_url ? <Fact label="Map URL" value={source.maps_url} wide /> : null}
                    </Facts>
                  </Disclosure>

                  {canEdit ? (
                    <Button icon={Trash2} onClick={() => setDeleteOpen(true)} variant="danger" wide>Delete item</Button>
                  ) : null}
                </>
              )}
            >
              {saved ? <FormMessage tone="success">Changes saved.</FormMessage> : null}
              {resourceError ? <FormMessage>{resourceError}</FormMessage> : null}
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
                    <Section title={bookingSectionTitle(item.type)}>
                      <Facts>
                        {source.provider_name ? <Fact label="Provider" value={source.provider_name} /> : null}
                        {money ? <Fact label="Cost" value={money} /> : null}
                        {source.payment_status !== "unknown" ? <Fact label="Payment" value={readable(source.payment_status)} /> : null}
                        {source.description ? <Fact label="Notes" value={source.description} wide /> : null}
                      </Facts>
                    </Section>
                  ) : null}

                  <div id="reminder">
                    <ItemReminderSection item={item} />
                  </div>

                  <Section
                    note={item.checklist_open_count ? `${item.checklist_open_count} to do` : undefined}
                    title="Checklist"
                  >
                    {item.checklist_items.length ? item.checklist_items.map((entry) => (
                      <CheckLine
                        checked={entry.is_done}
                        disabled={!canEdit}
                        key={entry.id}
                        onChange={() => void toggleChecklistItem(entry)}
                        trailing={canEdit ? <IconButton label={`Delete ${entry.text}`} icon={Trash2} onClick={() => void deleteChecklistItem(entry.id)} /> : null}
                      >
                        {entry.text}
                      </CheckLine>
                    )) : <Note>No checklist tasks yet.</Note>}
                    {canEdit ? (
                      <Composer onSubmit={createChecklistItem}>
                        <TextInput aria-label="Checklist task" onChange={(event) => setChecklistDraft(event.target.value)} placeholder="Add a task" required value={checklistDraft} />
                        <Button icon={Plus} type="submit" variant="secondary">Add task</Button>
                      </Composer>
                    ) : null}
                  </Section>
                  <Section
                    title="Links"
                  >
                    {links.length ? (
                      <Lines>
                        {links.map((link) => (
                          <Line
                            href={link.url}
                            icon={link.link_type === "ticket" ? Ticket : Link2}
                            key={link.id}
                            meta={readable(link.link_type)}
                            title={link.label}
                            trailing={canEdit ? <IconButton label={`Delete ${link.label}`} icon={Trash2} onClick={() => void deleteLink(link.id)} /> : null}
                          />
                        ))}
                      </Lines>
                    ) : <Note>No links have been added.</Note>}
                    {canEdit ? (
                      <Composer onSubmit={createLink}>
                        <TextInput aria-label="Link label" onChange={(event) => setLinkDraft((current) => ({ ...current, label: event.target.value }))} placeholder="Label" required value={linkDraft.label} />
                        <TextInput aria-label="Link URL" onChange={(event) => setLinkDraft((current) => ({ ...current, url: event.target.value }))} placeholder="https://..." required type="url" value={linkDraft.url} />
                        <SelectInput
                          ariaLabel="Link type"
                          options={linkTypes}
                          value={linkDraft.link_type}
                          onValueChange={(value) => setLinkDraft((current) => ({ ...current, link_type: value as LinkType }))}
                        />
                        <Button icon={Plus} type="submit" variant="secondary">Add link</Button>
                      </Composer>
                    ) : null}
                  </Section>
            </Columns>
          )
        ) : null}

        {deleteOpen ? (
          <ConfirmDialog
            body={plan
              ? "All of it comes off the plan, for everyone on the trip."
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
