import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Lock, LogOut, Shield, ShieldAlert, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { changePinFn } from "@/lib/auth.functions";
import { isValidPin, maskPhone } from "@/lib/contact";
import { AVATARS } from "@/lib/pune";
import { GENDER_OPTIONS, type Gender, type Profile } from "@/lib/rides";

export function ProfilePanel({
  profile,
  blockedIds,
  onProfileUpdated,
  onUnblock,
  onSignOut,
}: {
  profile: Profile;
  blockedIds: string[];
  onProfileUpdated: () => Promise<void>;
  onUnblock: (blockedId: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const [name, setName] = useState(profile.display_name);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [gender, setGender] = useState<Gender | null>(profile.gender);
  const [saving, setSaving] = useState(false);

  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [changingPin, setChangingPin] = useState(false);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim().slice(0, 60);
    if (!clean) {
      toast.error("Name cannot be empty");
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        display_name: clean,
        avatar,
        gender,
        updated_at: new Date().toISOString(),
      })
      .eq("id", profile.id);
    setSaving(false);
    if (error) {
      toast.error("Couldn't update profile");
      return;
    }
    toast.success("Profile updated");
    await onProfileUpdated();
  }

  async function handleChangePin(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidPin(currentPin) || !isValidPin(newPin)) {
      toast.error("Enter 6-digit PINs");
      return;
    }
    setChangingPin(true);
    try {
      const res = await changePinFn({ data: { currentPin, newPin } });
      if (!res.ok) {
        toast.error(res.error ?? "Couldn't change PIN");
        return;
      }
      toast.success("PIN updated");
      setCurrentPin("");
      setNewPin("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't change PIN");
    } finally {
      setChangingPin(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid size-12 place-items-center rounded-full border border-border bg-secondary text-2xl">
              {profile.avatar}
            </div>
            <div>
              <h2 className="font-bold">{profile.display_name}</h2>
              <p className="text-xs text-muted-foreground">
                {maskPhone(profile.phone)} ·{" "}
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <ShieldAlert className="size-3" /> Not OTP-verified yet
                </span>
              </p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void onSignOut()}>
            <LogOut className="size-4" /> Sign out
          </Button>
        </div>

        <p className="mt-3 rounded-xl bg-secondary/60 p-2.5 text-xs text-muted-foreground">
          Your mobile number is private and never shown to other riders.
        </p>
      </section>

      <form
        onSubmit={saveProfile}
        className="space-y-4 rounded-2xl border border-border bg-card p-4"
      >
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <UserCheck className="size-4 text-primary" /> Edit profile
        </h3>
        <div className="space-y-1.5">
          <label
            htmlFor="profile-name"
            className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
          >
            Display name
          </label>
          <Input
            id="profile-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            className="h-11"
          />
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Avatar
          </p>
          <div className="grid grid-cols-6 gap-2">
            {AVATARS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAvatar(a)}
                className={`grid aspect-square place-items-center rounded-xl border-2 text-2xl ${
                  avatar === a ? "border-primary bg-secondary" : "border-border"
                }`}
              >
                {a}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Gender (for women-only / men-only rides)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {GENDER_OPTIONS.map((g) => (
              <button
                key={g.value}
                type="button"
                onClick={() => setGender(gender === g.value ? null : g.value)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                  gender === g.value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-secondary"
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        <Button type="submit" disabled={saving} className="w-full">
          {saving ? "Saving…" : "Save profile"}
        </Button>
      </form>

      <form
        onSubmit={handleChangePin}
        className="space-y-3 rounded-2xl border border-border bg-card p-4"
      >
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <Lock className="size-4 text-primary" /> Change 6-digit PIN
        </h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Input
            type="password"
            inputMode="numeric"
            placeholder="Current PIN"
            maxLength={6}
            value={currentPin}
            onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="h-11"
          />
          <Input
            type="password"
            inputMode="numeric"
            placeholder="New 6-digit PIN"
            maxLength={6}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="h-11"
          />
        </div>
        <Button type="submit" variant="secondary" disabled={changingPin} className="w-full">
          {changingPin ? "Updating PIN…" : "Update PIN"}
        </Button>
      </form>

      {blockedIds.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Shield className="size-4 text-primary" /> Blocked users ({blockedIds.length})
          </h3>
          <div className="space-y-2">
            {blockedIds.map((bid) => (
              <div
                key={bid}
                className="flex items-center justify-between rounded-xl bg-secondary/50 px-3 py-2 text-xs"
              >
                <span className="truncate text-muted-foreground">Rider {bid.slice(0, 8)}…</span>
                <Button size="sm" variant="ghost" onClick={() => void onUnblock(bid)}>
                  Unblock
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-border bg-card p-4">
        <p className="mb-2 text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Trust & Info
        </p>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Link to="/how-it-works" className="rounded-xl bg-secondary/60 px-3 py-2 hover:bg-accent">
            How It Works
          </Link>
          <Link to="/safety" className="rounded-xl bg-secondary/60 px-3 py-2 hover:bg-accent">
            Safety Guide
          </Link>
          <Link to="/terms" className="rounded-xl bg-secondary/60 px-3 py-2 hover:bg-accent">
            Terms of Use
          </Link>
          <Link to="/privacy" className="rounded-xl bg-secondary/60 px-3 py-2 hover:bg-accent">
            Privacy Policy
          </Link>
        </div>
      </section>
    </div>
  );
}
