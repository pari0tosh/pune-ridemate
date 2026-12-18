export type Place = { name: string; lat: number; lng: number };

export const PUNE_CENTER: [number, number] = [18.5204, 73.8567];
export const PUNE_BOUNDS: [[number, number], [number, number]] = [
  [18.3, 73.5],
  [18.9, 74.2],
];

export const PUNE_PLACES: Place[] = [
  { name: "Hinjewadi Phase 1", lat: 18.5913, lng: 73.7389 },
  { name: "Hinjewadi Phase 2", lat: 18.5869, lng: 73.7032 },
  { name: "Hinjewadi Phase 3", lat: 18.5835, lng: 73.6855 },
  { name: "Wakad", lat: 18.5987, lng: 73.7652 },
  { name: "Baner", lat: 18.559, lng: 73.7868 },
  { name: "Balewadi High Street", lat: 18.5705, lng: 73.7742 },
  { name: "Aundh", lat: 18.558, lng: 73.8075 },
  { name: "Pashan", lat: 18.5362, lng: 73.795 },
  { name: "Kothrud", lat: 18.5074, lng: 73.8077 },
  { name: "Deccan Gymkhana", lat: 18.5167, lng: 73.8411 },
  { name: "FC Road", lat: 18.5236, lng: 73.8412 },
  { name: "Shivajinagar", lat: 18.5308, lng: 73.8475 },
  { name: "Pune Station", lat: 18.5289, lng: 73.8744 },
  { name: "Swargate", lat: 18.5018, lng: 73.8636 },
  { name: "Camp (MG Road)", lat: 18.5167, lng: 73.8789 },
  { name: "Koregaon Park", lat: 18.5362, lng: 73.894 },
  { name: "Kalyani Nagar", lat: 18.5463, lng: 73.9033 },
  { name: "Yerawada", lat: 18.5529, lng: 73.8797 },
  { name: "Viman Nagar", lat: 18.5679, lng: 73.9143 },
  { name: "Pune Airport", lat: 18.5821, lng: 73.9197 },
  { name: "Kharadi", lat: 18.5515, lng: 73.9348 },
  { name: "EON IT Park", lat: 18.5524, lng: 73.9497 },
  { name: "Wagholi", lat: 18.5808, lng: 73.9787 },
  { name: "Hadapsar", lat: 18.5089, lng: 73.926 },
  { name: "Magarpatta", lat: 18.5146, lng: 73.9264 },
  { name: "Kondhwa", lat: 18.4636, lng: 73.8946 },
  { name: "Katraj", lat: 18.4529, lng: 73.8652 },
  { name: "Sinhagad Road", lat: 18.4775, lng: 73.8217 },
  { name: "Warje", lat: 18.4814, lng: 73.8027 },
  { name: "Bavdhan", lat: 18.5157, lng: 73.7804 },
  { name: "Pimple Saudagar", lat: 18.5987, lng: 73.7978 },
  { name: "Pimpri", lat: 18.6298, lng: 73.7997 },
  { name: "Chinchwad", lat: 18.6446, lng: 73.7915 },
  { name: "Nigdi", lat: 18.6513, lng: 73.7713 },
  { name: "Bhosari", lat: 18.6223, lng: 73.8473 },
  { name: "Vishrantwadi", lat: 18.5732, lng: 73.8784 },
  { name: "Sadashiv Peth", lat: 18.5108, lng: 73.8467 },
  { name: "Senapati Bapat Road", lat: 18.5314, lng: 73.8296 },
];

export function inPune(lat: number, lng: number) {
  return lat >= 18.3 && lat <= 18.9 && lng >= 73.5 && lng <= 74.2;
}

export function searchPlaces(q: string) {
  const s = q.trim().toLowerCase();
  if (!s) return PUNE_PLACES.slice(0, 6);
  return PUNE_PLACES.filter((p) => p.name.toLowerCase().includes(s)).slice(0, 8);
}

export function nearestPlaceName(lat: number, lng: number) {
  let best = PUNE_PLACES[0]!;
  let d = Infinity;
  for (const p of PUNE_PLACES) {
    const dd = km(lat, lng, p.lat, p.lng);
    if (dd < d) {
      d = dd;
      best = p;
    }
  }
  return `Near ${best.name}`;
}

export function km(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

type Trip = { pickup_lat: number; pickup_lng: number; dest_lat: number; dest_lng: number };

/** Distance (km) from point P to segment A→B, flat approximation fine at city scale. */
function distToSegment(p: [number, number], a: [number, number], b: [number, number]) {
  const kx = 104.6; // km per degree lng at Pune latitude
  const ky = 111.0;
  const ax = a[1] * kx, ay = a[0] * ky, bx = b[1] * kx, by = b[0] * ky, px = p[1] * kx, py = p[0] * ky;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Estimated route overlap 0–100: same direction, close pickups, and destination on or near my route. */
export function routeOverlap(me: Trip, other: Trip) {
  const v1: [number, number] = [me.dest_lat - me.pickup_lat, me.dest_lng - me.pickup_lng];
  const v2: [number, number] = [other.dest_lat - other.pickup_lat, other.dest_lng - other.pickup_lng];
  const n1 = Math.hypot(v1[0], v1[1]) || 1e-9;
  const n2 = Math.hypot(v2[0], v2[1]) || 1e-9;
  const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (n1 * n2);
  const direction = Math.max(0, cos);
  const pickupGap = km(me.pickup_lat, me.pickup_lng, other.pickup_lat, other.pickup_lng);
  const pickupScore = Math.max(0, 1 - pickupGap / 6);
  const destGap = Math.min(
    km(me.dest_lat, me.dest_lng, other.dest_lat, other.dest_lng),
    distToSegment([other.dest_lat, other.dest_lng], [me.pickup_lat, me.pickup_lng], [me.dest_lat, me.dest_lng]),
  );
  const destScore = Math.max(0, 1 - destGap / 5);
  return Math.round((direction * 0.35 + pickupScore * 0.3 + destScore * 0.35) * 100);
}

/** Position (0..1) of p projected onto segment a→b, plus distance in km. */
function project(p: [number, number], a: [number, number], b: [number, number]) {
  const kx = 104.6, ky = 111.0;
  const ax = a[1] * kx, ay = a[0] * ky, bx = b[1] * kx, by = b[0] * ky, px = p[1] * kx, py = p[0] * ky;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return { t, d: Math.hypot(px - (ax + t * dx), py - (ay + t * dy)) };
}

/** True when trip `inner` lies along trip `outer`'s route (same direction, both ends near the path). */
function along(inner: Trip, outer: Trip, maxKm: number) {
  const a: [number, number] = [outer.pickup_lat, outer.pickup_lng];
  const b: [number, number] = [outer.dest_lat, outer.dest_lng];
  const s = project([inner.pickup_lat, inner.pickup_lng], a, b);
  const e = project([inner.dest_lat, inner.dest_lng], a, b);
  return s.d <= maxKm && e.d <= maxKm && e.t >= s.t;
}

/** Strict "on your way" check: one trip sits on the other's route, going the same way. */
export function onRoute(me: Trip, other: Trip, maxKm = 2.5) {
  return along(me, other, maxKm) || along(other, me, maxKm);
}

export type Slot = { id: string; label: string; startH: number; startM: number };
export const SLOTS: Slot[] = [
  { id: "s0830", label: "8:30 – 9:00 AM", startH: 8, startM: 30 },
  { id: "s0900", label: "9:00 – 9:30 AM", startH: 9, startM: 0 },
  { id: "s1730", label: "5:30 – 6:00 PM", startH: 17, startM: 30 },
  { id: "s1800", label: "6:00 – 6:30 PM", startH: 18, startM: 0 },
];

/** Next occurrence (today or tomorrow) of a slot start time. */
export function slotStart(slot: Slot, now = new Date()) {
  const d = new Date(now);
  d.setHours(slot.startH, slot.startM, 0, 0);
  if (d.getTime() + 30 * 60000 < now.getTime()) d.setDate(d.getDate() + 1);
  return d;
}

/** Whether a ride departure matches the selected time window. */
export function timeMatches(mode: "now" | "scheduled", target: Date, departAt: Date, now = new Date()) {
  if (mode === "now") {
    const diff = departAt.getTime() - now.getTime();
    return diff >= -5 * 60000 && diff <= 20 * 60000;
  }
  return Math.abs(departAt.getTime() - target.getTime()) <= 30 * 60000;
}

export const AVATARS = ["🦊", "🐼", "🐯", "🦉", "🐨", "🐸", "🦁", "🐧", "🐙", "🦄", "🐝", "🐳"];

export const TAXI_APPS = [
  { name: "Rapido", url: "https://www.rapido.bike/" },
  { name: "Ola", url: "https://book.olacabs.com/" },
  { name: "Uber", url: "https://m.uber.com/looking" },
];
