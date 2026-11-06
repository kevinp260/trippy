import type { TicketDraft } from "./timeline-plan-form";

type Request = <T>(path: string, options?: RequestInit) => Promise<T>;

/**
 * Attaches the ticket from the plan form to a saved plan, through the same
 * endpoints the item page uses: a `ticket` link and a `ticket` attachment.
 *
 * Runs after the plan is saved, so a failure here must not look like the save
 * failed: the caller gets `false` and says so where the plan now is, rather
 * than leaving the form up, where saving again would create a second plan.
 */
export async function attachTicket(request: Request, planId: string, ticket: TicketDraft) {
  const url = ticket.url.trim();
  let ok = true;
  if (url) {
    try {
      await request(`/timeline-plans/${planId}/links/`, {
        method: "POST",
        body: JSON.stringify({ label: "Ticket", url, link_type: "ticket" }),
      });
    } catch {
      ok = false;
    }
  }
  if (ticket.file) {
    const formData = new FormData();
    formData.append("file", ticket.file);
    formData.append("attachment_type", "ticket");
    try {
      await request(`/timeline-plans/${planId}/attachments/`, { method: "POST", body: formData });
    } catch {
      ok = false;
    }
  }
  return ok;
}
