import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Ban, Flag, MoreVertical, Send, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
  CHAT_COLUMNS,
  fmtDate,
  fmtTime,
  REPORT_REASONS,
  type ChatMessage,
  type ReportReason,
  type Ride,
  type RideRequest,
} from "@/lib/rides";

const QUICK_REPLIES = [
  "I'm at the pickup point",
  "Running 5 min late",
  "Cab booked — sharing details here",
  "Please split the fare on UPI after the ride",
];

const CHAT_EXPIRE_MS = 2 * 60 * 60000;

export function ChatView({
  request,
  ride,
  currentUserId,
  onBack,
  onBlocked,
}: {
  request: RideRequest;
  ride: Ride;
  currentUserId: string;
  onBack: () => void;
  onBlocked: (blockedUserId: string) => void;
}) {
  const isOwner = ride.owner_id === currentUserId;
  const peerId = isOwner ? request.requester_id : ride.owner_id;
  const peerName = isOwner ? request.requester_name : ride.name;
  const peerAvatar = isOwner ? request.requester_avatar : ride.avatar;

  const isReadOnly =
    ride.status !== "live" || new Date(ride.depart_at).getTime() <= Date.now() - CHAT_EXPIRE_MS;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>("safety");
  const [reportDetails, setReportDetails] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    supabase
      .from("ride_chat_messages")
      .select(CHAT_COLUMNS)
      .eq("request_id", request.id)
      .order("created_at", { ascending: true })
      .limit(200)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) toast.error("Couldn't load chat messages");
        else setMessages((data as ChatMessage[]) ?? []);
        setLoading(false);
      });

    const channel = supabase
      .channel(`chat-${request.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "ride_chat_messages",
          filter: `request_id=eq.${request.id}`,
        },
        (payload) => {
          const msg = payload.new as ChatMessage;
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [request.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function sendMessage(text: string) {
    const body = text.trim();
    if (!body || isReadOnly || sending) return;
    if (body.length > 1000) {
      toast.error("Message is too long (max 1000 characters)");
      return;
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimistic: ChatMessage = {
      id: tempId,
      request_id: request.id,
      sender_id: currentUserId,
      body,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimistic]);
    setDraft("");
    setSending(true);

    const { data, error } = await supabase
      .from("ride_chat_messages")
      .insert({
        request_id: request.id,
        sender_id: currentUserId,
        body,
      })
      .select(CHAT_COLUMNS)
      .single();

    setSending(false);
    if (error || !data) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(body);
      toast.error("Message could not be sent");
      return;
    }

    const saved = data as ChatMessage;
    setMessages((prev) => {
      const withoutTemp = prev.filter((m) => m.id !== tempId);
      return withoutTemp.some((m) => m.id === saved.id) ? withoutTemp : [...withoutTemp, saved];
    });
  }

  async function blockUser() {
    setMenuOpen(false);
    const { error } = await supabase.from("user_blocks").insert({
      blocker_id: currentUserId,
      blocked_id: peerId,
    });
    if (error) {
      toast.error("Couldn't block user");
      return;
    }
    toast.success(`${peerName} blocked`);
    onBlocked(peerId);
  }

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingReport(true);
    const { error } = await supabase.from("ride_reports").insert({
      reporter_id: currentUserId,
      reported_user_id: peerId,
      ride_id: ride.id,
      reason: reportReason,
      details: reportDetails.trim() || null,
    });
    setSubmittingReport(false);
    if (error) {
      toast.error("Couldn't submit report");
      return;
    }
    toast.success("Report submitted. Thank you for keeping RideMate safe.");
    setReportOpen(false);
    setReportDetails("");
  }

  return (
    <section className="flex h-[calc(100dvh-10rem)] min-h-[26rem] flex-col rounded-2xl border border-border bg-card shadow-lg">
      <header className="relative flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            size="icon"
            variant="ghost"
            className="size-8 shrink-0"
            onClick={onBack}
            aria-label="Back to chats"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <div className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-lg">
            {peerAvatar}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{peerName}</p>
            <p className="truncate text-xs text-muted-foreground">
              {ride.pickup_name} → {ride.dest_name} · {fmtDate(ride.depart_at)}{" "}
              {fmtTime(ride.depart_at)}
            </p>
          </div>
        </div>

        <div className="relative">
          <Button
            size="icon"
            variant="ghost"
            className="size-8"
            aria-label="Chat safety menu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <MoreVertical className="size-4" />
          </Button>
          {menuOpen && (
            <div className="absolute right-0 top-full z-20 mt-1 w-44 rounded-xl border border-border bg-popover p-1 shadow-xl">
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                onClick={() => {
                  setMenuOpen(false);
                  setReportOpen(true);
                }}
              >
                <Flag className="size-4 text-primary" /> Report user
              </button>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-destructive hover:bg-accent"
                onClick={() => void blockUser()}
              >
                <Ban className="size-4" /> Block user
              </button>
            </div>
          )}
        </div>
      </header>

      {reportOpen && (
        <form
          onSubmit={submitReport}
          className="space-y-2 border-b border-border bg-secondary/40 p-3"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Report {peerName}
            </p>
            <button
              type="button"
              className="text-xs text-muted-foreground hover:text-foreground"
              onClick={() => setReportOpen(false)}
            >
              Cancel
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {REPORT_REASONS.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => setReportReason(r.value)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                  reportReason === r.value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <Input
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            placeholder="Optional details (max 500 chars)"
            maxLength={500}
            className="h-9 text-sm"
          />
          <Button type="submit" size="sm" disabled={submittingReport}>
            {submittingReport ? "Submitting…" : "Submit report"}
          </Button>
        </form>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        <p className="rounded-xl bg-secondary/50 px-3 py-2 text-center text-xs text-muted-foreground">
          Coordinate pickup & fare split here. Keep phone numbers private unless you choose to
          share.
        </p>

        {loading && <p className="py-6 text-center text-sm text-muted-foreground">Loading chat…</p>}
        {!loading && messages.length === 0 && (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Say hi or tap a quick message below to coordinate your pickup.
          </p>
        )}

        {messages.map((m) => {
          const mine = m.sender_id === currentUserId;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-sm ${
                  mine
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-secondary text-foreground"
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p
                  className={`mt-1 text-[10px] ${
                    mine ? "text-primary-foreground/75" : "text-muted-foreground"
                  }`}
                >
                  {fmtTime(m.created_at)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {isReadOnly ? (
        <div className="flex items-center gap-2 border-t border-border bg-secondary/50 px-3 py-3 text-xs text-muted-foreground">
          <ShieldAlert className="size-4 shrink-0 text-primary" />
          <span>This ride has ended or been cancelled — chat is read-only.</span>
        </div>
      ) : (
        <div className="space-y-2 border-t border-border p-2.5">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REPLIES.map((qr) => (
              <button
                key={qr}
                type="button"
                onClick={() => void sendMessage(qr)}
                className="rounded-full border border-border bg-secondary px-2.5 py-1 text-xs font-medium hover:bg-accent"
              >
                {qr}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(draft);
            }}
            className="flex items-center gap-2"
          >
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Message your co-rider…"
              maxLength={1000}
              className="h-10 text-sm"
            />
            <Button
              type="submit"
              size="icon"
              className="size-10 shrink-0"
              disabled={!draft.trim() || sending}
              aria-label="Send message"
            >
              <Send className="size-4" />
            </Button>
          </form>
        </div>
      )}
    </section>
  );
}
