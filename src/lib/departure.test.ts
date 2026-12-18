import { describe, expect, it } from "vitest";
import { manualDeparture } from "./departure";

describe("manual departure time", () => {
  it("uses the exact entered hours and minutes", () => {
    const result = manualDeparture("20:45", new Date(2026, 9, 17, 20, 24));
    expect(result).toEqual(new Date(2026, 9, 17, 20, 45));
  });
  it("uses tomorrow when the entered time has already passed", () => {
    expect(manualDeparture("09:15", new Date(2026, 9, 17, 20, 24))).toEqual(new Date(2026, 9, 18, 9, 15));
  });
  it("rejects blank or invalid entered times", () => {
    expect(manualDeparture("")).toBeNull();
    expect(manualDeparture("24:60")).toBeNull();
  });
});