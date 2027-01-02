export type TripVisibility = "private" | "shared";
export type TripAccessRole = "owner" | "editor" | "reader";
export type TimelineItemType =
  | "flight"
  | "train"
  | "bus"
  | "hotel"
  | "event"
  | "activity"
  | "restaurant"
  | "transport"
  | "reminder"
  | "custom";

export type TimelineLocationCertainty =
  | "known_location"
  | "route"
  | "unknown_transfer"
  | "non_location";

export type TimelinePaymentStatus = "unpaid" | "paid" | "partial" | "unknown";
export type TimelineStatus = "planned" | "booked" | "cancelled" | "completed";
export type TimelinePlacementMode = "auto" | "pin_after" | "pin_before";
export type TimelineDisplayAnchorSource = "exact" | "placement" | "window" | "none";
export type TimelineOccurrenceKind =
  | "legacy"
  | "placeholder"
  | "departure"
  | "arrival"
  | "check_in"
  | "check_out"
  | "event"
  | "transfer"
  | "reminder";
export type LinkType = "ticket" | "map" | "app_link" | "booking" | "website" | "other";
export type AttachmentType = "ticket" | "booking" | "passport_copy" | "map" | "other";

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  email_verified: boolean;
  /** Set while the account is inside its deletion window; null otherwise. */
  deletion_scheduled_for: string | null;
  legal: LegalState;
}

/** A legal document, and the version of it currently in force. */
export interface LegalDocumentState {
  document: "terms" | "privacy";
  label: string;
  version: string;
  path: string;
  /**
   * Whether using Trippy is conditional on this one. The Terms are; the
   * Privacy Policy is a notice, so it is shown rather than enforced.
   */
  blocking: boolean;
  /**
   * Whether this account agreed to an earlier edition. The difference between
   * "read this" and "this has changed", which only the server can tell.
   */
  seen_before: boolean;
}

export interface LegalState {
  /** Everything this account is behind on, blocking or not. */
  outstanding: LegalDocumentState[];
  /** The one that stops the app, or null. */
  blocking: LegalDocumentState | null;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface Trip {
  id: string;
  title: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  main_location: string | null;
  timezone: string;
  currency: string;
  visibility: TripVisibility;
  /** An uploaded picture. No screen sets it; `lib/media-url.ts` prefers the one below. */
  cover_image: string | null;
  /** The memory somebody picked as the cover, by id. Null leaves it to Trippy. */
  cover_media: string | null;
  owner_username: string;
  access_role: TripAccessRole;
  is_owner: boolean;
  items_count?: number;
  media_count?: number;
  /** People on the trip other than the owner. 0 on a private trip. */
  collaborator_count?: number;
  created_at: string;
  updated_at: string;
}

export interface SharedUserSummary {
  id: number;
  username: string;
  email: string;
}

export interface TripMembership {
  id: string;
  user: SharedUserSummary;
  role: "reader" | "editor";
  created_at: string;
}

export interface TripCollaboratorsResponse {
  owner: SharedUserSummary;
  memberships: TripMembership[];
}

export interface TripShareLink {
  id: string;
  token: string;
  role: "reader" | "editor";
  is_active: boolean;
  join_url: string;
  created_at: string;
  expires_at: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  is_done: boolean;
  due_at: string | null;
  order: number;
  created_at: string;
  updated_at: string;
}

export interface TimelineLink {
  id: string;
  label: string;
  url: string;
  link_type: LinkType;
  created_at: string;
}

export interface TimelineAttachment {
  id: string;
  timeline_item?: string | null;
  plan?: string | null;
  original_filename: string;
  content_type: string;
  size_bytes: number;
  attachment_type: AttachmentType;
  created_at: string;
}

export interface GapAfter {
  minutes: number;
  label: "free_time" | "tight" | "overlap";
  text: string;
}

export interface TimelineOccurrencePlacement {
  id: string | null;
  occurrence_kind: TimelineOccurrenceKind;
  sequence: number;
  mode: TimelinePlacementMode;
  anchor_item: string | null;
  anchor_item_title: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface TimelineItem {
  id: string;
  trip: string;
  trip_title: string;
  trip_timezone: string;
  plan: string | null;
  plan_title: string | null;
  occurrence_kind: TimelineOccurrenceKind;
  sequence: number;
  type: TimelineItemType;
  location_category: TimelineLocationCertainty;
  title: string;
  title_override: string | null;
  display_title: string;
  description: string | null;
  start_at: string | null;
  end_at: string | null;
  be_there_at: string | null;
  check_in_opens_at: string | null;
  check_in_until_at: string | null;
  check_out_by_at: string | null;
  placement_mode: TimelinePlacementMode;
  placement_anchor_item: string | null;
  placement_anchor_title: string | null;
  placement_is_active: boolean;
  placement_note: string | null;
  display_anchor_at: string | null;
  display_anchor_source: TimelineDisplayAnchorSource;
  timezone: string | null;
  location_name: string | null;
  address: string | null;
  maps_url: string | null;
  /** Between the two ends of a transfer. Derived server-side; null for anything else. */
  directions_url: string | null;
  latitude: string | null;
  longitude: string | null;
  place: string | null;
  origin_place: string | null;
  destination_place: string | null;
  origin_item: string | null;
  destination_item: string | null;
  origin_name: string | null;
  destination_name: string | null;
  provider_name: string | null;
  reference_code: string | null;
  cost_amount: string | null;
  cost_currency: string | null;
  payment_status: TimelinePaymentStatus;
  status: TimelineStatus;
  manual_order: number;
  links_count: number;
  attachments_count: number;
  checklist_open_count: number;
  trip_access_role: TripAccessRole;
  primary_ticket_url: string | null;
  primary_ticket_attachment: TimelineAttachment | null;
  links: TimelineLink[];
  plan_links: TimelineLink[];
  checklist_items: ChecklistItem[];
  attachments: TimelineAttachment[];
  plan_attachments: TimelineAttachment[];
  gap_after?: GapAfter | null;
  created_at: string;
  updated_at: string;
}

export interface TravelLeg {
  id?: string;
  sequence: number;
  origin_name: string | null;
  destination_name: string | null;
  origin_place: string | null;
  destination_place: string | null;
  depart_at: string | null;
  arrive_at: string | null;
  be_there_at: string | null;
  depart_location_name: string | null;
  arrive_location_name: string | null;
  maps_url: string | null;
  provider_name: string | null;
  reference_code: string | null;
  timezone: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface TimelinePlan {
  id: string;
  trip: string;
  trip_title: string;
  trip_timezone: string;
  type: TimelineItemType;
  location_category: TimelineLocationCertainty;
  title_override: string | null;
  display_title: string;
  generated_title: string;
  description: string | null;
  start_at: string | null;
  end_at: string | null;
  be_there_at: string | null;
  check_in_opens_at: string | null;
  check_in_until_at: string | null;
  check_out_by_at: string | null;
  timezone: string | null;
  location_name: string | null;
  address: string | null;
  maps_url: string | null;
  /** Between the two ends of a transfer. Derived server-side; null for anything else. */
  directions_url: string | null;
  latitude: string | null;
  longitude: string | null;
  place: string | null;
  origin_place: string | null;
  destination_place: string | null;
  origin_item: string | null;
  destination_item: string | null;
  origin_name: string | null;
  destination_name: string | null;
  provider_name: string | null;
  reference_code: string | null;
  cost_amount: string | null;
  cost_currency: string | null;
  payment_status: TimelinePaymentStatus;
  status: TimelineStatus;
  manual_order: number;
  legs: TravelLeg[];
  placements: TimelineOccurrencePlacement[];
  links: TimelineLink[];
  attachments: TimelineAttachment[];
  timeline_items: TimelineItem[];
  trip_access_role: TripAccessRole;
  created_at: string;
  updated_at: string;
}

export interface TimelineResponse {
  trip: Trip;
  items: TimelineItem[];
}

export interface TodayTimelineResponse {
  date: string;
  timezone: string;
  items: TimelineItem[];
}

export interface TripSummary {
  trip: { id: string; title: string };
  next_upcoming_item: {
    id: string;
    title: string;
    type: TimelineItemType;
    start_at: string | null;
    end_at: string | null;
    be_there_at: string | null;
  } | null;
  missing_information: string[];
  tight_gap_warnings: Array<{
    item_id: string;
    next_item_id: string;
    minutes: number;
    text: string;
  }>;
  totals: {
    items: number;
    planned: number;
    booked: number;
    completed: number;
    cancelled: number;
  };
  date_range: {
    start_date: string | null;
    end_date: string | null;
  };
  item_counts_by_type: Record<string, number>;
}

export interface TripOverviewResponse {
  trip: Trip;
  summary: TripSummary;
  items: TimelineItem[];
}

export type PlaceProvider = "custom" | "google";

export interface Place {
  id: string;
  name: string;
  address: string | null;
  locality_name: string | null;
  country_code: string;
  latitude: string | null;
  longitude: string | null;
  provider: PlaceProvider;
  provider_place_id: string;
  provider_formatted_address: string | null;
  provider_locality_name: string | null;
  provider_country_code: string;
  provider_latitude: string | null;
  provider_longitude: string | null;
  provider_types: string[];
  provider_refreshed_at: string | null;
  effective_address: string | null;
  effective_locality_name: string | null;
  effective_country_code: string;
  effective_latitude: string | null;
  effective_longitude: string | null;
  /** IANA id derived from the coordinates, or "" when unknown. */
  timezone: string;
  created_at: string;
  updated_at: string;
}

export type TripPlaceCategory =
  | "city"
  | "airport"
  | "station"
  | "hotel"
  | "venue"
  | "restaurant"
  | "activity"
  | "other";

export interface TripPlace {
  id: string;
  trip: string;
  place: Place;
  label: string;
  notes: string | null;
  category: TripPlaceCategory;
  sequence: number;
  created_at: string;
  updated_at: string;
}

export interface MapsUrlVerification {
  provider: "google" | "apple" | "openstreetmap" | "other";
  status: "coordinates" | "name_only" | "short_url" | "unresolved";
  name: string | null;
  address: string | null;
  latitude: string | null;
  longitude: string | null;
  message: string;
}

export interface TripDestination {
  id: string;
  trip: string;
  place: Place | null;
  label: string;
  country_code: string;
  latitude: string | null;
  longitude: string | null;
  effective_latitude: string | null;
  effective_longitude: string | null;
  sequence: number;
  source: "manual" | "place" | "confirmed_legacy";
  created_at: string;
  updated_at: string;
}

export interface DestinationCandidate {
  place_id: string;
  label: string;
  country_code: string;
  latitude: string;
  longitude: string;
  source_place_name: string;
}

export interface GlobeTrip extends Trip {
  destinations: TripDestination[];
}

export interface GlobeResponse {
  trips: GlobeTrip[];
}

export interface LegacyMapLocation {
  id: string;
  source: "timeline_item";
  title: string;
  location_name: string | null;
  address: string | null;
  latitude: string | null;
  longitude: string | null;
  maps_url: string | null;
}

export interface TripMapDataResponse {
  trip: Trip;
  destinations: TripDestination[];
  places: TripPlace[];
  legacy_locations: LegacyMapLocation[];
}

export interface TripDashboardResponse {
  date: string;
  timezone: string;
  trip: Trip;
  summary: TripSummary;
  today_items: TimelineItem[];
  /** The items on the day after `date`. */
  tomorrow_items: TimelineItem[];
  /** The next moment from now, today or later: what Next up shows. */
  next_item: TimelineItem | null;
  /** The town you are in now ("Valencia"); null when `date` is not today. */
  current_city: string | null;
  /** The check-in moment of the stay covering `date`, on any night of it. */
  current_lodging: TimelineItem | null;
  current_lodging_check_out_at: string | null;
  /** Warnings about items on `date` and the day after only. */
  alerts: TodayAlerts;
}

export interface TodayAlerts {
  start_date: string;
  end_date: string;
  missing_information: Array<{ item_id: string; text: string }>;
  tight_gap_warnings: TripSummary["tight_gap_warnings"];
}

export interface TripWeatherResponse {
  status: "ready" | "unavailable";
  reason?: "no_location" | "provider_error";
  cache_status?: "hit" | "miss";
  location?: {
    latitude: string;
    longitude: string;
    source: { type: string; id: string; label: string };
  };
  current?: {
    temperature: number;
    apparent_temperature: number | null;
    weather_code: number | null;
    wind_speed: number | null;
    observed_at: string | null;
    units: { temperature: string; wind_speed: string };
  };
  fetched_at?: string;
  expires_at?: string;
  attribution: { name: string; url: string | null };
}

export interface MediaAsset {
  id: string;
  trip: string;
  place: string | null;
  place_name: string | null;
  /**
   * Who added this, or null. Null on everything uploaded before the field
   * existed and on anything whose uploader has since deleted their account —
   * not a gap to fill in from `owner`, which follows the trip rather than the
   * person.
   */
  uploaded_by_name: string | null;
  title: string;
  original_filename: string;
  content_type: string;
  media_type: "photo" | "video";
  size_bytes: number;
  width: number | null;
  height: number | null;
  duration_seconds: string | null;
  captured_at: string | null;
  processing_status: "pending" | "processing" | "ready" | "failed";
  processing_error: string;
  processing_started_at: string | null;
  processing_attempts: number;
  /** Which version the uploader chose to store. Nothing keeps the others. */
  compression: "original" | "balanced" | "space_saver";
  download_url: string;
  /** The smaller sizes there are, for `?size=` (`lib/media-url.ts`). A video's is a picture of it. */
  copies: ("small" | "screen")[];
  /** A photo still in line for them. */
  copies_pending: boolean;
  created_at: string;
  updated_at: string;
}

/** A trip's storage, as `GET /trips/{id}/storage/` reports it. */
export interface TripStorage {
  plan: string;
  trip: StorageScope;
  account: StorageScope;
  /** The tighter of the two, so the client never has to work out which binds. */
  remaining_bytes: number;
  is_over: boolean;
  can_upload: boolean;
}

export interface StorageScope {
  used_bytes: number;
  allowance_bytes: number;
  remaining_bytes: number;
}

/** The 409 body when an upload will not fit. Numbers, not a sentence. */
export interface StorageQuotaError {
  code: "storage_quota_exceeded";
  scope: "trip" | "account";
  plan: string;
  used_bytes: number;
  allowance_bytes: number;
  remaining_bytes: number;
  required_bytes: number;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface ApiErrorShape {
  detail?: string;
  errors?: Record<string, unknown>;
  code?: string;
  email?: string | null;
  can_resend?: boolean;
}


/** One person's reminder about one timeline item. */
export interface ItemReminder {
  id: string;
  item: string;
  send_at: string;
  status: "pending" | "sent" | "failed";
  sent_at: string | null;
  error: string;
  created_at: string;
}

/** A browser that has agreed to receive notifications. */
/** A browser that receives this person's reminders (a kvn-notify device). */
export interface PushDevice {
  id: number;
  /** Worked out on the server from the user agent, e.g. "Chrome on Android". */
  name: string;
  endpoint: string;
  user_agent: string;
  /** False once the push service has said this device is gone. */
  active: boolean;
  last_success_at: string | null;
  created_at: string;
}

export interface NotificationSettings {
  reminders_enabled: boolean;
  /** False when the server has no push keys, so nothing can be delivered. */
  push_configured: boolean;
  devices: PushDevice[];
}


/** What deleting this account would do, named trip by trip. */
export interface AccountDeletionImpact {
  trips_transferred: { id: string; title: string; successor: string }[];
  trips_deleted: { id: string; title: string; shared_with: number }[];
  memberships: number;
  media_count: number;
  media_bytes: number;
  /** Photos added to other people's shared trips. These survive the deletion. */
  media_kept_on_shared_trips: number;
}

export interface AccountDeletionState {
  pending: boolean;
  scheduled_for: string | null;
  impact: AccountDeletionImpact;
}

export interface AccountExportState {
  id?: string;
  status: "pending" | "processing" | "ready" | "failed" | null;
  size_bytes?: number;
  expires_at?: string;
  created_at?: string;
}

/** One booking found by `GET /trips/search/`. */
export interface TripSearchResult {
  plan_id: string | null;
  /** The booking's first moment, which its page opens on. */
  item_id: string | null;
  type: TimelineItemType;
  title: string;
  matched_field: "reference" | "provider" | "title" | "place";
  matched_value: string;
  at: string | null;
}

export interface TripSearchResponse {
  query: string;
  groups: Array<{
    trip: { id: string; title: string; main_location: string | null; start_date: string | null; end_date: string | null };
    /** The trip itself matched (title, main location or a destination). */
    trip_matched: boolean;
    results: TripSearchResult[];
  }>;
  truncated: boolean;
}
