"use client";

import { BellRing, CreditCard, FileText, Link2, ListChecks, Paperclip, Pencil, Plus, Ticket, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { buildCanonicalKnownPlaces } from "../../lib/known-places";
import { formatMoney } from "../../lib/formatters";
import type { ChecklistItem, LinkType, TimelineAttachment, TimelineItem, TimelineLink, TimelinePlan, TripPlace } from "../../types";
import { attachTicket } from "../forms/attach-ticket";
import { TimelineItemForm } from "../forms/timeline-item-form";
import { PlanForm } from "../forms/plan-form";
import { startDraft, type TicketDraft } from "../forms/plan-values";
import {
  ActionTile, Button, CheckLine, Composer, ConfirmDialog, FileButton, FormMessage, IconButton, Line, Lines, Note, SelectInput, Sheet, TextInput, TypeTile, useToast,
} from "../kit";
import { useAuth } from "../layout/auth-provider";
import { AtAGlance } from "./at-a-glance";
import { formatRequestError, RequestSurface } from "./common";
import { ItemReminderSection } from "./item-reminder";
import styles from "./item-sheet.module.css";

/** Ties the save button in the foot to the form above it. */
const FORM = "edit-plan";
const FILE_TYPES = ".pdf,.png,.jpg,.jpeg,.webp";

const linkTypes: Array<{ value: LinkType; label: string }> = [
  { value: "ticket", label: "Ticket" },
  { value: "booking", label: "Booking" },
  { value: "map", label: "Map" },
  { value: "website", label: "Website" },
  { value: "app_link", label: "App link" },
  { value: "other", label: "Other" },
];

const paymentWords = { unknown: null, unpaid: "Unpaid", partial: "Part paid", paid: "Paid" } as const;

function readable(value: string) {
  const words = value.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function attachmentSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

const count = (value: number, one: string) => `${value} ${value === 1 ? one : `${one}s`}`;

type Step = "main" | "checklist" | "files" | "reminder" | "edit";

const stepTitles: Record<Exclude<Step, "main">, string> = {
  checklist: "Checklist",
  files: "Links and files",
  reminder: "Remind me",
  edit: "Edit",
};

/**
 * One thing on the plan, over the plan: its times, reference and ticket first,
 * the rest a step further in. Opens at once with what the trip already knows
 * and fills in from the server.
 */
export function ItemSheet({
  tripId, itemId, items, tripPlaces, notice, onChanged, onClose,
}: {
  tripId: string;
  itemId: string;
  items: TimelineItem[];
  tripPlaces: TripPlace[];
  /** `ticket-failed`: the item was saved a moment ago, its ticket was not. */
  notice?: string | null;
  /** Something about the item changed, so the plan behind it is out of date. */
  onChanged: () => void | Promise<void>;
  onClose: () => void;
}) {
  const { authorizedRequest } = useAuth();
  const toast = useToast();
  const known = useMemo(() => items.find((entry) => entry.id === itemId) ?? null, [itemId, items]);
  const [item, setItem] = useState<TimelineItem | null>(known);
  const [plan, setPlan] = useState<TimelinePlan | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(
    notice === "ticket-failed" ? "Saved, but the ticket could not be attached. Add it again here." : null,
  );
  const [step, setStep] = useState<Step>("main");
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [checklistDraft, setChecklistDraft] = useState("");
  const [linkDraft, setLinkDraft] = useState<{ label: string; url: string; link_type: LinkType }>({ label: "", url: "", link_type: "ticket" });

  const load = useCallback(async () => {
    setError(null);
    try {
      const fresh = await authorizedRequest<TimelineItem>(`/timeline-items/${itemId}/`);
      setPlan(fresh.plan ? await authorizedRequest<TimelinePlan>(`/timeline-plans/${fresh.plan}/`) : null);
      setItem(fresh);
      setLoaded(true);
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load this item."));
    }
  }, [authorizedRequest, itemId]);

  useEffect(() => { void load(); }, [load]);

  const knownPlaces = useMemo(() => buildCanonicalKnownPlaces(items, { excludeItemIds: [itemId] }), [itemId, items]);
  const placeNames = useMemo(() => new Map(tripPlaces.map((entry) => [entry.place.id, entry.label || entry.place.name])), [tripPlaces]);
  const placeName = (placeId: string | null | undefined) => (placeId ? placeNames.get(placeId) ?? null : null);

  const source = plan ?? item;
  const canEdit = (plan?.trip_access_role ?? item?.trip_access_role) !== "reader" && loaded;
  const links = plan?.links ?? (item ? [...item.links, ...item.plan_links] : []);
  const attachments = plan?.attachments ?? (item ? [...item.attachments, ...item.plan_attachments] : []);
  const ownerPath = plan ? `/timeline-plans/${plan.id}` : `/timeline-items/${itemId}`;

  /** Does one thing, then shows how the item and the plan behind it stand. */
  async function change(act: () => Promise<unknown>, fallback: string) {
    setProblem(null);
    setBusy(true);
    try {
      await act();
      await Promise.all([load(), onChanged()]);
      return true;
    } catch (changeError) {
      setProblem(formatRequestError(changeError, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function savePlan(payload: Record<string, unknown>, extras?: { ticket: TicketDraft }) {
    if (!plan) return;
    await authorizedRequest<TimelinePlan>(`/timeline-plans/${plan.id}/`, { method: "PATCH", body: JSON.stringify(payload) });
    // Saved either way; a ticket that did not attach is said here, not by
    // failing the save.
    const attached = !extras || !(extras.ticket.file || extras.ticket.url.trim()) || await attachTicket(authorizedRequest, plan.id, extras.ticket);
    await afterSave();
    if (!attached) setProblem("Saved, but the ticket could not be attached. Add it again here.");
  }

  async function saveItem(payload: Record<string, unknown>) {
    await authorizedRequest<TimelineItem>(`/timeline-items/${itemId}/`, { method: "PATCH", body: JSON.stringify(payload) });
    await afterSave();
  }

  async function afterSave() {
    await Promise.all([load(), onChanged()]);
    setProblem(null);
    setStep("main");
    toast("Saved");
  }

  async function updateOccurrenceStatus(targetId: string, status: TimelineItem["status"]) {
    await authorizedRequest<TimelineItem>(`/timeline-items/${targetId}/`, { method: "PATCH", body: JSON.stringify({ status }) });
    await Promise.all([load(), onChanged()]);
  }

  function uploadFile(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("attachment_type", "ticket");
    void change(() => authorizedRequest<TimelineAttachment>(`${ownerPath}/attachments/`, { method: "POST", body: formData }), "Unable to upload this file.")
      .then((done) => { if (done) toast("Ticket added"); });
  }

  async function addLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const done = await change(() => authorizedRequest<TimelineLink>(`${ownerPath}/links/`, { method: "POST", body: JSON.stringify(linkDraft) }), "Unable to add this link.");
    if (done) setLinkDraft({ label: "", url: "", link_type: "ticket" });
  }

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = checklistDraft.trim();
    if (!text || !item) return;
    const done = await change(() => authorizedRequest<ChecklistItem>(`/timeline-items/${itemId}/checklist/`, {
      method: "POST",
      body: JSON.stringify({ text, order: item.checklist_items.length }),
    }), "Unable to add this task.");
    if (done) setChecklistDraft("");
  }

  async function deleteItem() {
    const gone = await (async () => {
      setBusy(true);
      try {
        await authorizedRequest(plan ? `/timeline-plans/${plan.id}/` : `/timeline-items/${itemId}/`, { method: "DELETE" });
        return true;
      } catch (deleteError) {
        setProblem(formatRequestError(deleteError, "Unable to delete this."));
        return false;
      } finally {
        setBusy(false);
        setDeleteOpen(false);
      }
    })();
    if (!gone) return;
    onClose();
    toast("Deleted");
    await onChanged();
  }

  const name = plan?.display_title ?? item?.display_title ?? "On the plan";
  const ticketUrl = item?.primary_ticket_url || links.find((link) => link.link_type === "ticket")?.url || null;
  const hasTicket = Boolean(ticketUrl || item?.primary_ticket_attachment);
  const booking = source ? [formatMoney(source.cost_amount, source.cost_currency), paymentWords[source.payment_status], source.provider_name].filter(Boolean).join(" · ") : "";
  const tasks = item?.checklist_items ?? [];

  function body() {
    if (error && !item) return <RequestSurface action={<Button onClick={() => void load()} variant="secondary">Try again</Button>} error={error} noun="this" state="error" />;
    if (!item || !source) return null;

    if (step === "checklist") {
      return (
        <>
          {tasks.length ? (
            <Lines>
              {tasks.map((task) => (
                <CheckLine
                  checked={task.is_done}
                  disabled={!canEdit || busy}
                  key={task.id}
                  onChange={() => void change(() => authorizedRequest(`/checklist/${task.id}/`, { method: "PATCH", body: JSON.stringify({ is_done: !task.is_done }) }), "Unable to update this task.")}
                  trailing={canEdit ? (
                    <IconButton icon={Trash2} label={`Delete ${task.text}`} onClick={() => void change(() => authorizedRequest(`/checklist/${task.id}/`, { method: "DELETE" }), "Unable to delete this task.")} />
                  ) : null}
                >
                  {task.text}
                </CheckLine>
              ))}
            </Lines>
          ) : <Note>Nothing to do for this yet.</Note>}
          {canEdit ? (
            <Composer onSubmit={addTask}>
              <TextInput aria-label="Checklist task" onChange={(event) => setChecklistDraft(event.target.value)} placeholder="Add a task" required value={checklistDraft} />
              <Button disabled={busy} icon={Plus} type="submit" variant="secondary">Add</Button>
            </Composer>
          ) : null}
        </>
      );
    }

    if (step === "files") {
      return (
        <>
          {attachments.length || links.length ? (
            <Lines>
              {attachments.map((file) => (
                <Line
                  href={`/api/proxy/attachments/${file.id}/download/?inline=true`}
                  icon={file.attachment_type === "ticket" ? Ticket : FileText}
                  key={file.id}
                  meta={`${readable(file.attachment_type)} · ${attachmentSize(file.size_bytes)}`}
                  title={file.original_filename}
                  trailing={canEdit ? (
                    <IconButton icon={Trash2} label={`Delete ${file.original_filename}`} onClick={() => void change(() => authorizedRequest(`/attachments/${file.id}/`, { method: "DELETE" }), "Unable to delete this file.")} />
                  ) : null}
                />
              ))}
              {links.map((link) => (
                <Line
                  href={link.url}
                  icon={link.link_type === "ticket" ? Ticket : Link2}
                  key={link.id}
                  meta={readable(link.link_type)}
                  title={link.label}
                  trailing={canEdit ? (
                    <IconButton icon={Trash2} label={`Delete ${link.label}`} onClick={() => void change(() => authorizedRequest(`/links/${link.id}/`, { method: "DELETE" }), "Unable to remove this link.")} />
                  ) : null}
                />
              ))}
            </Lines>
          ) : <Note>No links or files yet.</Note>}
          {canEdit ? (
            <>
              <FileButton
                accept={FILE_TYPES}
                disabled={busy}
                icon={Upload}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) uploadFile(file);
                }}
                wide
              >
                Add a file
              </FileButton>
              <Composer onSubmit={addLink}>
                <TextInput aria-label="Link name" onChange={(event) => setLinkDraft((current) => ({ ...current, label: event.target.value }))} placeholder="Link name" required value={linkDraft.label} />
                <TextInput aria-label="Link address" onChange={(event) => setLinkDraft((current) => ({ ...current, url: event.target.value }))} placeholder="https://..." required type="url" value={linkDraft.url} />
                <SelectInput
                  ariaLabel="What the link is"
                  onValueChange={(value) => setLinkDraft((current) => ({ ...current, link_type: value as LinkType }))}
                  options={linkTypes}
                  value={linkDraft.link_type}
                />
                <Button disabled={busy} icon={Plus} type="submit" variant="secondary">Add link</Button>
              </Composer>
            </>
          ) : null}
        </>
      );
    }

    if (step === "reminder") return <ItemReminderSection item={item} />;

    if (step === "edit") {
      const remove = <Button icon={Trash2} onClick={() => setDeleteOpen(true)} variant="danger">Delete</Button>;
      return plan ? (
        <PlanForm
          id={FORM}
          onBusyChange={setBusy}
          onOccurrenceStatusChange={updateOccurrenceStatus}
          onSubmit={savePlan}
          plan={plan}
          start={startDraft({ plan, tripPlaces })}
          tripId={tripId}
          tripPlaces={tripPlaces}
          tripTimezone={plan.trip_timezone}
        >
          <div>{remove}</div>
        </PlanForm>
      ) : (
        <>
          <TimelineItemForm embedded item={item} knownPlaces={knownPlaces} onSubmit={saveItem} submitLabel="Save" tripPlaces={tripPlaces} tripTimezone={item.trip_timezone} />
          {remove}
        </>
      );
    }

    const openTasks = tasks.filter((task) => !task.is_done).length;
    const attached = [attachments.length ? count(attachments.length, "file") : null, links.length ? count(links.length, "link") : null].filter(Boolean).join(", ");
    return (
      <>
        <AtAGlance
          actions={(
            <>
              {!hasTicket && canEdit ? <ActionTile accept={FILE_TYPES} disabled={busy} icon={Paperclip} onFile={uploadFile}>Add ticket</ActionTile> : null}
              <ActionTile icon={BellRing} onPress={() => setStep("reminder")}>Remind me</ActionTile>
            </>
          )}
          item={item}
          placeName={placeName}
          plan={plan}
          ticketUrl={ticketUrl}
        />
        {source.description ? <p className={styles.notes}>{source.description}</p> : null}
        <Lines>
          <Line deeper icon={ListChecks} meta={openTasks ? `${openTasks} to do` : tasks.length ? "All done" : "Nothing yet"} onOpen={() => setStep("checklist")} title="Checklist" />
          <Line deeper icon={Link2} meta={attached || "None yet"} onOpen={() => setStep("files")} title="Links and files" />
          {booking ? <Line icon={CreditCard} meta={booking} title="Booking" /> : null}
          {canEdit ? <Line deeper icon={Pencil} meta="Times, place, notes, delete" onOpen={() => setStep("edit")} title="Edit" /> : null}
        </Lines>
      </>
    );
  }

  return (
    <>
      <Sheet
        footer={step === "edit" && plan ? <Button disabled={busy} form={FORM} type="submit" wide>{busy ? "Saving" : "Save"}</Button> : undefined}
        leading={step === "main" && source ? <TypeTile size="large" type={source.type} /> : undefined}
        locked={step === "edit"}
        onBack={step === "main" ? undefined : () => { setProblem(null); setStep("main"); }}
        onClose={onClose}
        title={step === "main" ? name : stepTitles[step]}
      >
        {problem ? <FormMessage>{problem}</FormMessage> : null}
        {body()}
      </Sheet>
      {deleteOpen ? (
        <ConfirmDialog
          body={plan ? "All of it comes off the plan, for everyone on the trip." : "It comes off the plan, for everyone on the trip."}
          busy={busy}
          busyLabel="Deleting"
          confirmIcon={Trash2}
          confirmLabel="Delete"
          onCancel={() => setDeleteOpen(false)}
          onConfirm={() => void deleteItem()}
          title={`Delete ${name}?`}
        />
      ) : null}
    </>
  );
}
