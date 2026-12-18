import { describe, it, expect } from "vitest";
import { timeMatches, routeOverlap, inPune } from "./pune";

describe("ride matching rules", () => {
  const now = new Date("2026-10-16T08:00:00");
  it("Leave Now matches rides within 15 minutes", () => {
    expect(timeMatches("now", now, new Date("2026-10-16T08:15:00"), now)).toBe(true);
  });
  it("Leave Now excludes rides an hour out", () => {
    expect(timeMatches("now", now, new Date("2026-10-16T09:00:00"), now)).toBe(false);
  });
  it("scheduled slot matches rides within 30 minutes of slot start", () => {
    const t = new Date("2026-10-16T08:30:00");
    expect(timeMatches("scheduled", t, new Date("2026-10-16T08:50:00"), now)).toBe(true);
    expect(timeMatches("scheduled", t, new Date("2026-10-16T17:30:00"), now)).toBe(false);
  });
  it("same route scores 100 and opposite route scores low", () => {
    const a = { pickup_lat: 18.559, pickup_lng: 73.7868, dest_lat: 18.5913, dest_lng: 73.7389 };
    expect(routeOverlap(a, a)).toBe(100);
    const b = { pickup_lat: 18.5913, pickup_lng: 73.7389, dest_lat: 18.5515, dest_lng: 73.9348 };
    expect(routeOverlap(a, b)).toBeLessThan(40);
  });
  it("only Pune coordinates are accepted", () => {
    expect(inPune(18.52, 73.85)).toBe(true);
    expect(inPune(19.07, 72.87)).toBe(false);
  });
});

import { onRoute } from "./pune";
describe("onRoute", () => {
  const pimpriToStation = { pickup_lat: 18.6298, pickup_lng: 73.7997, dest_lat: 18.5289, dest_lng: 73.8744 };
  it("Dapodi → Station matches Pimpri → Station", () => {
    expect(onRoute({ pickup_lat: 18.5793, pickup_lng: 73.8297, dest_lat: 18.5289, dest_lng: 73.8744 }, pimpriToStation)).toBe(true);
  });
  it("Kothrud → Hinjewadi does not match", () => {
    expect(onRoute({ pickup_lat: 18.5074, pickup_lng: 73.8077, dest_lat: 18.5913, dest_lng: 73.7389 }, pimpriToStation)).toBe(false);
  });
  it("opposite direction does not match", () => {
    expect(onRoute({ pickup_lat: 18.5289, pickup_lng: 73.8744, dest_lat: 18.5793, dest_lng: 73.8297 }, pimpriToStation)).toBe(false);
  });
});
