import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { PUNE_BOUNDS, PUNE_CENTER } from "@/lib/pune";

export type MapRide = {
  id: string;
  name: string;
  avatar: string;
  mode: string;
  pickup: [number, number];
  dest: [number, number];
};

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export default function RideMap({
  rides,
  me,
  onSelect,
  theme,
}: {
  theme: "dark" | "light";
  rides: MapRide[];
  me: { pickup?: [number, number] | undefined; dest?: [number, number] | undefined };
  onSelect: (id: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current, {
      center: PUNE_CENTER,
      zoom: 12,
      minZoom: 11,
      maxBounds: PUNE_BOUNDS,
      maxBoundsViscosity: 1,
      zoomControl: false,
      attributionControl: true,
    });
    layer.current = L.layerGroup().addTo(map.current);
    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, []);

  const tiles = useRef<L.TileLayer | null>(null);
  useEffect(() => {
    if (!map.current) return;
    tiles.current?.remove();
    tiles.current = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap",
      className: theme === "dark" ? "map-tiles-dark" : "",
    }).addTo(map.current);
  }, [theme]);

  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    const now = cssVar("--status-now");
    const sched = cssVar("--status-scheduled");
    const mine = cssVar("--primary");
    for (const r of rides) {
      const color = r.mode === "now" ? now : sched;
      L.polyline([r.pickup, r.dest], { color, weight: 3, opacity: 0.55, dashArray: "6 6" }).addTo(g);
      L.marker(r.pickup, {
        icon: L.divIcon({
          className: "",
          html: `<div class="ride-pin" style="--pin:${color}">${r.avatar}</div>`,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        }),
      })
        .on("click", () => onSelect(r.id))
        .addTo(g);
    }
    if (me.pickup) {
      L.circleMarker(me.pickup, { radius: 9, color: mine, fillColor: mine, fillOpacity: 1, weight: 3 }).addTo(g);
    }
    if (me.dest) {
      L.circleMarker(me.dest, { radius: 9, color: mine, fillOpacity: 0, weight: 3 }).addTo(g);
      if (me.pickup) {
        L.polyline([me.pickup, me.dest], { color: mine, weight: 5 }).addTo(g);
        map.current?.fitBounds(L.latLngBounds([me.pickup, me.dest]).pad(0.6), { maxZoom: 14 });
      }
    }
  }, [theme, rides, me.pickup?.[0], me.pickup?.[1], me.dest?.[0], me.dest?.[1], onSelect]);

  return <div ref={el} className="absolute inset-0 z-0" />;
}
