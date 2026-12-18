import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, LocateFixed, MapPin, Flag, Moon, Sun, Clock, Zap, Search, Plus, Venus, Mars, Armchair, Phone, Users, Star, Share2, Bell, BellOff } from "lucide-react";
import { toast } from "sonner";
import { InstallPrompt } from "@/components/InstallPrompt";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { manualDeparture, type DepartureTime } from "@/lib/departure";
import { searchAddress } from "@/lib/geocode";
import { isFavorite, loadFavorites, toggleFavorite } from "@/lib/favorites";
import { callLink, newGuestId, normalizePhone, whatsappLink } from "@/lib/contact";
import { VEHICLES, parseVehicle, vehicleLabel, type VehicleType } from "@/lib/vehicle";
import {
  AVATARS, SLOTS, type Place, inPune, nearestPlaceName, routeOverlap, onRoute, searchPlaces, slotStart, timeMatches,
} from "@/lib/pune";


type Ride = {
  id: string; guest_id: string; name: string; avatar: string;
  pickup_name: string; pickup_lat: number; pickup_lng: number;
  dest_name: string; dest_lat: number; dest_lng: number;
  mode: string; depart_at: string; slot_label: string | null;
  seats: number; women_only: boolean; phone: string | null;
  gender_pref: string;
  vehicle_type: string | null;
};
type Guest = { id: string; name: string; avatar: string; phone?: string | undefined };
type TimeSel = DepartureTime;

/** Rides stay listed until an hour after their departure time. */
const EXPIRE_MS = 60 * 60000;
type AlertRoute = { pickup_lat: number; pickup_lng: number; dest_lat: number; dest_lng: number; label: string };

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

export function RideExperience({ results = false, showAll = false }: { results?: boolean; showAll?: boolean }) {
  const navigate = useNavigate();
  const [mounted, setMounted] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [guest, setGuest] = useState<Guest | null>(null);
  const [pickup, setPickup] = useState<Place | null>(null);
  const [dest, setDest] = useState<Place | null>(null);
  const [time, setTime] = useState<TimeSel>({ kind: "now" });
  const [rides, setRides] = useState<Ride[]>([]);
  const [myRideId, setMyRideId] = useState<string | null>(null);
  const [seats, setSeats] = useState(3);
  const [vehicleType, setVehicleType] = useState<VehicleType | null>(null);
  const [genderPref, setGenderPref] = useState<"both" | "women" | "men">("both");
  const [genderFilter, setGenderFilter] = useState<"women" | "men" | null>(null);
  const [tick, setTick] = useState(0);
  const [alertRoute, setAlertRoute] = useState<AlertRoute | null>(null);
  const alertRef = useRef<AlertRoute | null>(null);
  const guestIdRef = useRef<string | undefined>(undefined);
  useEffect(() => { alertRef.current = alertRoute; }, [alertRoute]);
  useEffect(() => { guestIdRef.current = guest?.id; }, [guest?.id]);

  useEffect(() => {
    setMounted(true);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const t = (localStorage.getItem("rm-theme") as "dark" | "light") || "dark";
    setTheme(t);
    const g = localStorage.getItem("rm-guest");
    if (g) setGuest(JSON.parse(g));
    setMyRideId(localStorage.getItem("rm-ride"));
    try { const a = localStorage.getItem("rm-alert"); if (a) setAlertRoute(JSON.parse(a)); } catch { localStorage.removeItem("rm-alert"); }
    const draft = sessionStorage.getItem("rm-search");
    if (draft) {
      try {
        const saved = JSON.parse(draft);
        setPickup(saved.pickup ?? null);
        setDest(saved.dest ?? null);
        setTime(saved.time ?? { kind: "now" });
        setSeats(saved.seats ?? 3);
        setVehicleType(parseVehicle(saved.vehicleType));
        setGenderPref(saved.genderPref ?? (saved.womenOnly ? "women" : "both"));
      } catch { sessionStorage.removeItem("rm-search"); }
    }
    const iv = setInterval(() => setTick((x) => x + 1), 60000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
    document.documentElement.classList.toggle("dark", theme === "dark");
    if (mounted) localStorage.setItem("rm-theme", theme);
  }, [theme, mounted]);

  // Live rides
  useEffect(() => {
    const since = new Date(Date.now() - EXPIRE_MS).toISOString();
    supabase.from("rides").select("*").gte("depart_at", since).order("depart_at").then(({ data }) => data && setRides(data));
    const ch = supabase
      .channel("live")
      .on("postgres_changes", { event: "*", schema: "public", table: "rides" }, (p) => {
        if (p.eventType === "DELETE") setRides((r) => r.filter((x) => x.id !== (p.old as Ride).id));
        else if ((p.new as Ride)?.id && (p.new as Ride).depart_at) {
          const nr = p.new as Ride;
          const a = alertRef.current;
          if (p.eventType === "INSERT" && a && nr.guest_id !== guestIdRef.current && nr.seats > 0 && onRoute(a, nr)) notifyRide(nr);
          setRides((r) => [...r.filter((x) => x.id !== (p.new as Ride).id), p.new as Ride]);
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  function notifyRide(r: Ride) {
    const msg = `${r.name}: ${r.pickup_name} → ${r.dest_name}`;
    toast("New ride on your route", { description: msg });
    try {
      if ("Notification" in window && Notification.permission === "granted") new Notification("New ride on your route", { body: msg, icon: "/icon-192.png" });
    } catch { /* some Android browsers block page notifications */ }
  }

  async function toggleAlert() {
    if (alertRoute) { setAlertRoute(null); localStorage.removeItem("rm-alert"); toast("Ride alerts off"); return; }
    if (!pickup || !dest) { toast("Set start point and destination first"); return; }
    const a: AlertRoute = { pickup_lat: pickup.lat, pickup_lng: pickup.lng, dest_lat: dest.lat, dest_lng: dest.lng, label: `${pickup.name} → ${dest.name}` };
    setAlertRoute(a); localStorage.setItem("rm-alert", JSON.stringify(a));
    try { if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission(); } catch { /* ignore */ }
    toast("Alert on", { description: "We'll tell you when a new ride on this route appears while the app is open." });
  }

  function shareRide(r: Ride) {
    const link = `${window.location.origin}/rides?all=true`;
    const text = `🚗 Ride sharing on Pune RideMate: ${r.pickup_name} → ${r.dest_name}, ${r.mode === "now" ? "leaving now" : fmtTime(r.depart_at)}. ${vehicleLabel(r.vehicle_type)} · ${r.seats} seat${r.seats === 1 ? "" : "s"} left. Join here: ${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  // Geolocation pickup
  const locate = useCallback(() => {
    if (!navigator.geolocation) { toast.error("Location not available on this device"); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        if (!inPune(lat, lng)) { toast("You seem to be outside Pune — pick your start point manually."); return; }
        setPickup({ name: nearestPlaceName(lat, lng), lat, lng });
      },
      () => toast("Couldn't get your location — search for your start point instead."),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, []);
  useEffect(() => { if (guest && !pickup) locate(); }, [guest]); // eslint-disable-line react-hooks/exhaustive-deps

  const target = useMemo(() => {
    if (time.kind === "now") return new Date();
    if (time.kind === "slot") {
      const slot = SLOTS.find((s) => s.id === time.id);
      return slot ? slotStart(slot) : new Date();
    }
    return manualDeparture(time.time);
  }, [time]);
  const mode = time.kind === "now" ? "now" : "scheduled";

  const [searched, setSearched] = useState(results && !showAll);

  function openResults(all: boolean) {
    sessionStorage.setItem("rm-search", JSON.stringify({ pickup, dest, time, seats, genderPref, vehicleType }));
    void navigate({ to: "/rides", search: { all } });
  }

  function searchRides() {
    if (!pickup || !dest) { toast("Set start point and destination first"); return; }
    if (!target) { toast("Enter your departure time first"); return; }
    openResults(false);
  }
  const matches = useMemo(() => {
    const now = Date.now();
    return rides
      .filter((r) => new Date(r.depart_at).getTime() > now - EXPIRE_MS)
      .filter((r) => r.seats > 0 || r.guest_id === guest?.id)
      .filter((r) => !genderFilter || r.gender_pref === genderFilter)
      .filter((r) => !searched || r.guest_id === guest?.id || timeMatches(mode, target ?? new Date(), new Date(r.depart_at), new Date()))
      .map((r) => {
        const me = pickup && dest ? { pickup_lat: pickup.lat, pickup_lng: pickup.lng, dest_lat: dest.lat, dest_lng: dest.lng } : null;
        const mine = r.guest_id === guest?.id;
        return { r, mine, ok: !me || mine || onRoute(me, r), overlap: me && !mine ? routeOverlap(me, r) : null };
      })
      .filter((x) => !searched || x.mine || x.ok)
      .map(({ r, overlap }) => ({ r, overlap }))
      .sort((a, b) => (b.overlap ?? -1) - (a.overlap ?? -1) || a.r.depart_at.localeCompare(b.r.depart_at));
  }, [rides, guest?.id, mode, target, pickup, dest, searched, genderFilter, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const myRide = rides.find((r) => r.id === myRideId);

  function saveGuest(g: Guest) {
    setGuest(g); localStorage.setItem("rm-guest", JSON.stringify(g));
  }

  /** Ask for (or update) my WhatsApp number. Returns the saved number, or null if skipped. */
  function askPhone(reason?: string): string | null {
    if (!guest) return null;
    const input = window.prompt(
      reason ?? "Your WhatsApp number (shown on your ride so others can contact you). Leave empty to remove.",
      guest.phone ? guest.phone.replace(/^91/, "") : "",
    );
    if (input === null) return guest.phone ?? null;
    if (!input.trim()) { saveGuest({ ...guest, phone: undefined }); return null; }
    const p = normalizePhone(input);
    if (!p) { toast.error("That doesn't look like a 10-digit mobile number"); return guest.phone ?? null; }
    saveGuest({ ...guest, phone: p });
    if (myRideId) supabase.from("rides").update({ phone: p }).eq("id", myRideId).then(({ error }) => { if (error) toast.error("Couldn't save your number on the ride"); });
    toast.success("Number saved");
    return p;
  }

  async function postRide() {
    if (!guest || !pickup || !dest) { toast("Set your start point and destination first"); return; }
    if (!target) { toast("Enter your departure time first"); return; }
    if (!vehicleType) { toast("Choose 2-wheeler, 4-wheeler, or Auto before publishing"); return; }
    const phone = guest.phone ?? askPhone("Add your WhatsApp number so riders can contact you directly (optional).");
    const notice = phone
      ? `Your WhatsApp number (+${phone}) will be visible to ANYONE using Pune RideMate while this ride is live (up to 2 hours after departure).\n\nPublish this ride?`
      : "Your ride will be visible to anyone using Pune RideMate while it is live. No phone number is attached, so riders can't contact you directly.\n\nPublish this ride?";
    if (!window.confirm(`Vehicle: ${vehicleLabel(vehicleType)}\n\n${notice}`)) { toast("Ride not published"); return; }
    const slotLabel = time.kind === "slot" ? SLOTS.find((s) => s.id === time.id)?.label ?? null : time.kind === "custom" ? `Around ${fmtTime(target.toISOString())}` : null;
    const departAt = time.kind === "now" ? new Date(Date.now() + 10 * 60000) : target;
    const { data, error } = await supabase.from("rides").insert({
      guest_id: guest.id, name: guest.name, avatar: guest.avatar,
      pickup_name: pickup.name.slice(0, 120), pickup_lat: pickup.lat, pickup_lng: pickup.lng,
      dest_name: dest.name.slice(0, 120), dest_lat: dest.lat, dest_lng: dest.lng,
      mode, depart_at: departAt.toISOString(), slot_label: slotLabel, seats,
      women_only: genderPref === "women", gender_pref: genderPref, phone, vehicle_type: vehicleType,
    }).select().single();
    if (error || !data) { toast.error("Couldn't post your ride. Try again."); return; }
    if (myRideId) await supabase.from("rides").delete().eq("id", myRideId);
    setMyRideId(data.id); localStorage.setItem("rm-ride", data.id);
    toast.success("You're visible to other commuters");
    openResults(true);
  }

  async function changeSeats(r: Ride, delta: number) {
    const next = Math.max(0, Math.min(3, r.seats + delta));
    if (next === r.seats) return;
    setRides((list) => list.map((x) => (x.id === r.id ? { ...x, seats: next } : x)));
    const { error } = await supabase.from("rides").update({ seats: next }).eq("id", r.id);
    if (error) toast.error("Couldn't update seats");
  }

  async function editTime(r: Ride) {
    const cur = new Date(r.depart_at);
    const def = `${String(cur.getHours()).padStart(2, "0")}:${String(cur.getMinutes()).padStart(2, "0")}`;
    const input = window.prompt("New departure time (24h, e.g. 09:30)", def);
    if (input === null) return;
    const d = manualDeparture(input.trim());
    if (!d) { toast.error("Enter a time like 09:30"); return; }
    const patch = { depart_at: d.toISOString(), mode: "scheduled", slot_label: fmtTime(d.toISOString()) };
    setRides((list) => list.map((x) => (x.id === r.id ? { ...x, ...patch } : x)));
    const { error } = await supabase.from("rides").update(patch).eq("id", r.id);
    if (error) toast.error("Couldn't update time"); else toast.success("Ride time updated");
  }

  async function cancelRide() {
    if (!myRideId) return;
    await supabase.from("rides").delete().eq("id", myRideId);
    setMyRideId(null); localStorage.removeItem("rm-ride");
  }

  if (!mounted) return <div className="h-dvh bg-background" />;
  if (!guest) return <Welcome onDone={saveGuest} />;

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <InstallPrompt />
      <div className="mx-auto max-w-xl space-y-4 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
        <header className="flex items-center justify-between">
          <h1 className="text-xl font-bold tracking-tight">Pune <span className="text-primary">RideMate</span></h1>
          <div className="flex items-center gap-1">
            <span className="max-w-[9rem] truncate text-sm text-muted-foreground">{guest.avatar} {guest.name}</span>
            <Button size="icon" variant="ghost" className="size-8" aria-label="My WhatsApp number" onClick={() => askPhone()}>
              <Phone className={`size-4 ${guest.phone ? "text-primary" : ""}`} />
            </Button>
            <Button size="icon" variant="ghost" className="size-8" aria-label="Toggle theme"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>
          </div>
        </header>

        {!results && <section className="space-y-3 rounded-2xl border border-border bg-card p-3 shadow-lg">
          <div className="relative z-20 divide-y divide-border rounded-xl border border-border">
            <PlaceSearch icon={<MapPin className="size-4 text-primary" />} placeholder="From — start point in Pune" value={pickup} onChange={setPickup}
              action={<Button size="icon" variant="ghost" className="size-8" onClick={locate} aria-label="Use my location"><LocateFixed className="size-4" /></Button>} />
            <PlaceSearch icon={<Flag className="size-4 text-primary" />} placeholder="Where to? e.g. Hinjewadi, Kharadi" value={dest} onChange={setDest} />
          </div>
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-widest text-muted-foreground">When are you leaving?</p>
            <div className="mb-3 grid grid-cols-2 gap-2">
              <Button variant={time.kind === "now" ? "default" : "secondary"} className="h-12" onClick={() => setTime({ kind: "now" })}><Zap className="size-4" /> Leave now</Button>
              <Button variant={time.kind !== "now" ? "default" : "secondary"} className="h-12" onClick={() => setTime({ kind: "custom", time: "" })}><Clock className="size-4" /> Set time</Button>
            </div>
            {time.kind === "custom" && <div className="mb-3 space-y-1.5">
              <label htmlFor="departure-time" className="text-sm font-medium">Departure time</label>
              <Input id="departure-time" type="time" aria-label="Departure time" className="h-12 w-full min-w-0 text-base" value={time.time} onChange={(e) => setTime({ kind: "custom", time: e.target.value })} />
              {target && <p className="text-xs text-muted-foreground">{target.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })} · {fmtTime(target.toISOString())}</p>}
            </div>}
            <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">
              {SLOTS.map((s) => (
                <Pill key={s.id} active={time.kind === "slot" && time.id === s.id} onClick={() => setTime({ kind: "slot", id: s.id })}>{s.label}</Pill>
              ))}
            </div>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium uppercase tracking-widest text-muted-foreground">Vehicle</legend>
            <div className="grid grid-cols-3 gap-2">
              {VEHICLES.map((vehicle) => (
                <Button key={vehicle.value} type="button" variant={vehicleType === vehicle.value ? "default" : "secondary"}
                  className="h-12 min-w-0 gap-1 px-1 text-xs sm:text-sm" aria-pressed={vehicleType === vehicle.value}
                  onClick={() => setVehicleType(vehicle.value)}>
                  <span aria-hidden="true">{vehicle.icon}</span> {vehicle.label}
                </Button>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-xs font-medium uppercase tracking-widest text-muted-foreground"><Armchair className="size-3.5" /> Seats to share</span>
            {[1, 2, 3].map((n) => (
              <button key={n} onClick={() => setSeats(n)} aria-label={`${n} seats`}
                className={`size-8 rounded-full border text-sm font-bold ${seats === n ? "border-primary bg-primary text-primary-foreground" : "border-border bg-secondary"}`}>{n}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-xs font-medium uppercase tracking-widest text-muted-foreground"><Users className="size-3.5" /> Who can join</span>
            {([["both", "Everyone"], ["women", "Women only"], ["men", "Men only"]] as const).map(([v, label]) => (
              <button key={v} onClick={() => setGenderPref(v)}
                className={`rounded-full border px-3 py-1.5 text-sm font-medium ${genderPref === v ? "border-primary bg-primary text-primary-foreground" : "border-border bg-secondary"}`}>
                {v === "women" && <Venus className="mr-1 inline size-3.5" />}{v === "men" && <Mars className="mr-1 inline size-3.5" />}{label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-11" onClick={searchRides}>
              <Search className="size-4" /> Search rides
            </Button>
            {myRide ? (
              <Button variant="secondary" className="h-11" onClick={cancelRide}>Stop my ride</Button>
            ) : (
              <Button variant="secondary" className="h-11" onClick={postRide}><Plus className="size-4" /> Create ride</Button>
            )}
          </div>
        </section>}

        {results && <section className="space-y-2">
          <Button variant="ghost" className="px-0" onClick={() => void navigate({ to: "/" })}><ArrowLeft className="size-4" /> Back to search</Button>
          {pickup && dest && <div className="border-b border-border pb-3">
            <p className="font-medium break-words">{pickup.name} → {dest.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">{time.kind === "now" ? "Leave now" : target ? `${target.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · ${fmtTime(target.toISOString())}` : "Scheduled"}</p>
          </div>}
          {myRide && <Button variant="secondary" size="sm" onClick={cancelRide}>Stop my ride</Button>}
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-lg font-bold">{searched ? "Rides matching your search" : "All ongoing ride requests"}</h2>
              <p className="text-xs text-muted-foreground">{matches.length} live · updates instantly</p>
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant={genderFilter === "women" ? "default" : "ghost"} onClick={() => setGenderFilter(genderFilter === "women" ? null : "women")}><Venus className="size-4" /> Women</Button>
              <Button size="sm" variant={genderFilter === "men" ? "default" : "ghost"} onClick={() => setGenderFilter(genderFilter === "men" ? null : "men")}><Mars className="size-4" /> Men</Button>
              {searched && <Button size="sm" variant="ghost" onClick={() => setSearched(false)}>Show all</Button>}
            </div>
          </div>
          {pickup && dest && (
            <Button size="sm" variant={alertRoute ? "default" : "secondary"} className="w-full" onClick={() => void toggleAlert()}>
              {alertRoute ? <><BellOff className="size-4" /> Stop alerts for {alertRoute.label}</> : <><Bell className="size-4" /> Alert me about new rides on this route</>}
            </Button>
          )}
          {matches.length === 0 && (
            <p className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
              {searched ? "No rides match yet. Create your ride so others can contact you." : "No ride requests right now. Create one to get started."}
            </p>
          )}
          {matches.map(({ r, overlap }) => {
            const mine = r.guest_id === guest.id;
            return (
              <article key={r.id} id={`ride-${r.id}`} className={`rounded-2xl border bg-card p-3 ${mine ? "border-primary" : "border-border"}`}>
                <div className="flex items-start gap-3">
                  <div className={`grid size-11 shrink-0 place-items-center rounded-full border-2 text-xl ${r.mode === "now" ? "border-status-now" : "border-status-scheduled"}`}>{r.avatar}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold">{r.name}{mine && <span className="ml-1 text-xs font-medium text-primary">(you)</span>}</h3>
                      {overlap !== null && <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-bold text-primary">{overlap}% match</span>}
                    </div>
                    <p className="text-sm text-muted-foreground">{r.pickup_name} → <span className="text-foreground">{r.dest_name}</span></p>
                    <p className={`text-xs font-medium ${r.mode === "now" ? "text-status-now" : "text-status-scheduled"}`}>
                      {r.mode === "now" ? `Leaving now · ${fmtTime(r.depart_at)}` : `${r.slot_label ?? "Scheduled"} · ${new Date(r.depart_at).toLocaleDateString("en-IN", { weekday: "short" })}`}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                      <span className="rounded-full bg-secondary px-2 py-0.5 font-medium">{vehicleLabel(r.vehicle_type)}</span>
                      <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-medium">
                        <Users className="size-3" /> {r.seats === 0 ? "Full" : `${r.seats} seat${r.seats === 1 ? "" : "s"} left`}
                      </span>
                      {r.gender_pref === "women" && <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-medium text-primary"><Venus className="size-3" /> Women only</span>}
                      {r.gender_pref === "men" && <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-medium text-primary"><Mars className="size-3" /> Men only</span>}
                    </div>
                  </div>
                </div>
                {mine && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 rounded-full bg-secondary px-1">
                      <Button size="sm" variant="ghost" className="h-8 px-2" aria-label="One seat taken" disabled={r.seats === 0} onClick={() => void changeSeats(r, -1)}>−1 seat</Button>
                      <Button size="sm" variant="ghost" className="h-8 px-2" aria-label="One seat free" disabled={r.seats === 3} onClick={() => void changeSeats(r, 1)}>+1</Button>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => void editTime(r)}><Clock className="size-4" /> Edit time</Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void cancelRide()}>Cancel ride</Button>
                  </div>
                )}
                {mine ? (
                  r.phone ? (
                    <p className="mt-2 text-xs text-muted-foreground">Your number is on this ride — riders will WhatsApp or call you.</p>
                  ) : (
                    <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={() => askPhone("Add your WhatsApp number so riders can contact you directly.")}>
                      <Phone className="size-4" /> Add your WhatsApp number
                    </Button>
                  )
                ) : (
                  <ContactButtons phone={r.phone} name={r.name}
                    text={`Hi ${r.name}, I'm ${guest.name} from Pune RideMate. Can I join your ride ${r.pickup_name} → ${r.dest_name} (${vehicleLabel(r.vehicle_type)})?`}
                    missing={`${r.name} hasn't shared a number yet.`} />
                )}
                <Button size="sm" variant="ghost" className="mt-2 w-full" onClick={() => shareRide(r)}>
                  <Share2 className="size-4" /> Share this ride on WhatsApp
                </Button>
              </article>
            );
          })}
        </section>}
      </div>
    </main>
  );
}

function Pill({ active, onClick, children, tone }: { active: boolean; onClick: () => void; children: React.ReactNode; tone?: "now" }) {
  const on = tone === "now" ? "border-status-now bg-status-now text-primary-foreground" : "border-status-scheduled bg-status-scheduled text-primary-foreground";
  return (
    <button onClick={onClick} className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-medium shadow ${active ? on : "glass"}`}>
      {children}
    </button>
  );
}

function PlaceSearch({ icon, placeholder, value, onChange, action }: {
  icon: React.ReactNode; placeholder: string; value: Place | null; onChange: (p: Place) => void; action?: React.ReactNode;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [remote, setRemote] = useState<Place[]>([]);
  const [favs, setFavs] = useState<Place[]>([]);
  useEffect(() => {
    if (q.trim().length < 3) { setRemote([]); return; }
    const ac = new AbortController();
    const t = setTimeout(() => searchAddress(q, ac.signal).then(setRemote).catch(() => {}), 400);
    return () => { clearTimeout(t); ac.abort(); };
  }, [q]);
  const local = searchPlaces(q);
  const results = [...local, ...remote.filter((r) => !local.some((l) => l.name === r.name || (Math.abs(l.lat - r.lat) < 0.001 && Math.abs(l.lng - r.lng) < 0.001)))];
  const needle = q.trim().toLowerCase();
  const favResults = favs.filter((f) => !needle || f.name.toLowerCase().includes(needle))
    .filter((f) => !results.some((r) => r.name === f.name || (Math.abs(r.lat - f.lat) < 0.001 && Math.abs(r.lng - f.lng) < 0.001)));
  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-xl px-2">
        {icon}
        <input className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
          placeholder={placeholder} value={open ? q : value?.name ?? ""}
          onFocus={() => { setQ(""); setFavs(loadFavorites()); setOpen(true); }} onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => setQ(e.target.value)} />
        {action}
      </div>
      {open && (
        <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-2xl">
          {favResults.length > 0 && (
            <>
              <li className="px-3 pt-2 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Favourites</li>
              {favResults.map((p) => (
                <li key={`fav-${p.name}-${p.lat}`} className="flex items-center">
                  <button className="min-w-0 flex-1 rounded-lg px-3 py-3 text-left text-sm hover:bg-accent active:bg-accent" onMouseDown={() => { onChange(p); setOpen(false); }}>
                    {p.name}<span className="text-muted-foreground">, Pune</span>
                  </button>
                  <button aria-label="Remove from favourites" className="shrink-0 p-2 text-primary" onMouseDown={(e) => { e.stopPropagation(); setFavs(toggleFavorite(favs, p)); }}>
                    <Star className="h-4 w-4 fill-current" />
                  </button>
                </li>
              ))}
              {results.length > 0 && <li className="mx-3 my-1 border-t border-border" />}
            </>
          )}
          {results.length === 0 && favResults.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">{q.trim().length < 3 ? "Type an area, street or landmark" : "Searching Pune…"}</li>}
          {results.map((p) => {
            const fav = isFavorite(favs, p);
            return (
            <li key={`${p.name}-${p.lat}`} className="flex items-center">
              <button className="min-w-0 flex-1 rounded-lg px-3 py-3 text-left text-sm hover:bg-accent active:bg-accent" onMouseDown={() => { onChange(p); setOpen(false); }}>
                {p.name}
                {(() => { const d = (p as { detail?: string }).detail; return d
                  ? <span className="block truncate text-xs text-muted-foreground">{d}</span>
                  : <span className="text-muted-foreground">, Pune</span>; })()}
              </button>
              <button aria-label={fav ? "Remove from favourites" : "Save to favourites"} className={`shrink-0 p-2 ${fav ? "text-primary" : "text-muted-foreground"}`}
                onMouseDown={(e) => { e.stopPropagation(); setFavs(toggleFavorite(favs, p)); }}>
                <Star className={`h-4 w-4 ${fav ? "fill-current" : ""}`} />
              </button>
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Welcome({ onDone }: { onDone: (g: Guest) => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatar, setAvatar] = useState<string>(AVATARS[0] ?? "🦊");
  const submit = () => {
    const n = name.trim().slice(0, 30) || `Commuter ${Math.floor(Math.random() * 900 + 100)}`;
    const p = phone.trim() ? normalizePhone(phone) : null;
    if (phone.trim() && !p) { toast.error("Enter a valid 10-digit mobile number, or leave it empty"); return; }
    onDone({ id: newGuestId(), name: n, avatar, phone: p ?? undefined });
  };
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-6 text-foreground">
      <InstallPrompt />
      <div className="w-full max-w-sm space-y-6">
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-primary">Pune RideMate</p>
          <h1 className="mt-2 text-4xl font-bold leading-tight">Same direction?<br />Share the cab.</h1>
          <p className="mt-3 text-muted-foreground">No sign-up. Pick a name and find commuters heading your way across Pune.</p>
        </div>
        <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name, e.g. Rahul" maxLength={30}
          className="h-12 text-base" />
        <div className="space-y-1">
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="WhatsApp number (optional)" inputMode="tel" type="tel"
            maxLength={16} className="h-12 text-base" onKeyDown={(e) => e.key === "Enter" && submit()} />
          <p className="text-xs text-muted-foreground">Shown on your ride so others can WhatsApp or call you directly.</p>
        </div>
        <div className="grid grid-cols-6 gap-2">
          {AVATARS.map((a) => (
            <button key={a} onClick={() => setAvatar(a)} aria-label={`Avatar ${a}`}
              className={`grid aspect-square place-items-center rounded-xl border-2 text-2xl ${avatar === a ? "border-primary bg-secondary" : "border-border"}`}>{a}</button>
          ))}
        </div>
        <Button className="h-12 w-full text-base" onClick={submit}>Start riding</Button>
      </div>
    </main>
  );
}

function ContactButtons({ phone, name, text, missing }: { phone: string | null | undefined; name: string; text: string; missing: string }) {
  if (!phone) return <p className="mt-2 text-xs text-muted-foreground">{missing}</p>;
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <Button asChild size="sm" className="h-10 bg-status-now text-primary-foreground hover:bg-status-now/90">
        <a href={whatsappLink(phone, text)} target="_blank" rel="noreferrer">WhatsApp {name.split(" ")[0]}</a>
      </Button>
      <Button asChild size="sm" variant="secondary" className="h-10">
        <a href={callLink(phone)}>Call</a>
      </Button>
    </div>
  );
}
