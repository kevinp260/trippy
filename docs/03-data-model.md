# 03 — Data Model

## Model overview

```txt
User
 └── Trip
      ├── TripParticipant
      ├── TimelinePlan
      │    ├── TravelLeg
      │    ├── TimelinePlanAttachment
      │    ├── TimelinePlanLink
      │    └── TimelineItem
      │         ├── TimelineItemAttachment
      │         ├── TimelineItemLink
      │         └── ChecklistItem
      ├── TimelineItem
      │    ├── legacy single-occurrence items
      │    └── ChecklistItem
      └── TripShareLink
```

## Trip

Fields:

```txt
id: UUID
owner: FK User
title: string
description: text nullable
start_date: date nullable
end_date: date nullable
main_location: string nullable
timezone: string default "Europe/Tirane" or user-selected
currency: string default "EUR"
cover_image: file nullable
visibility: private/shared
created_at: datetime
updated_at: datetime
```

Indexes:

- owner + start_date
- owner + created_at

## TripParticipant

Fields:

```txt
id: UUID
trip: FK Trip
user: FK User nullable
email: email nullable
name: string nullable
role: owner/editor/viewer
status: pending/accepted
created_at: datetime
```

MVP can skip invitations and only support owner access plus read-only share tokens.

## TimelinePlan

Fields:

```txt
id: UUID
trip: FK Trip
type: flight/train/bus/hotel/event/activity/restaurant/transport/reminder/custom
title_override: string nullable
description: text nullable
start_at: datetime nullable
end_at: datetime nullable
be_there_at: datetime nullable
timezone: string nullable
location_name: string nullable
address: text nullable
maps_url: URL nullable
provider_name: string nullable
reference_code: string nullable
cost_amount: decimal nullable
cost_currency: string nullable
payment_status: unpaid/paid/partial/unknown
status: planned/booked/cancelled/completed
check_in_opens_at: datetime nullable (hotel only)
check_in_until_at: datetime nullable (hotel only)
check_out_by_at: datetime nullable (hotel only)
created_at: datetime
updated_at: datetime
```

Hotel timing rules:

- `start_at` is the planned actual check-in time.
- `end_at` is the planned actual check-out time.
- `be_there_at` is optional prep timing before check-in.
- `check_in_opens_at`, `check_in_until_at`, and `check_out_by_at` are soft hotel windows.
- Hotel windows help with ordering and display when an exact planned time is missing, but they must not create false overlap or tight-gap warnings.

## TimelineItem

Fields:

```txt
id: UUID
trip: FK Trip
plan: FK TimelinePlan nullable
type: flight/train/bus/hotel/event/activity/restaurant/transport/reminder/custom
title: string
description: text nullable
start_at: datetime nullable
end_at: datetime nullable
be_there_at: datetime nullable
timezone: string nullable
location_name: string nullable
address: text nullable
maps_url: URL nullable
provider_name: string nullable
reference_code: string nullable
cost_amount: decimal nullable
cost_currency: string nullable
payment_status: unpaid/paid/partial/unknown
status: planned/booked/cancelled/completed
manual_order: integer default 0
created_at: datetime
updated_at: datetime
```

Required fields:

- trip
- title
- type

Do not require dates/times.

Occurrence notes:

- `TimelineItem` is the timeline-visible occurrence.
- A plan can generate multiple occurrences, such as travel departures/arrivals or hotel check-in/check-out points.
- Hotel stays should render as check-in/check-out points only, not as a blocking span across the entire stay.

Sorting logic:

```txt
sort_key = be_there_at or start_at or end_at or manual_order or created_at
```

Hotel fallback ordering:

```txt
hotel check-in fallback = check_in_opens_at
hotel check-out fallback = check_out_by_at
```

These fallback anchors are order-only and should not be treated as exact committed moments.

## TimelineItemAttachment

Fields:

```txt
id: UUID
timeline_item: FK TimelineItem
file: FileField
original_filename: string
content_type: string
size_bytes: integer
attachment_type: ticket/booking/passport_copy/map/other
created_at: datetime
```

Validation:

- Allow PDF, PNG, JPG, JPEG, WEBP.
- Set max file size in settings.
- Block executable/script files.

## TimelineItemLink

Fields:

```txt
id: UUID
timeline_item: FK TimelineItem
label: string
url: URL/text
link_type: ticket/map/app_link/booking/website/other
created_at: datetime
```

Note: Some mobile-app/deep links may not validate as normal HTTP URLs. Store as text with safe validation instead of strict URLField if needed.

## ChecklistItem

Fields:

```txt
id: UUID
timeline_item: FK TimelineItem
text: string
is_done: boolean
due_at: datetime nullable
order: integer default 0
created_at: datetime
updated_at: datetime
```

## TripShareLink

Fields:

```txt
id: UUID
trip: FK Trip
token_hash: string
access_level: viewer/editor, MVP viewer only
expires_at: datetime nullable
is_active: boolean
created_at: datetime
```

Do not store raw share tokens after creation. Store a hash.
