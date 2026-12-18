import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  Bell,
  BellOff,
  Check,
  Clock,
  Flag,
  LocateFixed,
  MapPin,
  Mars,
  MessageCircle,
  Plus,
  Search,
  Star,
  Users,
  Venus,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell, type NavTab } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { ChatView } from "@/components/ChatView";
import { PlaceSearch } from "@/components/PlaceSearch";
import { ProfilePanel } from "@/components/ProfilePanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRideMateSession } from "@/hooks/useRideMateSession";
import { supabase } from "@/integrations/supabase/client";
import { manualDeparture, type DepartureTime } from "@/lib/departure";
import { loadFavorites } from "@/lib/favorites";
import {
  inPune,
  nearestPlaceName,
  onRoute,
  routeOverlap,
  SLOTS,
  slotStart,
  timeMatches,
  type Place,
} from "@/lib/pune";
import {
  fmtDate,
  fmtTime,
  REQUEST_COLUMNS,
  RIDE_PUBLIC_COLUMNS,
  type Ride,
  type RideRequest,
} from "@/lib/rides";
import { parseVehicle, vehicleLabel, VEHICLES, type VehicleType } from "@/lib/vehicle";

/** Rides stay listed until 1 hour after their departure time. */
const EXPIRE_MS = 60 * 60000;
type AlertRoute = {
  pickup_lat: number;
  pickup_lng: number;
  dest_lat: number;
  dest_lng: number;
  label: string;
};

function computeDepartureDate(time: DepartureTime, dayOffset: 0 | 1): Date | null {
  const baseNow = new Date();
  if (dayOffset === 1) baseNow.setDate(baseNow.getDate() + 1);

  if (time.kind === "now") {
    return new Date(Date.now() + 10 * 60000);
  }
  if (time.kind === "slot") {
    const slot = SLOTS.find((s) => s.id === time.id);
    if (!slot) return null;
    if (dayOffset === 0) return slotStart(slot);
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(slot.startH, slot.startM, 0, 0);
    return d;
  }
  if (dayOffset === 0) return manualDeparture(time.time);
  if (!/^\d{2}:\d{2}$/.test(time.time)) return null;
  const [hours = -1, minutes = -1] = time.time.split(":").map(Number);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

export function RideExperience({
  results = false,
  showAll = false,
}: {
  results?: boolean;
  showAll?: boolean;
}) {
  const navigate = useNavigate();
  const {
    mounted,
    loading: sessionLoading,
    session,
    profile,
    theme,
    setTheme,
    refreshProfile,
    signOut,
  } = useRideMateSession();

  const [activeTab, setActiveTab] = useState<NavTab>("home");
  const [activeChatRequestId, setActiveChatRequestId] = useState<string | null>(null);
  const [engaged, setEngaged] = useState(false);

  const [pickup, setPickup] = useState<Place | null>(null);
  const [dest, setDest] = useState<Place | null>(null);
  const [dayOffset, setDayOffset] = useState<0 | 1>(0);
  const [time, setTime] = useState<DepartureTime>({ kind: "now" });
  const [seats, setSeats] = useState(1);
  const [vehicleType, setVehicleType] = useState<VehicleType | null>(null);
  const [genderPref, setGenderPref] = useState<"both" | "women" | "men">("both");
  const [meetingPoint, setMeetingPoint] = useState("");
  const [fareNote, setFareNote] = useState("");

  const [genderFilter, setGenderFilter] = useState<"women" | "men" | null>(null);
  const [searched, setSearched] = useState(results && !showAll);
  const [rides, setRides] = useState<Ride[]>([]);
  const [requests, setRequests] = useState<RideRequest[]>([]);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [publishedRide, setPublishedRide] = useState<Ride | null>(null);

  const [requestTargetRideId, setRequestTargetRideId] = useState<string | null>(null);
  const [requestMsg, setRequestMsg] = useState("");
  const [editingRideId, setEditingRideId] = useState<string | null>(null);
  const [editingTimeValue, setEditingTimeValue] = useState("09:00");

  const [tick, setTick] = useState(0);
  const [alertRoute, setAlertRoute] = useState<AlertRoute | null>(null);
  const alertRef = useRef<AlertRoute | null>(null);
  const userIdRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    alertRef.current = alertRoute;
  }, [alertRoute]);
  useEffect(() => {
    userIdRef.current = session?.user?.id;
  }, [session?.user?.id]);

  // Restore local preferences & draft
  useEffect(() => {
    if (!mounted) return;
    setEngaged(localStorage.getItem("rm-engaged") === "1");
    try {
      const a = localStorage.getItem("rm-alert");
      if (a) setAlertRoute(JSON.parse(a));
    } catch {
      localStorage.removeItem("rm-alert");
    }
    const draft = sessionStorage.getItem("rm-search");
    if (draft) {
      try {
        const saved = JSON.parse(draft);
        setPickup(saved.pickup ?? null);
        setDest(saved.dest ?? null);
        setDayOffset(saved.dayOffset === 1 ? 1 : 0);
        setTime(saved.time ?? { kind: "now" });
        setSeats(typeof saved.seats === "number" ? saved.seats : 1);
        setVehicleType(parseVehicle(saved.vehicleType));
        setGenderPref(saved.genderPref ?? "both");
        setMeetingPoint(typeof saved.meetingPoint === "string" ? saved.meetingPoint : "");
        setFareNote(typeof saved.fareNote === "string" ? saved.fareNote : "");
      } catch {
        sessionStorage.removeItem("rm-search");
      }
    }
    const iv = setInterval(() => setTick((x) => x + 1), 60000);
    return () => clearInterval(iv);
  }, [mounted]);

  const userId = session?.user?.id;

  const loadData = useCallback(async () => {
    if (!userId) return;
    const since = new Date(Date.now() - EXPIRE_MS).toISOString();

    const [ridesRes, reqRes, blocksRes] = await Promise.all([
      supabase
        .from("rides")
        .select(RIDE_PUBLIC_COLUMNS)
        .or(`owner_id.eq.${userId},and(status.eq.live,depart_at.gte.${since})`)
        .order("depart_at", { ascending: true }),
      supabase
        .from("ride_requests")
        .select(REQUEST_COLUMNS)
        .or(`requester_id.eq.${userId},owner_id.eq.${userId}`)
        .order("created_at", { ascending: false }),
      supabase.from("user_blocks").select("blocked_id").eq("blocker_id", userId),
    ]);

    if (ridesRes.data) setRides(ridesRes.data as Ride[]);
    if (reqRes.data) setRequests(reqRes.data as RideRequest[]);
    if (blocksRes.data) setBlockedIds(blocksRes.data.map((b) => b.blocked_id));
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    void loadData();

    const ch = supabase
      .channel(`live-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "rides" }, (p) => {
        if (p.eventType === "DELETE") {
          setRides((prev) => prev.filter((x) => x.id !== (p.old as Ride).id));
          return;
        }
        const nr = p.new as Ride | undefined;
        if (!nr?.id) return;
        const a = alertRef.current;
        if (
          p.eventType === "INSERT" &&
          a &&
          nr.owner_id !== userIdRef.current &&
          nr.status === "live" &&
          nr.seats > 0 &&
          onRoute(a, nr)
        ) {
          toast("New ride on your route", {
            description: `${nr.name}: ${nr.pickup_name} → ${nr.dest_name}`,
          });
        }
        setRides((prev) => [...prev.filter((x) => x.id !== nr.id), nr]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "ride_requests" }, (p) => {
        if (p.eventType === "DELETE") {
          setRequests((prev) => prev.filter((x) => x.id !== (p.old as RideRequest).id));
          return;
        }
        const nreq = p.new as RideRequest | undefined;
        if (!nreq?.id) return;
        if (p.eventType === "INSERT" && nreq.owner_id === userIdRef.current) {
          toast("New join request", {
            description: `${nreq.requester_name} wants to join your ride.`,
          });
        } else if (
          p.eventType === "UPDATE" &&
          nreq.requester_id === userIdRef.current &&
          nreq.status === "accepted"
        ) {
          toast.success("Request accepted!", {
            description: "You can now chat in the app to coordinate pickup.",
          });
        }
        setRequests((prev) => [nreq, ...prev.filter((x) => x.id !== nreq.id)]);
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(ch);
    };
  }, [userId, loadData]);

  // Geolocation pickup
  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      toast.error("Location not available on this device");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        if (!inPune(lat, lng)) {
          toast("You seem to be outside Pune — pick your start point manually.");
          return;
        }
        setPickup({ name: nearestPlaceName(lat, lng), lat, lng });
      },
      () => toast("Couldn't get your location — search for your start point instead."),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, []);

  const target = useMemo(() => computeDepartureDate(time, dayOffset), [time, dayOffset]);
  const mode = time.kind === "now" && dayOffset === 0 ? "now" : "scheduled";

  function markEngaged() {
    if (!engaged) {
      setEngaged(true);
      try {
        localStorage.setItem("rm-engaged", "1");
      } catch {
        // Ignore
      }
    }
  }

  function saveDraftToSession() {
    sessionStorage.setItem(
      "rm-search",
      JSON.stringify({
        pickup,
        dest,
        dayOffset,
        time,
        seats,
        genderPref,
        vehicleType,
        meetingPoint,
        fareNote,
      }),
    );
  }

  function searchRides() {
    if (!pickup || !dest) {
      toast("Set start point and destination first");
      return;
    }
    if (!target) {
      toast("Enter your departure time first");
      return;
    }
    markEngaged();
    saveDraftToSession();
    setSearched(true);
    void navigate({ to: "/rides", search: { all: false } });
  }

  async function postRide() {
    if (!profile || !userId) return;
    if (!pickup || !dest) {
      toast("Set your start point and destination first");
      return;
    }
    if (!target) {
      toast("Enter your departure time first");
      return;
    }
    if (!vehicleType) {
      toast("Choose 2-wheeler, 4-wheeler, or Auto before creating a ride");
      return;
    }

    const departAt =
      time.kind === "now" && dayOffset === 0 ? new Date(Date.now() + 10 * 60000) : target;
    const slotLabel =
      time.kind === "slot"
        ? (SLOTS.find((s) => s.id === time.id)?.label ?? null)
        : time.kind === "custom"
          ? `Around ${fmtTime(departAt.toISOString())}`
          : null;

    const { data, error } = await supabase
      .from("rides")
      .insert({
        owner_id: userId,
        name: profile.display_name.slice(0, 60),
        avatar: profile.avatar,
        pickup_name: pickup.name.slice(0, 120),
        pickup_lat: pickup.lat,
        pickup_lng: pickup.lng,
        dest_name: dest.name.slice(0, 120),
        dest_lat: dest.lat,
        dest_lng: dest.lng,
        mode,
        depart_at: departAt.toISOString(),
        slot_label: slotLabel,
        seats,
        women_only: genderPref === "women",
        gender_pref: genderPref,
        vehicle_type: vehicleType,
        status: "live",
        meeting_point: meetingPoint.trim().slice(0, 120) || null,
        fare_note: fareNote.trim().slice(0, 120) || null,
      })
      .select(RIDE_PUBLIC_COLUMNS)
      .single();

    if (error || !data) {
      toast.error(error?.message || "Couldn't post your ride. Try again.");
      return;
    }

    markEngaged();
    saveDraftToSession();
    const created = data as Ride;
    setRides((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
    setPublishedRide(created);
    toast.success("Ride published! Riders can request to join.");
  }

  async function changeSeats(r: Ride, delta: number) {
    const next = Math.max(0, Math.min(3, r.seats + delta));
    if (next === r.seats) return;
    setRides((list) => list.map((x) => (x.id === r.id ? { ...x, seats: next } : x)));
    const { error } = await supabase.from("rides").update({ seats: next }).eq("id", r.id);
    if (error) {
      toast.error("Couldn't update seats");
      void loadData();
    }
  }

  async function saveEditedTime(r: Ride) {
    const d = manualDeparture(editingTimeValue.trim());
    if (!d) {
      toast.error("Enter a valid time");
      return;
    }
    const patch = {
      depart_at: d.toISOString(),
      mode: "scheduled",
      slot_label: fmtTime(d.toISOString()),
    };
    const { error } = await supabase.from("rides").update(patch).eq("id", r.id);
    if (error) {
      toast.error("Couldn't update time");
      return;
    }
    setRides((list) => list.map((x) => (x.id === r.id ? { ...x, ...patch } : x)));
    setEditingRideId(null);
    toast.success("Ride time updated");
  }

  async function cancelRideById(rideId: string) {
    const { data, error } = await supabase.rpc("cancel_ride", { ride_id: rideId });
    if (error || !data) {
      toast.error(error?.message || "Couldn't cancel ride");
      return;
    }
    const updated = data as Ride;
    setRides((list) => list.map((x) => (x.id === updated.id ? updated : x)));
    if (publishedRide?.id === updated.id) setPublishedRide(null);
    toast.success("Ride cancelled");
  }

  async function sendJoinRequest(ride: Ride) {
    if (!profile || !userId) return;
    const { data, error } = await supabase
      .from("ride_requests")
      .insert({
        ride_id: ride.id,
        requester_id: userId,
        owner_id: ride.owner_id,
        requester_name: profile.display_name,
        requester_avatar: profile.avatar,
        message: requestMsg.trim().slice(0, 300) || null,
      })
      .select(REQUEST_COLUMNS)
      .single();

    if (error || !data) {
      toast.error(error?.message || "Couldn't send join request");
      return;
    }

    setRequests((prev) => [data as RideRequest, ...prev]);
    setRequestTargetRideId(null);
    setRequestMsg("");
    toast.success("Request sent! You'll be able to chat once accepted.");
  }

  async function acceptRequest(reqId: string) {
    const { data, error } = await supabase.rpc("accept_ride_request", { request_id: reqId });
    if (error || !data) {
      toast.error(error?.message || "Couldn't accept request");
      return;
    }
    const updated = data as RideRequest;
    setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    await loadData();
    toast.success("Request accepted — chat is now open!");
  }

  async function declineRequest(reqId: string) {
    const { data, error } = await supabase.rpc("decline_ride_request", { request_id: reqId });
    if (error || !data) {
      toast.error(error?.message || "Couldn't decline request");
      return;
    }
    const updated = data as RideRequest;
    setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    toast("Request declined");
  }

  async function cancelRequest(reqId: string) {
    const { data, error } = await supabase.rpc("cancel_ride_request", { request_id: reqId });
    if (error || !data) {
      toast.error(error?.message || "Couldn't cancel request");
      return;
    }
    const updated = data as RideRequest;
    setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    await loadData();
    toast("Request cancelled");
  }

  async function unblockUser(blockedId: string) {
    if (!userId) return;
    const { error } = await supabase
      .from("user_blocks")
      .delete()
      .eq("blocker_id", userId)
      .eq("blocked_id", blockedId);
    if (error) {
      toast.error("Couldn't unblock user");
      return;
    }
    setBlockedIds((prev) => prev.filter((id) => id !== blockedId));
    await loadData();
    toast.success("User unblocked");
  }

  function toggleAlert() {
    if (alertRoute) {
      setAlertRoute(null);
      localStorage.removeItem("rm-alert");
      toast("In-app route alerts off");
      return;
    }
    if (!pickup || !dest) {
      toast("Set start point and destination first");
      return;
    }
    const a: AlertRoute = {
      pickup_lat: pickup.lat,
      pickup_lng: pickup.lng,
      dest_lat: dest.lat,
      dest_lng: dest.lng,
      label: `${pickup.name} → ${dest.name}`,
    };
    setAlertRoute(a);
    localStorage.setItem("rm-alert", JSON.stringify(a));
    toast("Alert on", {
      description:
        "You'll see an in-app alert when a new ride on this route appears while the app is open.",
    });
  }

  const myLiveRides = useMemo(() => {
    const now = Date.now();
    return rides.filter(
      (r) =>
        r.owner_id === userId &&
        r.status === "live" &&
        new Date(r.depart_at).getTime() > now - EXPIRE_MS,
    );
  }, [rides, userId, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const myAllRides = useMemo(() => rides.filter((r) => r.owner_id === userId), [rides, userId]);

  const incomingRequests = useMemo(
    () => requests.filter((r) => r.owner_id === userId),
    [requests, userId],
  );

  const outgoingRequests = useMemo(
    () => requests.filter((r) => r.requester_id === userId),
    [requests, userId],
  );

  const pendingIncoming = useMemo(
    () => incomingRequests.filter((r) => r.status === "pending"),
    [incomingRequests],
  );

  const acceptedRequests = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status === "accepted" &&
          !blockedIds.includes(r.owner_id === userId ? r.requester_id : r.owner_id),
      ),
    [requests, blockedIds, userId],
  );

  const matches = useMemo(() => {
    const now = Date.now();
    return rides
      .filter((r) => r.status === "live")
      .filter((r) => new Date(r.depart_at).getTime() > now - EXPIRE_MS)
      .filter((r) => !blockedIds.includes(r.owner_id))
      .filter((r) => r.seats > 0 || r.owner_id === userId)
      .filter((r) => !genderFilter || r.gender_pref === genderFilter)
      .filter(
        (r) =>
          !searched ||
          r.owner_id === userId ||
          timeMatches(mode, target ?? new Date(), new Date(r.depart_at), new Date()),
      )
      .map((r) => {
        const me =
          pickup && dest
            ? {
                pickup_lat: pickup.lat,
                pickup_lng: pickup.lng,
                dest_lat: dest.lat,
                dest_lng: dest.lng,
              }
            : null;
        const mine = r.owner_id === userId;
        return {
          r,
          mine,
          ok: !me || mine || onRoute(me, r),
          overlap: me && !mine ? routeOverlap(me, r) : null,
        };
      })
      .filter((x) => !searched || x.mine || x.ok)
      .map(({ r, overlap }) => ({ r, overlap }))
      .sort(
        (a, b) =>
          (b.overlap ?? -1) - (a.overlap ?? -1) || a.r.depart_at.localeCompare(b.r.depart_at),
      );
  }, [rides, userId, blockedIds, mode, target, pickup, dest, searched, genderFilter, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  function selectTab(tab: NavTab) {
    setActiveChatRequestId(null);
    setActiveTab(tab);
    if (results) {
      void navigate({ to: "/" });
    }
  }

  function openChatForRequest(requestId: string) {
    setActiveChatRequestId(requestId);
    setActiveTab("chats");
    if (results) {
      void navigate({ to: "/" });
    }
  }

  if (!mounted || sessionLoading) {
    return <div className="min-h-dvh bg-background" />;
  }

  if (!session || !profile) {
    return <AuthGate onAuthenticated={refreshProfile} />;
  }

  const activeChatReq = activeChatRequestId
    ? (acceptedRequests.find((r) => r.id === activeChatRequestId) ?? null)
    : null;
  const activeChatRide = activeChatReq
    ? (rides.find((r) => r.id === activeChatReq.ride_id) ?? null)
    : null;

  const favPlaces = loadFavorites();

  return (
    <AppShell
      profile={profile}
      theme={theme}
      onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
      activeTab={results ? "home" : activeTab}
      onSelectTab={selectTab}
      pendingIncomingCount={pendingIncoming.length}
      acceptedChatCount={acceptedRequests.length}
      showInstallPrompt={engaged}
    >
      {/* RESULTS ROUTE (/rides) */}
      {results && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <Button variant="ghost" className="px-0" onClick={() => void navigate({ to: "/" })}>
              <ArrowLeft className="size-4" /> Back to dashboard
            </Button>
            {searched && (
              <Button size="sm" variant="ghost" onClick={() => setSearched(false)}>
                Show all live rides
              </Button>
            )}
          </div>

          {pickup && dest && (
            <div className="rounded-2xl border border-border bg-card p-3">
              <p className="break-words font-medium">
                {pickup.name} → {dest.name}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {mode === "now"
                  ? "Leaving now"
                  : target
                    ? `${fmtDate(target.toISOString())} · ${fmtTime(target.toISOString())}`
                    : "Scheduled"}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 className="text-lg font-bold">
                {searched ? "Rides matching your route" : "All live Pune rides"}
              </h1>
              <p className="text-xs text-muted-foreground">
                {matches.length} live · updates in real time
              </p>
            </div>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant={genderFilter === "women" ? "default" : "ghost"}
                onClick={() => setGenderFilter(genderFilter === "women" ? null : "women")}
              >
                <Venus className="size-4" /> Women
              </Button>
              <Button
                size="sm"
                variant={genderFilter === "men" ? "default" : "ghost"}
                onClick={() => setGenderFilter(genderFilter === "men" ? null : "men")}
              >
                <Mars className="size-4" /> Men
              </Button>
            </div>
          </div>

          {pickup && dest && (
            <Button
              size="sm"
              variant={alertRoute ? "default" : "secondary"}
              className="w-full"
              onClick={toggleAlert}
            >
              {alertRoute ? (
                <>
                  <BellOff className="size-4" /> Stop in-app alerts for {alertRoute.label}
                </>
              ) : (
                <>
                  <Bell className="size-4" /> Alert me in the app for this route
                </>
              )}
            </Button>
          )}

          {matches.length === 0 && (
            <div className="space-y-3 rounded-2xl border border-dashed border-border px-4 py-10 text-center">
              <p className="text-sm text-muted-foreground">
                {searched
                  ? "No rides match this route and time yet."
                  : "No live rides right now. Be the first to post one!"}
              </p>
              <Button
                onClick={() => {
                  saveDraftToSession();
                  void navigate({ to: "/" });
                }}
              >
                <Plus className="size-4" /> Create this ride
              </Button>
            </div>
          )}

          {matches.map(({ r, overlap }) => {
            const mine = r.owner_id === userId;
            const myReq = requests.find(
              (req) =>
                req.ride_id === r.id && req.requester_id === userId && req.status !== "cancelled",
            );
            const isWomenOnly = r.gender_pref === "women";
            const isMenOnly = r.gender_pref === "men";
            const genderBlocked =
              (isWomenOnly && profile.gender !== "woman") ||
              (isMenOnly && profile.gender !== "man");

            return (
              <article
                key={r.id}
                className={`space-y-3 rounded-2xl border bg-card p-3.5 ${
                  mine ? "border-primary" : "border-border"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`grid size-11 shrink-0 place-items-center rounded-full border-2 text-xl ${
                      r.mode === "now" ? "border-status-now" : "border-status-scheduled"
                    }`}
                  >
                    {r.avatar}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold">
                        {r.name}
                        {mine && (
                          <span className="ml-1 text-xs font-medium text-primary">(you)</span>
                        )}
                      </h3>
                      {overlap !== null && (
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-bold text-primary">
                          {overlap}% match
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {r.pickup_name} → <span className="text-foreground">{r.dest_name}</span>
                    </p>
                    <p
                      className={`text-xs font-medium ${
                        r.mode === "now" ? "text-status-now" : "text-status-scheduled"
                      }`}
                    >
                      {r.mode === "now"
                        ? `Leaving now · ${fmtTime(r.depart_at)}`
                        : `${r.slot_label ?? fmtTime(r.depart_at)} · ${fmtDate(r.depart_at)}`}
                    </p>

                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      <span className="rounded-full bg-secondary px-2 py-0.5 font-medium">
                        {vehicleLabel(r.vehicle_type)}
                      </span>
                      <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-medium">
                        <Users className="size-3" />{" "}
                        {r.seats === 0 ? "Full" : `${r.seats} seat${r.seats === 1 ? "" : "s"} left`}
                      </span>
                      {isWomenOnly && (
                        <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-medium text-primary">
                          <Venus className="size-3" /> Women only
                        </span>
                      )}
                      {isMenOnly && (
                        <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-medium text-primary">
                          <Mars className="size-3" /> Men only
                        </span>
                      )}
                    </div>

                    {(r.meeting_point || r.fare_note) && (
                      <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                        {r.meeting_point && <p>Pickup spot: {r.meeting_point}</p>}
                        {r.fare_note && <p>Fare note: {r.fare_note}</p>}
                      </div>
                    )}
                  </div>
                </div>

                {mine ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setActiveTab("my-rides");
                        void navigate({ to: "/" });
                      }}
                    >
                      Manage in My Rides
                    </Button>
                  </div>
                ) : myReq?.status === "accepted" ? (
                  <Button size="sm" className="w-full" onClick={() => openChatForRequest(myReq.id)}>
                    <MessageCircle className="size-4" /> Open chat
                  </Button>
                ) : myReq?.status === "pending" ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-secondary/60 px-3 py-2">
                    <span className="text-xs font-medium text-primary">Request pending</span>
                    <Button size="sm" variant="ghost" onClick={() => void cancelRequest(myReq.id)}>
                      Cancel request
                    </Button>
                  </div>
                ) : myReq?.status === "declined" ? (
                  <p className="text-xs text-muted-foreground">
                    Your previous request was declined.
                  </p>
                ) : r.seats <= 0 ? (
                  <p className="text-xs text-muted-foreground">This ride is currently full.</p>
                ) : genderBlocked ? (
                  <p className="rounded-xl bg-secondary/60 p-2.5 text-xs text-muted-foreground">
                    {isWomenOnly ? "Women-only" : "Men-only"} ride — set your gender in{" "}
                    <button
                      type="button"
                      className="font-medium text-primary underline"
                      onClick={() => {
                        setActiveTab("profile");
                        void navigate({ to: "/" });
                      }}
                    >
                      Profile
                    </button>{" "}
                    to request (self-declared, not ID-verified).
                  </p>
                ) : requestTargetRideId === r.id ? (
                  <div className="space-y-2 rounded-xl border border-border bg-background p-2.5">
                    <Input
                      value={requestMsg}
                      onChange={(e) => setRequestMsg(e.target.value)}
                      placeholder="Optional note (e.g. waiting near gate 2)"
                      maxLength={300}
                      className="h-9 text-sm"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" className="flex-1" onClick={() => void sendJoinRequest(r)}>
                        Send request
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setRequestTargetRideId(null);
                          setRequestMsg("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button size="sm" className="w-full" onClick={() => setRequestTargetRideId(r.id)}>
                    Request to join
                  </Button>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* DASHBOARD HOME */}
      {!results && activeTab === "home" && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-lg font-bold">Hey, {profile.display_name}</h1>
                <p className="text-xs text-muted-foreground">
                  {myLiveRides.length} live ride{myLiveRides.length === 1 ? "" : "s"} ·{" "}
                  {pendingIncoming.length} pending request{pendingIncoming.length === 1 ? "" : "s"}{" "}
                  · {acceptedRequests.length} active chat{acceptedRequests.length === 1 ? "" : "s"}
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void navigate({ to: "/rides", search: { all: true } })}
              >
                Browse all live rides
              </Button>
            </div>
          </section>

          {publishedRide && (
            <section className="space-y-2 rounded-2xl border border-primary bg-card p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Ride published
                </p>
                <button
                  type="button"
                  onClick={() => setPublishedRide(null)}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label="Dismiss"
                >
                  <X className="size-4" />
                </button>
              </div>
              <p className="font-medium">
                {publishedRide.pickup_name} → {publishedRide.dest_name}
              </p>
              <p className="text-xs text-muted-foreground">
                {fmtDate(publishedRide.depart_at)} · {fmtTime(publishedRide.depart_at)} ·{" "}
                {vehicleLabel(publishedRide.vehicle_type)} · {publishedRide.seats} seat
                {publishedRide.seats === 1 ? "" : "s"}
              </p>
              <div className="flex gap-2 pt-1">
                <Button size="sm" variant="secondary" onClick={() => setActiveTab("my-rides")}>
                  Manage ride
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => void cancelRideById(publishedRide.id)}
                >
                  Cancel ride
                </Button>
              </div>
            </section>
          )}

          {/* SEARCH / CREATE TRIP FORM */}
          <section className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-lg">
            <div className="relative z-20 divide-y divide-border rounded-xl border border-border">
              <PlaceSearch
                icon={<MapPin className="size-4 text-primary" />}
                placeholder="From — start point in Pune"
                value={pickup}
                onChange={setPickup}
                action={
                  <div className="flex items-center gap-0.5">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      onClick={() => {
                        const prevPickup = pickup;
                        setPickup(dest);
                        setDest(prevPickup);
                      }}
                      aria-label="Swap start and destination"
                    >
                      <ArrowUpDown className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      onClick={locate}
                      aria-label="Use my location"
                    >
                      <LocateFixed className="size-4" />
                    </Button>
                  </div>
                }
              />
              <PlaceSearch
                icon={<Flag className="size-4 text-primary" />}
                placeholder="Where to? e.g. Hinjewadi, Kharadi"
                value={dest}
                onChange={setDest}
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                  When are you leaving?
                </p>
                <div className="flex rounded-full border border-border bg-secondary p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setDayOffset(0)}
                    className={`rounded-full px-2.5 py-1 font-medium ${
                      dayOffset === 0
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDayOffset(1);
                      if (time.kind === "now") setTime({ kind: "custom", time: "09:00" });
                    }}
                    className={`rounded-full px-2.5 py-1 font-medium ${
                      dayOffset === 1
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    Tomorrow
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={time.kind === "now" && dayOffset === 0 ? "default" : "secondary"}
                  className="h-11"
                  onClick={() => {
                    setDayOffset(0);
                    setTime({ kind: "now" });
                  }}
                >
                  <Zap className="size-4" /> Leave now
                </Button>
                <Button
                  type="button"
                  variant={time.kind !== "now" || dayOffset === 1 ? "default" : "secondary"}
                  className="h-11"
                  onClick={() =>
                    setTime({ kind: "custom", time: time.kind === "custom" ? time.time : "" })
                  }
                >
                  <Clock className="size-4" /> Set time
                </Button>
              </div>

              {time.kind === "custom" && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="departure-time"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Departure time
                  </label>
                  <Input
                    id="departure-time"
                    type="time"
                    aria-label="Departure time"
                    className="h-11 w-full min-w-0 text-base"
                    value={time.time}
                    onChange={(e) => setTime({ kind: "custom", time: e.target.value })}
                  />
                  {target && (
                    <p className="text-xs text-muted-foreground">
                      {fmtDate(target.toISOString())} · {fmtTime(target.toISOString())}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {SLOTS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setTime({ kind: "slot", id: s.id })}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                      time.kind === "slot" && time.id === s.id
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-secondary"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                Vehicle{" "}
                <span className="normal-case tracking-normal">(required to create a ride)</span>
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {VEHICLES.map((vehicle) => (
                  <Button
                    key={vehicle.value}
                    type="button"
                    variant={vehicleType === vehicle.value ? "default" : "secondary"}
                    className="h-11 min-w-0 gap-1 px-1 text-xs sm:text-sm"
                    aria-pressed={vehicleType === vehicle.value}
                    onClick={() =>
                      setVehicleType(vehicleType === vehicle.value ? null : vehicle.value)
                    }
                  >
                    <span aria-hidden="true">{vehicle.icon}</span> {vehicle.label}
                  </Button>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                  Seats
                </span>
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSeats(n)}
                    aria-label={`${n} seats`}
                    className={`size-8 rounded-full border text-sm font-bold ${
                      seats === n
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-secondary"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ["both", "Everyone"],
                    ["women", "Women only"],
                    ["men", "Men only"],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setGenderPref(v)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                      genderPref === v
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-secondary"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input
                value={meetingPoint}
                onChange={(e) => setMeetingPoint(e.target.value)}
                placeholder="Pickup spot (optional, e.g. Balewadi gate)"
                maxLength={120}
                className="h-10 text-sm"
              />
              <Input
                value={fareNote}
                onChange={(e) => setFareNote(e.target.value)}
                placeholder="Fare note (e.g. approx ₹400, split equally)"
                maxLength={120}
                className="h-10 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button type="button" className="h-11" onClick={searchRides}>
                <Search className="size-4" /> Find ride
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-11"
                onClick={() => void postRide()}
              >
                <Plus className="size-4" /> Post ride
              </Button>
            </div>
          </section>

          {favPlaces.length > 0 && (
            <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest text-muted-foreground">
                <Star className="size-3.5 text-primary" /> Saved places
              </p>
              <div className="flex flex-wrap gap-1.5">
                {favPlaces.map((p) => (
                  <button
                    key={`${p.name}-${p.lat}`}
                    type="button"
                    onClick={() => (!pickup ? setPickup(p) : setDest(p))}
                    className="rounded-full border border-border bg-secondary px-3 py-1 text-xs hover:bg-accent"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* MY RIDES TAB */}
      {!results && activeTab === "my-rides" && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-bold">My Rides</h1>
            <Button size="sm" onClick={() => setActiveTab("home")}>
              <Plus className="size-4" /> Post new ride
            </Button>
          </div>

          {myAllRides.length === 0 && (
            <p className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
              You haven't posted any rides yet.
            </p>
          )}

          {myAllRides.map((r) => {
            const rideReqs = incomingRequests.filter((req) => req.ride_id === r.id);
            const isLive =
              r.status === "live" && new Date(r.depart_at).getTime() > Date.now() - EXPIRE_MS;
            return (
              <article
                key={r.id}
                className="space-y-3 rounded-2xl border border-border bg-card p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold">
                      {r.pickup_name} → {r.dest_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {fmtDate(r.depart_at)} · {fmtTime(r.depart_at)} ·{" "}
                      {vehicleLabel(r.vehicle_type)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      isLive ? "bg-primary/20 text-primary" : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {r.status === "cancelled" ? "Cancelled" : isLive ? "Live" : "Ended"}
                  </span>
                </div>

                {isLive && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 rounded-full bg-secondary px-1.5 py-0.5 text-xs">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        disabled={r.seats === 0}
                        onClick={() => void changeSeats(r, -1)}
                      >
                        −1
                      </Button>
                      <span className="px-1 font-medium">{r.seats} seats</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        disabled={r.seats === 3}
                        onClick={() => void changeSeats(r, 1)}
                      >
                        +1
                      </Button>
                    </div>

                    {editingRideId === r.id ? (
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="time"
                          value={editingTimeValue}
                          onChange={(e) => setEditingTimeValue(e.target.value)}
                          className="h-8 w-32 text-xs"
                        />
                        <Button size="sm" onClick={() => void saveEditedTime(r)}>
                          Save
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditingRideId(null)}>
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const d = new Date(r.depart_at);
                          setEditingTimeValue(
                            `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
                          );
                          setEditingRideId(r.id);
                        }}
                      >
                        <Clock className="size-3.5" /> Edit time
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => void cancelRideById(r.id)}
                    >
                      Cancel ride
                    </Button>
                  </div>
                )}

                {rideReqs.length > 0 && (
                  <div className="space-y-2 border-t border-border pt-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Requests ({rideReqs.length})
                    </p>
                    {rideReqs.map((req) => (
                      <div
                        key={req.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary/50 p-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium">
                            {req.requester_avatar} {req.requester_name}
                          </p>
                          {req.message && (
                            <p className="text-xs text-muted-foreground">"{req.message}"</p>
                          )}
                        </div>
                        {req.status === "pending" ? (
                          <div className="flex gap-1.5">
                            <Button size="sm" onClick={() => void acceptRequest(req.id)}>
                              <Check className="size-3.5" /> Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void declineRequest(req.id)}
                            >
                              Decline
                            </Button>
                          </div>
                        ) : req.status === "accepted" ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openChatForRequest(req.id)}
                          >
                            <MessageCircle className="size-3.5" /> Open chat
                          </Button>
                        ) : (
                          <span className="text-xs capitalize text-muted-foreground">
                            {req.status}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* REQUESTS INBOX TAB */}
      {!results && activeTab === "requests" && (
        <section className="space-y-4">
          <h1 className="text-lg font-bold">Requests</h1>

          <div className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Incoming ({incomingRequests.length})
            </h2>
            {incomingRequests.length === 0 && (
              <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No incoming requests yet.
              </p>
            )}
            {incomingRequests.map((req) => {
              const ride = rides.find((r) => r.id === req.ride_id);
              return (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card p-3.5"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {req.requester_avatar} {req.requester_name}
                    </p>
                    {ride && (
                      <p className="text-xs text-muted-foreground">
                        {ride.pickup_name} → {ride.dest_name} · {fmtTime(ride.depart_at)}
                      </p>
                    )}
                    {req.message && (
                      <p className="mt-1 text-xs text-muted-foreground">"{req.message}"</p>
                    )}
                  </div>
                  {req.status === "pending" ? (
                    <div className="flex gap-1.5">
                      <Button size="sm" onClick={() => void acceptRequest(req.id)}>
                        Accept
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void declineRequest(req.id)}>
                        Decline
                      </Button>
                    </div>
                  ) : req.status === "accepted" ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openChatForRequest(req.id)}
                    >
                      <MessageCircle className="size-3.5" /> Chat
                    </Button>
                  ) : (
                    <span className="text-xs capitalize text-muted-foreground">{req.status}</span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Outgoing ({outgoingRequests.length})
            </h2>
            {outgoingRequests.length === 0 && (
              <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                You haven't requested to join any rides yet.
              </p>
            )}
            {outgoingRequests.map((req) => {
              const ride = rides.find((r) => r.id === req.ride_id);
              return (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card p-3.5"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {ride ? `${ride.avatar} ${ride.name}` : "Ride request"}
                    </p>
                    {ride && (
                      <p className="text-xs text-muted-foreground">
                        {ride.pickup_name} → {ride.dest_name} · {fmtTime(ride.depart_at)}
                      </p>
                    )}
                    <p className="mt-1 text-xs capitalize text-primary">{req.status}</p>
                  </div>
                  <div className="flex gap-1.5">
                    {req.status === "accepted" && (
                      <Button size="sm" onClick={() => openChatForRequest(req.id)}>
                        <MessageCircle className="size-3.5" /> Open chat
                      </Button>
                    )}
                    {(req.status === "pending" || req.status === "accepted") && (
                      <Button size="sm" variant="ghost" onClick={() => void cancelRequest(req.id)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* CHATS TAB */}
      {!results && activeTab === "chats" && (
        <section className="space-y-3">
          {activeChatReq && activeChatRide ? (
            <ChatView
              request={activeChatReq}
              ride={activeChatRide}
              currentUserId={profile.id}
              onBack={() => setActiveChatRequestId(null)}
              onBlocked={(blockedId) => {
                setBlockedIds((prev) => [...prev, blockedId]);
                setActiveChatRequestId(null);
                void loadData();
              }}
            />
          ) : (
            <>
              <h1 className="text-lg font-bold">Chats</h1>
              {acceptedRequests.length === 0 && (
                <p className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
                  No active chats yet. Once a ride request is accepted, your chat appears here.
                </p>
              )}
              {acceptedRequests.map((req) => {
                const ride = rides.find((r) => r.id === req.ride_id);
                if (!ride) return null;
                const isOwner = ride.owner_id === profile.id;
                const peerName = isOwner ? req.requester_name : ride.name;
                const peerAvatar = isOwner ? req.requester_avatar : ride.avatar;
                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => setActiveChatRequestId(req.id)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3.5 text-left hover:bg-accent/50"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-xl">
                        {peerAvatar}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{peerName}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {ride.pickup_name} → {ride.dest_name} · {fmtTime(ride.depart_at)}
                        </p>
                      </div>
                    </div>
                    <MessageCircle className="size-4 shrink-0 text-primary" />
                  </button>
                );
              })}
            </>
          )}
        </section>
      )}

      {/* PROFILE TAB */}
      {!results && activeTab === "profile" && (
        <ProfilePanel
          profile={profile}
          blockedIds={blockedIds}
          onProfileUpdated={refreshProfile}
          onUnblock={unblockUser}
          onSignOut={signOut}
        />
      )}
    </AppShell>
  );
}
