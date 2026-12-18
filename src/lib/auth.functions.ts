import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isValidPin, normalizeE164Phone } from "@/lib/contact";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

const GenderSchema = z.enum(["woman", "man", "other", "prefer_not_to_say"]);

const LoginOrCreateSchema = z.object({
  phone: z.string().min(10).max(20),
  pin: z.string().length(6),
  displayName: z.string().max(60).optional(),
  avatar: z.string().max(8).optional(),
  gender: GenderSchema.nullable().optional(),
});

const ChangePinSchema = z.object({
  currentPin: z.string().length(6),
  newPin: z.string().length(6),
});

function getClientIp(): string {
  try {
    const req = getRequest();
    const cf = req?.headers.get("cf-connecting-ip");
    if (cf) return cf.trim();
    const xff = req?.headers.get("x-forwarded-for");
    if (xff) return xff.split(",")[0]?.trim() || "unknown";
  } catch {
    // Ignore
  }
  return "unknown";
}

function createStatelessAuthClient() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) {
    throw new Error("Server auth configuration is missing.");
  }
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

export type PinAuthResult =
  | { ok: true; e164Phone: string; created: boolean }
  | { ok: false; error: string; needsName?: boolean };

export const loginOrCreatePinAccount = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => LoginOrCreateSchema.parse(raw))
  .handler(async ({ data }): Promise<PinAuthResult> => {
    const e164Phone = normalizeE164Phone(data.phone);
    if (!e164Phone) {
      return { ok: false, error: "Enter a valid 10-digit Indian mobile number." };
    }
    if (!isValidPin(data.pin)) {
      return { ok: false, error: "Enter a 6-digit numeric PIN." };
    }

    const ip = getClientIp();
    const rateKeys = [`phone:${e164Phone}`, `ip:${ip}`];
    const { checkPinRateLimit, recordPinFailure, clearPinFailures } =
      await import("@/lib/auth-rate-limit.server");

    if (await checkPinRateLimit(rateKeys)) {
      return { ok: false, error: "Too many wrong PIN attempts. Try again in 15 minutes." };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const cleanName = (data.displayName ?? "").trim().slice(0, 60);
    const cleanAvatar = (data.avatar ?? "🦊").trim().slice(0, 8) || "🦊";

    // Check if profile already exists for this phone
    const { data: existingProfile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("phone", e164Phone)
      .maybeSingle();

    if (!existingProfile) {
      // Attempt to create a new auth user with phone_confirm: true (no SMS sent)
      if (!cleanName) {
        return {
          ok: false,
          needsName: true,
          error: "Enter your name to create your RideMate account.",
        };
      }

      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        phone: e164Phone,
        password: data.pin,
        phone_confirm: true,
        user_metadata: { display_name: cleanName, avatar: cleanAvatar },
      });

      if (!createErr && created.user) {
        const { error: profileErr } = await supabaseAdmin.from("profiles").insert({
          id: created.user.id,
          display_name: cleanName,
          avatar: cleanAvatar,
          gender: data.gender ?? null,
          phone: e164Phone,
          phone_verified: false,
        });
        if (profileErr) {
          console.error("[Auth] Failed to insert profile:", profileErr.message);
          return { ok: false, error: "Could not finish creating your profile. Please try again." };
        }
        await clearPinFailures(rateKeys);
        return { ok: true, e164Phone, created: true };
      }

      const msg = createErr?.message?.toLowerCase() ?? "";
      const isAlreadyRegistered =
        msg.includes("already") || msg.includes("exists") || msg.includes("registered");
      if (!isAlreadyRegistered) {
        console.error("[Auth] createUser error:", createErr?.message);
        return { ok: false, error: "Could not sign in right now. Please try again." };
      }
    }

    // Existing account: verify PIN server-side so rate limiting applies uniformly
    const authClient = createStatelessAuthClient();
    const { data: signInData, error: signInErr } = await authClient.auth.signInWithPassword({
      phone: e164Phone,
      password: data.pin,
    });

    if (signInErr || !signInData.user) {
      const locked = await recordPinFailure(rateKeys);
      return {
        ok: false,
        error: locked
          ? "Too many wrong PIN attempts. Try again in 15 minutes."
          : "Wrong PIN for this number",
      };
    }

    await clearPinFailures(rateKeys);

    // Backfill profile if an auth user existed without a profile row
    if (!existingProfile) {
      await supabaseAdmin.from("profiles").upsert({
        id: signInData.user.id,
        display_name: cleanName || "Commuter",
        avatar: cleanAvatar,
        gender: data.gender ?? null,
        phone: e164Phone,
        phone_verified: false,
      });
    }

    return { ok: true, e164Phone, created: false };
  });

export const changePinFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw: unknown) => ChangePinSchema.parse(raw))
  .handler(async ({ data, context }): Promise<{ ok: boolean; error?: string }> => {
    if (!isValidPin(data.currentPin) || !isValidPin(data.newPin)) {
      return { ok: false, error: "Both PINs must be 6 digits." };
    }
    if (data.currentPin === data.newPin) {
      return { ok: false, error: "New PIN must be different from current PIN." };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile, error: profErr } = await supabaseAdmin
      .from("profiles")
      .select("phone")
      .eq("id", context.userId)
      .single();

    if (profErr || !profile?.phone) {
      return { ok: false, error: "Profile not found." };
    }

    const ip = getClientIp();
    const rateKeys = [`phone:${profile.phone}`, `ip:${ip}`];
    const { checkPinRateLimit, recordPinFailure, clearPinFailures } =
      await import("@/lib/auth-rate-limit.server");

    if (await checkPinRateLimit(rateKeys)) {
      return { ok: false, error: "Too many wrong PIN attempts. Try again in 15 minutes." };
    }

    const authClient = createStatelessAuthClient();
    const { error: verifyErr } = await authClient.auth.signInWithPassword({
      phone: profile.phone,
      password: data.currentPin,
    });

    if (verifyErr) {
      const locked = await recordPinFailure(rateKeys);
      return {
        ok: false,
        error: locked
          ? "Too many wrong PIN attempts. Try again in 15 minutes."
          : "Current PIN is incorrect.",
      };
    }

    await clearPinFailures(rateKeys);

    const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(context.userId, {
      password: data.newPin,
    });
    if (updateErr) {
      return { ok: false, error: "Could not update PIN. Please try again." };
    }
    return { ok: true };
  });
