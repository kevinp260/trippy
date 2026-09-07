# Trippy Legal Pages + Account Deletion Planning — AI Agent Instructions

## Purpose

This file is intended to be read by an AI coding agent working in the existing `kevinp260/trippy` repository.

The immediate task is:

1. integrate durable legal/privacy rules into the existing root `AGENTS.md` without replacing current instructions;
2. create public Privacy Policy and Terms of Service pages that match the supplied approved legal copy;
3. link those pages from appropriate public/account surfaces;
4. create a detailed **account-deletion implementation plan only**;
5. **do not implement account deletion in this task** unless explicitly instructed in a separate task.

Do not treat this as a greenfield project. Inspect the current repository before editing anything.

---

## Required first reads

Read these before making changes:

- `/AGENTS.md`
- `/docs/09-ui-brandbook.md`
- `/services/backend/apps/accounts/models.py`
- `/services/backend/apps/accounts/serializers.py`
- `/services/backend/apps/accounts/views.py`
- `/services/backend/apps/accounts/services.py`
- `/services/backend/apps/trips/models.py`
- `/services/backend/apps/trips/services/places.py`
- `/services/backend/apps/timeline/models.py`
- `/services/backend/apps/attachments/models.py`
- `/services/backend/apps/attachments/views.py`
- `/services/backend/apps/sharing/models.py`
- `/services/backend/apps/sharing/services.py`
- `/services/backend/apps/sharing/views.py`
- `/services/backend/apps/sharing/serializers.py`
- `/services/backend/apps/notifications/models.py`
- `/services/backend/apps/common/permissions.py`
- `/services/backend/config/settings/base.py`
- `/services/backend/config/storage.py`
- `/services/frontend/lib/server/auth-cookies.ts`
- `/services/frontend/public/sw.js`
- `/services/frontend/components/trippy/maps/google-place-autocomplete.tsx`
- `/services/frontend/components/trippy/maps/google-trip-map.tsx`
- `/services/backend/apps/trips/services/weather.py`

Also inspect the current production/staging configuration before replacing any provider placeholder in legal copy.

---

## Current data-model facts that must not be ignored

Verify these again against the current branch before implementation.

### Account/authentication

- Django stock `auth.User` is used.
- Account data includes username, email, first/last name.
- `django-allauth` stores email-address records and Google social-account identity data.
- JWT uses short-lived access tokens plus rotating/blacklisted refresh tokens.
- Frontend authentication cookies are `trippy_access` and `trippy_refresh`, HttpOnly, SameSite=Lax, Secure in production.
- No self-service account-deletion endpoint is currently present in the reviewed code.

### Trip ownership

`Trip.owner` is `on_delete=CASCADE`.

A naïve `user.delete()` therefore deletes every trip owned by that user and cascades into trip-scoped timeline/sharing/content.

**Never implement account deletion as a bare `request.user.delete()` call.**

### Places

`Place.owner` is also `on_delete=CASCADE`.

Places can be referenced by:

- `TripPlace` (CASCADE when Place is deleted);
- `TripDestination` (SET_NULL);
- timeline plan/item `place`, `origin_place`, `destination_place` (SET_NULL);
- travel legs (SET_NULL);
- media (SET_NULL).

This creates a major ownership-transfer issue: transferring only `Trip.owner` is insufficient, because deleting the original owner's account could still delete/corrupt places used by the transferred trip.

The deletion plan must specify a safe place transfer/copy strategy.

### Shared trips

- `TripMembership.user` is CASCADE.
- Roles are reader/editor.
- Owner is separate and has the controlling role.
- `TripShareLink.created_by` is SET_NULL.
- `TripMembership.invited_by` is SET_NULL.
- Share links normally expire after 24 hours, but joining creates a membership that persists separately.
- The owner can see collaborator username/email.
- Readers can read trip resources.
- Editors can mutate trip resources.

### Timeline contribution attribution

Current timeline models are trip-scoped and do **not** reliably record which user created or last edited a timeline plan/item.

That means existing shared timeline contributions cannot be accurately removed by contributor during account deletion.

The deletion plan should evaluate additive nullable fields such as:

- `created_by = ForeignKey(User, SET_NULL, null=True, blank=True)`
- `updated_by = ForeignKey(User, SET_NULL, null=True, blank=True)`

Do not backfill a creator by guessing.

### Timeline attachments

`TimelineItemAttachment` currently has no uploader/owner field.

An editor can upload an attachment to a shared trip, but later deletion cannot reliably determine who uploaded it.

The deletion plan should evaluate:

- `uploaded_by = ForeignKey(User, SET_NULL, null=True, blank=True)`

Do not infer ownership of old files without reliable evidence.

### Media

`MediaAsset` has both:

- `owner = ForeignKey(User, CASCADE)`;
- `trip = ForeignKey(Trip, CASCADE)`.

Therefore:

- deleting a collaborator's account currently deletes media they own even if the shared trip remains;
- deleting the trip deletes all media associated with it, including media uploaded by collaborators.

`MediaAsset` has a `post_delete` handler that deletes the actual stored file.

The deletion plan must explicitly choose semantics for collaborator-owned media on a transferred/shared trip.

Recommended default:

- deleting collaborator account => delete that user's media;
- offer an explicit opt-in transfer/retention action only if implemented with clear user consent and ownership/licence semantics;
- do not silently transfer a user's personal media to another account.

### Other files

Do not assume Django deletes every FileField object from object storage when its database row is cascaded.

Specifically review cleanup of:

- `Trip.cover_image`;
- `TimelineItemAttachment.file`;
- any processed/derived media objects.

The account-deletion service must enumerate and remove applicable active-storage objects, with tests.

### Notifications

`PushSubscription`, `NotificationSetting`, and `ItemReminder` are user-owned and cascade from the user.

Deletion must also:

- invalidate/delete push subscriptions;
- delete reminders/settings;
- revoke/blacklist authentication tokens;
- remove social-auth/email-address records through the normal relational cascade;
- clear frontend auth cookies;
- invalidate relevant caches.

---

## AGENTS.md addition

Merge the following durable rules into the existing root `AGENTS.md`. Do not replace or weaken existing instructions.

```md
## Legal, privacy, and account lifecycle

- Public Privacy Policy and Terms of Service pages must remain accessible without authentication.
- Legal pages must describe actual application behavior and configured providers; never invent controller identity, retention periods, hosting regions, subprocessors, or transfer mechanisms.
- Treat privacy-copy changes as product changes: when data collection, sharing, storage, map/provider integrations, authentication, notifications, analytics, advertising, billing, or retention behavior changes, review the Privacy Policy and Terms.
- Google Maps/Places integrations must keep the required Google terms/privacy references and attribution behavior.
- Do not describe the Privacy Policy as blanket user consent. Consent must be requested separately when a feature legally depends on consent.
- Account deletion must never be implemented as a bare `User.delete()` call.
- Before deleting an account, calculate impact on owned private trips, owned shared trips, memberships, places, timeline data, attachments, media, reminders, push subscriptions, auth/social records, caches, and physical stored files.
- Shared-trip ownership transfer must preserve referential integrity, including user-owned `Place` records and media ownership.
- Do not silently transfer collaborator-owned photos/videos to another account. Deletion is the default unless the uploader explicitly chooses a supported transfer/retention flow.
- Do not guess historical creator/uploader attribution. Add nullable attribution fields prospectively if required.
- Database deletion is not complete while applicable personal files remain in active object/local storage.
- Document backup/log retention before claiming a deletion timeline in user-facing legal text.
- Account deletion implementation is a separate task from publishing legal pages unless the user explicitly combines the scopes.
```

---

## Legal source files

Create or maintain canonical source files:

- `/docs/legal/PRIVACY_POLICY.md`
- `/docs/legal/TERMS_OF_SERVICE.md`
- `/docs/legal/ACCOUNT_DELETION_PLAN.md`

The frontend pages should derive their substantive copy from the approved legal source or mirror it exactly enough that the repository has one clearly authoritative version.

Do not silently rewrite legal meaning to make copy shorter.

The approved source documents contain bracketed publication blockers. Resolve those from real operator/deployment information before production release. If the repository does not contain the answer, leave a clearly documented blocker rather than guessing.

---

## Public frontend pages

Create:

- `/privacy`
- `/terms`

Requirements:

- public, no authentication guard;
- use the existing Trippy design system and `/docs/09-ui-brandbook.md`;
- calm reading layout, narrow readable text measure;
- semantic headings;
- visible effective/last-updated date;
- accessible table/list styling;
- links to each other;
- link to Google terms/privacy references where the legal source requires them;
- responsive from mobile through desktop;
- no marketing CTA inside the legal body;
- standard Trippy header/brand treatment appropriate for logged-out pages;
- page metadata title/description;
- printable and keyboard accessible.

Add links where users reasonably expect them:

- landing/authentication UI;
- registration flow;
- profile/account settings;
- appropriate persistent footer/menu area.

Do not hide legal pages behind the authenticated app shell.

---

## Terms acceptance is a separate implementation consideration

The current reviewed signup/API flow does not appear to record a Terms version or acceptance timestamp.

Do not fake acceptance by saying "by continuing..." in the UI while the backend permits account creation without any acceptance mechanism.

For this task:

- document the gap;
- add visible Terms and Privacy links around registration;
- if explicit recorded acceptance is desired, propose it as a separate small implementation task.

A future robust solution can record:

- Terms version;
- Terms accepted at;
- method/source of acceptance;
- Privacy notice version shown/acknowledged where useful.

Do not represent Privacy Policy acknowledgement as consent to all processing.

Google Sign-In account creation must be included in any future Terms-acceptance design.

---

## Account deletion plan — required, implementation forbidden in this task

Create `/docs/legal/ACCOUNT_DELETION_PLAN.md`.

It must include a dependency graph and exact behavior for at least these cases.

### Case A — user owns only private trips

Desired outcome:

- re-authenticate;
- optional data-export offer;
- revoke sessions/tokens;
- delete account-owned private trips and trip-scoped rows;
- delete active stored files;
- delete places not otherwise retained through an approved transfer;
- remove reminders/push/social/account rows;
- clear cookies;
- record completion without retaining unnecessary identity data.

### Case B — user owns a shared trip

Do not silently delete or silently transfer.

Preflight should show each affected shared trip and collaborators.

Preferred choices:

1. transfer to an eligible existing collaborator, with recipient acceptance; or
2. delete the trip for everyone.

If no transfer is chosen, deletion can remove the shared trip and all associated content for collaborators. The UI must warn explicitly.

If a transfer is chosen, the plan must describe:

- `Trip.owner` reassignment;
- `Place.owner` problem and safe copy/reassignment;
- `TripPlace` references;
- destinations;
- timeline plan/item and travel-leg place FKs;
- media `trip` and `owner` semantics;
- share links/memberships;
- storage quota/accounting;
- any owner's plan/storage overrides;
- notification/reminder ownership;
- audit/attribution nulling where appropriate.

### Case C — user is only a collaborator

Desired outcome:

- delete membership;
- delete their personal reminders/push/account records;
- delete their `MediaAsset` rows/files by default;
- keep trip-owned timeline content where legally appropriate;
- null/anonymise creator/uploader attribution once prospective attribution fields exist;
- provide a process for removing personal data embedded in retained shared content.

### Case D — user owns shared trip containing collaborators' media

If the trip is deleted, collaborators' media currently cascades with the trip.

The plan should consider:

- strong pre-delete warning;
- optional collaborator export/download opportunity;
- ownership transfer as the preferred way to preserve a shared trip;
- no indefinite delay that conflicts with the deleting user's valid erasure request.

Do not automatically move another person's media into the deleting user's or successor's personal library without an explicit product/legal design.

---

## Recommended deletion API shape for the future plan

Planning only; do not implement now.

Possible structure:

- `GET /api/v1/auth/account/deletion-impact/`
  - returns owned private trips;
  - owned shared trips;
  - eligible ownership-transfer recipients;
  - memberships in others' trips;
  - media counts/bytes;
  - attachment/file impact where knowable;
  - warnings.

- `POST /api/v1/auth/account/deletion-prepare/`
  - records selected transfers/deletions only if a staged flow is chosen;
  - can send recipient acceptance invitations if needed.

- `DELETE /api/v1/auth/account/`
  - requires recent authentication/confirmation;
  - refuses if unresolved ownership transfers remain;
  - performs the accepted deletion plan.

A single atomic database transaction cannot make S3/object deletion atomic. Design idempotent cleanup:

1. mark/prepare deletion;
2. commit database state safely;
3. perform object deletion with retriable jobs;
4. verify active object removal;
5. finalise account deletion/anonymisation.

The plan must decide whether the account is immediately disabled while cleanup completes.

---

## Re-authentication requirements

Account deletion is high risk.

Plan for:

- password account: current password or recent confirmed login;
- Google-only account: recent Google re-authentication or equivalent secure confirmation;
- CSRF-safe frontend proxy flow;
- explicit irreversible confirmation;
- no deletion from a GET request or share-link token.

---

## Data export

GDPR portability/access and user trust make export useful.

The deletion plan should recommend an optional pre-deletion export containing, as applicable:

- account/profile data;
- owned trips;
- timeline/plans/items;
- places/destinations;
- links/checklists;
- memberships;
- user-owned media metadata and downloadable files where rights allow;
- uploaded attachments where the user owns the relevant trip/content.

Export must respect the rights of other collaborators and must not indiscriminately expose another person's private account data.

Implementation can be separate.

---

## Backup and retention requirements

Do not publish invented retention periods.

Before account deletion goes live, document:

- database backup frequency;
- backup retention/rotation;
- S3 versioning or object-retention behavior if enabled;
- log retention;
- restore procedure;
- how deletion is reapplied after restoration.

The Privacy Policy may state that deleted data can remain in protected backups until normal rotation only once the actual rotation is known and operationally enforced.

---

## Tests required for future deletion implementation

At minimum:

### Backend

- private owner deletion removes owned trip graph;
- shared owner deletion cannot proceed without explicit delete/transfer decision;
- trip transfer preserves all expected trip data;
- trip transfer does not lose Places because old `Place.owner` cascades;
- collaborator deletion leaves the owner's trip intact;
- collaborator-owned media is deleted according to policy;
- another collaborator's media is not wrongly attributed/transferred;
- memberships and share links preserve/null inviter/creator FKs correctly;
- push subscriptions/reminders removed;
- Google social account/email records removed;
- JWT refresh tokens invalidated;
- active files are actually removed from local storage;
- active files are actually removed from S3-compatible storage in an integration test or storage mock;
- retries are idempotent;
- failed object cleanup can resume safely.

### Frontend

- impact summary is explicit;
- shared-trip destruction warning names the affected trip;
- transfer recipient and acceptance state are clear;
- user cannot accidentally confirm with one click;
- auth cookies clear after completion;
- reader/editor/owner cases have correct wording;
- keyboard and mobile flows work.

---

## Legal-page validation checklist

Before marking the legal-page task done:

- [ ] `/privacy` works logged out.
- [ ] `/terms` works logged out.
- [ ] No bracketed production blocker remains in deployed production.
- [ ] Actual controller/operator identity is present.
- [ ] Privacy contact works.
- [ ] Hosting/S3/email/map providers and transfer information have been reviewed.
- [ ] Google Maps Additional Terms and Google Privacy Policy are linked from relevant legal text.
- [ ] Google attribution remains visible in map/place UI as required.
- [ ] Privacy text accurately describes Google Place search and map usage.
- [ ] Privacy text accurately describes Open-Meteo weather and coordinate-based caching.
- [ ] Privacy text accurately describes shared-trip visibility, including files/media.
- [ ] Privacy text accurately describes push subscriptions.
- [ ] Essential auth cookies are described.
- [ ] No analytics/advertising claim is made unless verified against the codebase.
- [ ] Account-deletion wording matches the actual supported process at launch.
- [ ] Legal copy has been flagged for final human/legal review.

---

## Scope boundary

This task may create:

- legal Markdown source files;
- `/privacy` and `/terms` pages;
- shared legal-page UI components;
- navigation/footer/profile links;
- metadata and tests for those pages;
- `/docs/legal/ACCOUNT_DELETION_PLAN.md`;
- the durable `AGENTS.md` legal/privacy rules above.

This task must **not**:

- delete user data;
- add the account-deletion endpoint;
- change cascade behavior;
- transfer trip ownership;
- add destructive migrations;
- guess controller/provider details;
- introduce a cookie/analytics platform;
- add paid billing behavior.

Stop after the pages and deletion plan are complete, and report the unresolved implementation decisions for the separate account-deletion task.
