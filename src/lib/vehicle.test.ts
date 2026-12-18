import { expect, it } from "vitest";
import { parseVehicle } from "./vehicle";

it.each(["2wheeler", "4wheeler", "auto"])("accepts the requested vehicle %s", (value) => {
  expect(parseVehicle(value)).toBe(value);
});

it("does not invent a vehicle for existing rides or invalid drafts", () => {
  expect(parseVehicle(null)).toBeNull();
  expect(parseVehicle(undefined)).toBeNull();
  expect(parseVehicle("bus")).toBeNull();
});