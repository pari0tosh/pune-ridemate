import { supabaseAdmin } from "@/integrations/supabase/client.server";

const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;

type AttemptState = { failures: number; lockedUntilMs: number | null };
const memoryAttempts = new Map<string, AttemptState>();

async function isKeyLocked(key: string): Promise<boolean> {
  const now = Date.now();
  const mem = memoryAttempts.get(key);
  if (mem?.lockedUntilMs && mem.lockedUntilMs > now) return true;

  try {
    const { data, error } = await supabaseAdmin
      .from("auth_pin_attempts")
      .select("failures, locked_until")
      .eq("key", key)
      .maybeSingle();
    if (!error && data?.locked_until) {
      const lockedMs = new Date(data.locked_until).getTime();
      if (lockedMs > now) {
        memoryAttempts.set(key, { failures: data.failures, lockedUntilMs: lockedMs });
        return true;
      }
    }
  } catch {
    // Fall back to in-memory limiter if table isn't migrated yet
  }
  return false;
}

async function recordFailureForKey(key: string): Promise<boolean> {
  const now = Date.now();
  const cur = memoryAttempts.get(key) ?? { failures: 0, lockedUntilMs: null };
  let failures = (cur.lockedUntilMs && cur.lockedUntilMs <= now ? 0 : cur.failures) + 1;
  let lockedUntilMs: number | null = failures >= MAX_FAILURES ? now + LOCK_MINUTES * 60_000 : null;

  try {
    const { data } = await supabaseAdmin
      .from("auth_pin_attempts")
      .select("failures, locked_until")
      .eq("key", key)
      .maybeSingle();

    if (data) {
      const prevLockedMs = data.locked_until ? new Date(data.locked_until).getTime() : null;
      const baseFailures = prevLockedMs && prevLockedMs <= now ? 0 : data.failures;
      failures = baseFailures + 1;
      lockedUntilMs = failures >= MAX_FAILURES ? now + LOCK_MINUTES * 60_000 : null;
    }

    await supabaseAdmin.from("auth_pin_attempts").upsert({
      key,
      failures,
      locked_until: lockedUntilMs ? new Date(lockedUntilMs).toISOString() : null,
      updated_at: new Date(now).toISOString(),
    });
  } catch {
    // In-memory fallback already computed
  }

  memoryAttempts.set(key, { failures, lockedUntilMs });
  return lockedUntilMs !== null;
}

async function clearKey(key: string): Promise<void> {
  memoryAttempts.delete(key);
  try {
    await supabaseAdmin.from("auth_pin_attempts").delete().eq("key", key);
  } catch {
    // Ignore
  }
}

export async function checkPinRateLimit(keys: string[]): Promise<boolean> {
  for (const key of keys) {
    if (await isKeyLocked(key)) return true;
  }
  return false;
}

export async function recordPinFailure(keys: string[]): Promise<boolean> {
  let locked = false;
  for (const key of keys) {
    if (await recordFailureForKey(key)) locked = true;
  }
  return locked;
}

export async function clearPinFailures(keys: string[]): Promise<void> {
  for (const key of keys) {
    await clearKey(key);
  }
}
