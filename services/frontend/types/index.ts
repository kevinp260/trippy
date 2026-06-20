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
  cover_image: string | null;
  owner_username: string;
  access_role: TripAccessRole;
  is_owner: boolean;
  items_count?: number;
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
  timezone: string | null;
  location_name: string | null;
  address: string | null;
  maps_url: string | null;
  latitude: string | null;
  longitude: string | null;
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
  latitude: string | null;
  longitude: string | null;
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
