export type Gender = "woman" | "man" | "other" | "prefer_not_to_say";
export type ReportReason = "spam" | "fake_ride" | "harassment" | "safety" | "other";

export type Profile = {
  id: string;
  display_name: string;
  avatar: string;
  gender: Gender | null;
  phone: string;
  phone_verified: boolean;
  created_at: string;
  updated_at: string;
};

export type Ride = {
  id: string;
  owner_id: string;
  name: string;
  avatar: string;
  pickup_name: string;
  pickup_lat: number;
  pickup_lng: number;
  dest_name: string;
  dest_lat: number;
  dest_lng: number;
  mode: string;
  depart_at: string;
  slot_label: string | null;
  seats: number;
  gender_pref: string;
  vehicle_type: string | null;
  status: string;
  meeting_point: string | null;
  fare_note: string | null;
  created_at: string;
};

export type RideRequest = {
  id: string;
  ride_id: string;
  requester_id: string;
  owner_id: string;
  requester_name: string;
  requester_avatar: string;
  status: "pending" | "accepted" | "declined" | "cancelled";
  message: string | null;
  created_at: string;
  updated_at: string;
};

export type ChatMessage = {
  id: string;
  request_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export const PROFILE_COLUMNS =
  "id, display_name, avatar, gender, phone, phone_verified, created_at, updated_at" as const;

export const RIDE_PUBLIC_COLUMNS =
  "id, owner_id, name, avatar, pickup_name, pickup_lat, pickup_lng, dest_name, dest_lat, dest_lng, mode, depart_at, slot_label, seats, gender_pref, vehicle_type, status, meeting_point, fare_note, created_at" as const;

export const REQUEST_COLUMNS =
  "id, ride_id, requester_id, owner_id, requester_name, requester_avatar, status, message, created_at, updated_at" as const;

export const CHAT_COLUMNS = "id, request_id, sender_id, body, created_at" as const;

export const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: "woman", label: "Woman" },
  { value: "man", label: "Man" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: "spam", label: "Spam or fake listing" },
  { value: "fake_ride", label: "Fake ride / no-show" },
  { value: "harassment", label: "Harassment or abuse" },
  { value: "safety", label: "Safety concern" },
  { value: "other", label: "Other" },
];

export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

export function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}
