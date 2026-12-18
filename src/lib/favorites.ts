import type { Place } from "@/lib/pune";

const KEY = "rm-fav-places";
const MAX = 12;

export function loadFavorites(): Place[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const rows = JSON.parse(raw) as Place[];
    return Array.isArray(rows) ? rows.filter((p) => p && typeof p.name === "string" && typeof p.lat === "number" && typeof p.lng === "number") : [];
  } catch {
    return [];
  }
}

export function isFavorite(favs: Place[], p: Place): boolean {
  return favs.some((f) => f.name === p.name && Math.abs(f.lat - p.lat) < 0.001 && Math.abs(f.lng - p.lng) < 0.001);
}

/** Toggles a place; returns the new list (also persisted). */
export function toggleFavorite(favs: Place[], p: Place): Place[] {
  const next = isFavorite(favs, p)
    ? favs.filter((f) => !(f.name === p.name && Math.abs(f.lat - p.lat) < 0.001 && Math.abs(f.lng - p.lng) < 0.001))
    : [{ name: p.name, lat: p.lat, lng: p.lng }, ...favs].slice(0, MAX);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}
