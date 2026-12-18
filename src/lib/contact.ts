/** Normalise an Indian mobile number to digits with country code (e.g. 919876543210), or null if invalid. */
export function normalizePhone(input: string): string | null {
  const d = input.replace(/\D/g, "").replace(/^0+/, "");
  if (/^[6-9]\d{9}$/.test(d)) return `91${d}`;
  if (/^91[6-9]\d{9}$/.test(d)) return d;
  return null;
}

export function whatsappLink(phone: string, text: string) {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function callLink(phone: string) {
  return `tel:+${phone}`;
}

export function newGuestId() {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  } catch { /* older Android browsers */ }
  return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
