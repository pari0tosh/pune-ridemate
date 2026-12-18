import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { loginOrCreatePinAccount } from "@/lib/auth.functions";
import { isValidPin, normalizeE164Phone } from "@/lib/contact";
import { AVATARS } from "@/lib/pune";
import { GENDER_OPTIONS, type Gender } from "@/lib/rides";

export function AuthGate({ onAuthenticated }: { onAuthenticated: () => Promise<void> }) {
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<string>(AVATARS[0] ?? "🦊");
  const [gender, setGender] = useState<Gender | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  // Migrate legacy localStorage rm-guest once
  useEffect(() => {
    try {
      const raw = localStorage.getItem("rm-guest");
      if (!raw) return;
      const g = JSON.parse(raw) as { name?: string; avatar?: string; phone?: string };
      if (g.name && !name) setName(g.name.slice(0, 60));
      if (g.avatar && AVATARS.includes(g.avatar)) setAvatar(g.avatar);
      if (g.phone && !phone) setPhone(g.phone.replace(/^91/, ""));
    } catch {
      // Ignore malformed legacy guest data
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const e164 = normalizeE164Phone(phone);
    if (!e164) {
      toast.error("Enter a valid 10-digit Indian mobile number");
      return;
    }
    if (!isValidPin(pin)) {
      toast.error("Enter a 6-digit numeric PIN");
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginOrCreatePinAccount({
        data: {
          phone: e164,
          pin,
          displayName: name.trim(),
          avatar,
          gender,
        },
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: res.syntheticEmail,
        password: pin,
      });

      if (signInErr) {
        toast.error("Could not start session on this device. Please try again.");
        return;
      }

      localStorage.removeItem("rm-guest");
      toast.success(res.created ? "Welcome to Pune RideMate!" : "Signed in");
      await onAuthenticated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sign in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-dvh flex-col justify-between bg-background px-4 py-8 text-foreground">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-primary">
            Pune RideMate
          </p>
          <h1 className="mt-2 text-4xl font-bold leading-tight">
            Same direction?
            <br />
            Share the cab.
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            No sign-up. Pick a name, find commuters heading your way across Pune, and chat in the
            app. Your number stays private.
          </p>
        </div>

        <form
          onSubmit={submit}
          className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-lg"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="auth-phone"
              className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
            >
              Mobile number
            </label>
            <div className="flex items-center gap-2 rounded-xl border border-input bg-background px-3">
              <span className="text-sm font-semibold text-muted-foreground">+91</span>
              <Input
                id="auth-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="98765 43210"
                maxLength={16}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-12 border-0 bg-transparent px-0 text-base shadow-none focus-visible:ring-0"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="auth-pin"
                className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
              >
                6-digit PIN
              </label>
              <button
                type="button"
                className="text-xs text-primary hover:underline"
                onClick={() => setForgotOpen((v) => !v)}
              >
                Forgot PIN?
              </button>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-input bg-background px-3">
              <Lock className="size-4 shrink-0 text-muted-foreground" />
              <Input
                id="auth-pin"
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="current-password"
                placeholder="6 digits"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="h-12 border-0 bg-transparent px-0 text-base tracking-[0.25em] shadow-none focus-visible:ring-0"
              />
              <button
                type="button"
                aria-label={showPin ? "Hide PIN" : "Show PIN"}
                onClick={() => setShowPin((v) => !v)}
                className="p-1 text-muted-foreground hover:text-foreground"
              >
                {showPin ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {forgotOpen && (
              <p className="rounded-lg bg-secondary/70 p-2.5 text-xs text-muted-foreground">
                PIN recovery via OTP is not live yet. If you forgot your PIN, contact support at{" "}
                <span className="font-medium text-foreground">support@ridemate.example</span>.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="auth-name"
              className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
            >
              Your name <span className="normal-case tracking-normal">(for new accounts)</span>
            </label>
            <Input
              id="auth-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rahul"
              maxLength={60}
              className="h-12 text-base"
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
                  aria-label={`Avatar ${a}`}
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
              Gender <span className="normal-case tracking-normal">(optional)</span>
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
            <p className="text-xs text-muted-foreground">
              Only used for women-only / men-only ride preferences.
            </p>
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-secondary/60 p-3 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            <p>
              Your number is your account. It stays private and is never shown to other riders.
              Remember your PIN — there is no OTP recovery yet.
            </p>
          </div>

          <Button type="submit" disabled={submitting} className="h-12 w-full text-base">
            {submitting ? "Signing in…" : "Start riding"}
          </Button>
        </form>
      </div>

      <footer className="mx-auto mt-8 flex w-full max-w-md flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <Link to="/how-it-works" className="hover:text-foreground hover:underline">
          How It Works
        </Link>
        <Link to="/safety" className="hover:text-foreground hover:underline">
          Safety
        </Link>
        <Link to="/terms" className="hover:text-foreground hover:underline">
          Terms
        </Link>
        <Link to="/privacy" className="hover:text-foreground hover:underline">
          Privacy
        </Link>
      </footer>
    </main>
  );
}
