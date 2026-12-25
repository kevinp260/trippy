# The trip: trip page, Today, item page

**What it is for:** knowing what happens when, and having the ticket, the address and the reference
at hand.

## 1. Today and the trip page are the same thing twice · Must fix

**Seen.** On a phone during a trip, both open with the same Next up card. Then Today lists today and
tomorrow as compact rows, and the trip page lists the same items as tall cards with other buttons,
other gap cues ("Tight 15m" on Today, "15m Tight. Little room to connect." on the trip) and another
way to say what is missing ("No ticket" against "Needs 1"). Tonight's stay is only on Today. You have
to learn two designs and remember which one has what.

**Fix:** one screen. The trip opens at today, with Next up on top and the days running on from it.
`/today` becomes a link to it.

## 2. The plan starts below the first screen · Must fix

**Seen, phone.** Before the first plan come Next up, the dates, the title, the description, a "Show
map" bar, a Movement box, a Completeness box, a "Planner / Timeline guide / 19 items" heading and
"Show 3 earlier days". The first day starts at 1,047 px. On an upcoming trip with nothing in it, the
phone shows an empty map, then "No upcoming item", "0 free windows" and "Guide ready" before the
place that says there are no plans.

**Desktop:** six buttons in a row (Add item, Calendar, Print, Share, Memories, Edit trip), three
boxes, then the timeline from day one, even when the trip is on day four.

**Fix:** a short header with the title, people and a strip of days, then the plan. Calendar, Print,
Share and Edit trip go into one trip settings sheet. The three boxes go: the plan says it on the row
it is about.

## 3. Free time takes more room than plans, in the warning colour · Must fix

**Seen and code.** Gaps are drawn to scale, up to 150 px on a phone and 190 px on desktop
(`styles.module.css` `.timelineGap`). Sixteen hours of sleep is taller than the flight next to it. The
duration of every gap uses `--trippy-warning`, although DESIGN.md says only tight and overlapping gaps
are coloured. So the page is full of orange numbers, and the two gaps that matter ("15m", "5m") do not
stand out.

**Fix:** free time is one small grey line ("3 h free"), and only when it is two hours or more within
a day. Nights are a line with the stay's name. Tight gaps keep their colour and say what to do.

## 4. Most text is 10 to 12 px and most controls are small · Must fix

**Seen, phone.** 148 of 195 pieces of text on the trip page are 12 px or smaller (29 at 10 px), and 46
of 80 controls are under 40 px. Rows carry two or three icon-only buttons, and the first one (an
arrow) does the same as tapping the row should.

**Code:** 163 rules across the stylesheets set 8 to 12 px. White on the primary fill is 4.0:1
(already in AGENTS.md).

**Fix:** nothing under 13 px except tab labels and weekday names at 12, 15 to 17 px for names and
times, 44 px targets, a darker primary. The whole row opens the item. Only a ticket gets a button of
its own, because that is the one you need in a queue.

## 5. The item page lists seven panels, most of them empty · Should fix

**Seen.** After At a glance come Ticket and booking (repeating the payment state), Remind me with
five choices, Checklist, Links with three fields always open, Attachments, Details and a full-width
red Delete. A flight is
2,589 px on a phone, and with a new booking three of the panels only say that there is nothing in them.

**Fix:** a sheet over the plan with At a glance and three actions (Ticket, Directions, Remind me).
Checklist, links and cost are one line each and open when tapped. Delete moves into Edit.

## 6. Destinations and places sit on the trip page · Should fix

**Seen.** Two panels with search, counts and Add buttons, below the timeline on a phone and beside it
on desktop. They are upkeep, and places are made while adding a plan anyway (ADR 0004).

**Fix:** cities show above the days they belong to. Both lists move to trip settings.
