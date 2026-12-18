import type { Place } from "@/lib/pune";
import { inPune } from "@/lib/pune";

export interface AddressPlace extends Place {
  /** Extra context like the suburb/road, shown under the name. */
  detail?: string;
}

/** Free-text address search limited to Pune (OpenStreetMap Nominatim). */
export async function searchAddress(q: string, signal?: AbortSignal): Promise<AddressPlace[]> {
  const s = q.trim();
  if (s.length < 3) return [];
  const url = new URL("https://nominatim.openstreetmap.org/search");
  // Appending "Pune" makes the geocoder prefer Pune matches over same-named places elsewhere.
  url.searchParams.set("q", `${s}, Pune, Maharashtra`);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "8");
  url.searchParams.set("countrycodes", "in");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("viewbox", "73.5,18.9,74.2,18.3");
  url.searchParams.set("bounded", "1");
  const res = await fetch(url, { signal: signal ?? null, headers: { "Accept-Language": "en" } });
  if (!res.ok) return [];
  const rows = (await res.json()) as { display_name: string; lat: string; lon: string }[];
  const seen = new Set<string>();
  const out: AddressPlace[] = [];
  for (const r of rows) {
    const lat = Number(r.lat);
    const lng = Number(r.lon);
    if (!inPune(lat, lng)) continue;
    const parts = r.display_name.split(",").map((p) => p.trim()).filter(Boolean);
    const name = parts.slice(0, 2).join(", ");
    if (!name) continue;
    // Drop near-duplicates (same name or same spot within ~100 m).
    const key = `${name.toLowerCase()}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
    if (seen.has(key) || out.some((p) => p.name === name && Math.abs(p.lat - lat) < 0.001 && Math.abs(p.lng - lng) < 0.001)) continue;
    seen.add(key);
    const detail = parts.slice(2, 5).filter((p) => !/^\d{6}$/.test(p)).join(", ");
    out.push(detail ? { name, lat, lng, detail } : { name, lat, lng });
    if (out.length >= 6) break;
  }
  return out;
}
