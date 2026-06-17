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

export type TimelinePaymentStatus = "unpaid" | "paid" | "partial" | "unknown";
export type TimelineStatus = "planned" | "booked" | "cancelled" | "completed";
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

export interface TimelineItem {
  id: string;
  trip: string;
  trip_title: string;
  trip_timezone: string;
  type: TimelineItemType;
  title: string;
  description: string | null;
  start_at: string | null;
  end_at: string | null;
  be_there_at: string | null;
  timezone: string | null;
  location_name: string | null;
  address: string | null;
  maps_url: string | null;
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
  links: TimelineLink[];
  checklist_items: ChecklistItem[];
  attachments: TimelineAttachment[];
  gap_after?: GapAfter | null;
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
  errors?: Record<string, string[]>;
  code?: string;
  email?: string | null;
  can_resend?: boolean;
}
