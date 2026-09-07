# Account deletion — implementation plan

**Status: planning only. Nothing in this document is implemented.**

No deletion endpoint exists today. `apps/accounts/urls.py` exposes twelve routes
— register, login, google, refresh, logout, me, password (change/reset/confirm),
resend-verification, verify-email — and none of them delete an account.

This plan is written against the code as of this commit. Verify it again before
implementing; the cascade table below is the part most likely to drift.

---

## 1. Decided semantics

| Question | Decision |
|---|---|
| Owner deletes a trip **nobody else can edit** | Trip and its content are deleted. Readers lose access. |
| Owner deletes a trip **another user can edit** | Trip is **not** deleted. Ownership passes to an editor and content stays. |
| Which editor inherits | **Oldest `TripMembership` with role `editor`.** |
| Media on a transferred trip | Stays with the trip, including media uploaded by the departing user. |
| Places | Follow the trip. Kept while a trip references them; deleted when the trip is. |
| Inheritor over quota | Nothing is removed. They simply cannot add more until they are under. |
| Readers | Never inherit and never prevent deletion, however many there are. |

The media rule is only defensible because Terms of Service §7 states it as a
condition of collaborating, and Privacy Policy §10.1–10.2 describe it. **If that
disclosure is removed, this behaviour must change with it.**

---

## 2. What the data model actually does

Every foreign key to `auth.User`, enumerated from the models rather than from
memory:

| Model | Field | `on_delete` |
|---|---|---|
| `trips.Trip` | `owner` | **CASCADE** |
| `trips.Place` | `owner` | **CASCADE** |
| `attachments.MediaAsset` | `owner` | **CASCADE** |
| `sharing.TripMembership` | `user` | **CASCADE** |
| `sharing.TripMembership` | `invited_by` | SET_NULL |
| `sharing.TripShareLink` | `created_by` | SET_NULL |
| `notifications.PushSubscription` | `user` | **CASCADE** |
| `notifications.NotificationSetting` | `user` | **CASCADE** |
| `notifications.ItemReminder` | `user` | **CASCADE** |
| `accounts.UserPlan` | `user` | **CASCADE** |

`accounts.UserPlan` is out of scope for now — no rows exist yet — but it is the
billing anchor and must be revisited before deletion ships alongside payments.

### 2.1 Places are already the trip owner's, not the creator's

This is the finding that shapes everything else.

`resolve_owner_place()` (`apps/trips/services/places.py`) creates and looks up
every place with `owner=trip.owner` — never `request.user`. When an *editor*
adds a place to a shared trip, the row is created under the **owner's** account.

`_validate_place_ownership()` (`apps/timeline/serializers.py:461`) then enforces
the invariant on every write:

```python
if resolved_trip is None or place.owner_id != resolved_trip.owner_id:
    raise serializers.ValidationError(
        {field_name: ["Place is not available for this trip."]}
    )
```

**Consequence: the moment `Trip.owner` changes, every place attached to that
trip violates the invariant.** The trip would still render — reads do not check
— but any edit touching `place`, `origin_place` or `destination_place` would be
rejected with "Place is not available for this trip". The trip would look
intact and be quietly half-broken.

So reassigning places during transfer is not only about avoiding the CASCADE.
It is required for the transferred trip to remain editable at all.

### 2.2 One place can belong to several trips

`Place` is deduplicated per owner by
`UniqueConstraint(("owner", "provider", "provider_place_id"))`, and `TripPlace`
is unique on `(trip, place)`. A frequent traveller therefore has **one** row for
an airport, reused across every trip they own.

A blanket `Place.owner = new_owner` would silently move that airport out of the
departing user's *other* trips, breaking them in exactly the way described
above. The transfer must be per-place, not per-user — see §4.

### 2.3 Two of three file fields never delete their objects

| Field | Storage cleanup |
|---|---|
| `attachments.MediaAsset.file` | `post_delete` receiver deletes the file (`models.py:155`) |
| `attachments.TimelineItemAttachment.file` | **none** |
| `trips.Trip.cover_image` | **none** |

The only two deletion call sites in the whole backend are that receiver and one
`storage.delete()` inside `processing.py`. Attachments and cover images are
orphaned in storage today on *any* delete, not just account deletion. That is a
live defect this plan inherits rather than causes, and it should be fixed
independently — deletion correctness should not be the first thing to depend on
it.

---

## 3. The four cases

### Case A — no trip has another editor

Owned trips are deleted with all trip-scoped rows, files, and places.

1. Re-authenticate (§6).
2. Offer export (§7).
3. Revoke tokens, delete push subscriptions.
4. Delete owned trips → cascades to timeline, sharing, media rows.
5. Delete places owned by the user (nothing retains them).
6. Delete active storage objects for media, attachments and cover images.
7. Delete the user → cascades allauth email/social rows and remaining user rows.
8. Clear `trippy_access` / `trippy_refresh`.

### Case B — at least one owned trip has another editor

For each such trip, before touching the account:

1. Pick the inheritor: oldest `TripMembership` with role `editor` by
   `created_at`.
2. Reassign `Trip.owner`.
3. Run the place transfer in §4. **This must succeed before the trip is
   considered transferred.**
4. Delete the departing user's own `TripMembership` on that trip if one exists.
5. Leave `MediaAsset.trip` intact; see §5 for `MediaAsset.owner`.
6. `TripShareLink.created_by` and `TripMembership.invited_by` become NULL by
   their existing `SET_NULL` — acceptable, and matches Privacy Policy §10.3 on
   attribution.

Trips with no other editor follow Case A in the same transaction.

### Case C — user is only a collaborator

1. Delete their `TripMembership` rows.
2. Their contributions stay with each trip, per §1.
3. `MediaAsset` they own on someone else's trip: see §5.
4. Personal rows — reminders, push subscriptions, settings — are deleted.
5. Attribution nulls out where fields exist.

### Case D — owned shared trip holding other people's media

Under the auto-transfer model this case largely dissolves: the trip survives, so
nobody else's media is destroyed. It only bites when the trip has **no** other
editor — then a reader-shared trip is deleted along with any media on it. Since
readers cannot upload, in practice that media is the departing user's own.

The pre-deletion summary must still name every trip that will be destroyed.

---

## 4. Place transfer — the hard part

For each place referenced by a transferring trip, decide between three outcomes.
Let `P` be the place, `T` the transferring trip, and `N` the inheritor.

**Merge** — `N` already owns a place with the same
`(provider, provider_place_id)`:
repoint `T`'s references to `N`'s existing place, drop `T`'s `TripPlace` row for
`P`, and leave `P` alone. Required, because reassigning would violate
`unique_owner_provider_place`.

**Reassign** — `P` is referenced only by `T`:
set `P.owner = N`. Cheapest, and keeps history and provider identity.

**Copy** — `P` is also referenced by another trip the departing user keeps *or*
that is being deleted, and no merge target exists:
create a copy owned by `N`, repoint `T`'s references to it, leave the original
for the other trip. Duplicates a row, but is the only safe option.

References to repoint, all of them:

- `trips.TripPlace.place`
- `trips.TripDestination.place`
- `timeline.TimelinePlan.place` / `origin_place` / `destination_place`
- `timeline.TimelineItem.place` / `origin_place` / `destination_place`
- `timeline.TravelLeg.origin_place` / `destination_place`
- `attachments.MediaAsset.place`

A test must assert that after transfer, **no** place referenced by the trip has
`owner_id != trip.owner_id` — that is the invariant §2.1 depends on, and it is
the single most valuable assertion in the suite.

### Longer-term: make places belong to trips

The decision in §1 is that places follow the trip. The model does not say so
yet; it says places belong to a user and are constrained to match the trip
owner. Two ways to close the gap, both out of scope here:

1. **Reference-counted lifecycle** — keep `Place.owner` for dedup, but delete a
   place when no `TripPlace` references it, and stop cascading from the user.
   Smallest change; keeps the per-owner dedup that `resolve_owner_place`
   depends on.
2. **Trip-scoped places** — drop `Place.owner` entirely. Cleanest conceptually,
   but breaks the dedup constraint and the reuse of one airport across trips,
   and needs a data migration.

Option 1 is the recommendation. Until either lands, transfer must run §4.

---

## 5. Media ownership after transfer

`MediaAsset` has both `owner` (CASCADE from user) and `trip` (CASCADE from
trip). The trip survives; the owner does not. Leaving `owner` pointing at a
deleted user is not possible — the row would cascade away with them.

Options, to be decided before implementation:

- **Reassign `owner` to the inheritor.** Simple, keeps quota accounting
  coherent (the inheritor's trip, the inheritor's bytes), but overstates who
  uploaded it.
- **Make `owner` nullable and null it**, adding a separate `uploaded_by` for
  attribution that also nulls. Truer to the facts, needs a migration, and
  requires every `owner`-based quota query to handle NULL.

Recommendation: **reassign**, and add `uploaded_by` prospectively so future
uploads carry attribution that can be nulled independently. Reassigning matches
what Privacy Policy §10.2 already says — attribution is removed, content stays.

---

## 6. Re-authentication

- Password accounts: current password, or a login within a short window.
- Google-only accounts: fresh Google credential, verified the same way
  `GoogleLoginView` does.
- Never from a GET, never from a share-link token.
- Confirmation must name what will be destroyed, and must not be a single click.

---

## 7. Export before deletion

Offer, do not require. Account and profile, owned trips, timeline plans/items,
places and destinations, links and checklists, memberships, media metadata and
files the user may lawfully take.

Must not include another collaborator's account data beyond what the UI already
shows the owner (username and email).

---

## 8. Ordering, and why it cannot be one transaction

Object storage is not transactional. Deleting rows and files in one atomic step
is not available, so the sequence is:

1. Re-authenticate; compute and show impact.
2. Mark the account for deletion and disable sign-in.
3. In one database transaction: transfer trips (§4), delete the rest.
4. Enqueue idempotent storage-cleanup jobs from a manifest recorded in step 3.
5. Verify the manifest is empty; retry what is not.
6. Finalise: delete the user row, clear cookies.

Recording the manifest **before** deleting the rows is what makes step 4
resumable — once a `MediaAsset` row is gone, nothing knows the object's key.

Whether the account is disabled immediately at step 2, or only at step 6, is an
open decision. Immediate is safer and matches "without undue delay".

---

## 9. Storage quota after transfer

Per §1: nothing is removed. The inheritor may land over their allowance and can
view everything but add nothing until they are under it.

The uploader path already raises a quota error, so the failure mode exists. What
needs checking is that the **read** paths never filter on quota — an inheritor
must not silently lose sight of memories they now own.

A future option, deliberately deferred until monetisation is settled: show
over-allowance memories as present but not viewable, with a count. Recorded here
so the decision is not re-litigated from scratch.

---

## 10. Blockers before any of this ships

- Backup rotation and log retention are unknown, and Privacy Policy §9 has
  `[DEFINE BACKUP ROTATION PERIOD]` and `[DEFINE PRODUCTION LOG RETENTION]`
  waiting on them. Deletion cannot claim a timeline until these are documented
  **and operationally enforced**.
- The orphaned-file defect in §2.3 should be fixed first.
- `accounts.UserPlan` needs a decision once billing exists.

---

## 11. Tests

**Backend**

- Sole-owner deletion removes the whole trip graph.
- A trip with another editor is transferred, not deleted, and the **oldest**
  editor membership inherits.
- After transfer, no place referenced by the trip has
  `owner_id != trip.owner_id` (§2.1).
- Editing a timeline item on a transferred trip still succeeds — the regression
  §2.1 predicts.
- A place shared with a retained trip is copied, not reassigned; the retained
  trip is unaffected.
- A place whose `provider_place_id` the inheritor already owns is merged, and no
  `unique_owner_provider_place` violation occurs.
- Readers neither inherit nor prevent deletion, at any count.
- Media on a transferred trip survives with its file.
- Collaborator deletion leaves the owner's trip intact.
- Push subscriptions, reminders, settings removed; refresh tokens blacklisted;
  allauth email and social rows gone.
- Files actually leave local storage, and S3 in an integration test or mock.
- Cleanup is idempotent and resumable from a partial failure.

**Frontend**

- The impact summary names every trip that will be deleted and every trip that
  will be transferred, with the inheritor.
- Deletion cannot be confirmed in one click.
- Cookies are cleared afterwards.
- Owner, editor and reader wording each read correctly.
- Keyboard and phone flows work.

---

## 12. Open decisions

1. `MediaAsset.owner` after transfer — reassign, or null with a separate
   `uploaded_by` (§5).
2. Whether the account is disabled at the start of cleanup or the end (§8).
3. Which of the two place-lifecycle models to adopt, and when (§4).
4. Whether an inheritor may decline. Current plan: no — the trip transfers
   automatically, because requiring acceptance reintroduces the possibility of
   losing the trip, which §1 rules out.
5. `accounts.UserPlan` and billing (§10).
