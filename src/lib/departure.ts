export type DepartureTime = { kind: "now" } | { kind: "slot"; id: string } | { kind: "custom"; time: string };

/** Resolve a manually entered local time to its next occurrence. */
export function manualDeparture(time: string, now = new Date()): Date | null {
  if (!/^\d{2}:\d{2}$/.test(time)) return null;
  const [hours = -1, minutes = -1] = time.split(":").map(Number);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  const departure = new Date(now);
  departure.setHours(hours, minutes, 0, 0);
  if (departure.getTime() < now.getTime()) departure.setDate(departure.getDate() + 1);
  return departure;
}