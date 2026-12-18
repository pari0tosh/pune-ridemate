/** Normalise an Indian mobile number to digits with country code (e.g. 919876543210), or null if invalid. */
export function normalizePhone(input: string): string | null {
  const d = input.replace(/\D/g, "").replace(/^0+/, "");
  if (/^[6-9]\d{9}$/.test(d)) return `91${d}`;
  if (/^91[6-9]\d{9}$/.test(d)) return d;
  return null;
}

/** Normalise an Indian mobile number to E.164 (+919876543210), or null if invalid. */
export function normalizeE164Phone(input: string): string | null {
  const digits = normalizePhone(input);
  return digits ? `+${digits}` : null;
}

/** Map a valid Indian mobile number to a synthetic email for Supabase Auth (never shown to users). */
export function phoneToSyntheticEmail(input: string): string | null {
  const digits = normalizePhone(input);
  return digits ? `${digits}@users.ridemate.invalid` : null;
}

/** Mask an E.164 or 91-prefixed Indian phone number for self-only display. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const last4 = digits.slice(-4);
  return `+91 ••••• •${last4}`;
}

/** Validate a 6-digit numeric PIN. */
export function isValidPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export function newGuestId() {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  } catch {
    /* older Android browsers */
  }
  return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
