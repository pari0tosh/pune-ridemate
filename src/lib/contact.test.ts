import { describe, expect, it } from "vitest";
import { isValidPin, maskPhone, newGuestId, normalizeE164Phone, normalizePhone } from "./contact";

describe("normalizePhone", () => {
  it("adds India code to a 10-digit mobile", () =>
    expect(normalizePhone("98765 43210")).toBe("919876543210"));
  it("accepts +91 format", () => expect(normalizePhone("+91-9876543210")).toBe("919876543210"));
  it("strips a leading 0", () => expect(normalizePhone("09876543210")).toBe("919876543210"));
  it("rejects short numbers", () => expect(normalizePhone("12345")).toBeNull());
  it("rejects landline-style starts", () => expect(normalizePhone("1234567890")).toBeNull());
});

describe("normalizeE164Phone", () => {
  it("formats as +91XXXXXXXXXX", () =>
    expect(normalizeE164Phone("9876543210")).toBe("+919876543210"));
  it("rejects invalid numbers", () => expect(normalizeE164Phone("12345")).toBeNull());
});

describe("maskPhone", () => {
  it("masks all but the last 4 digits", () =>
    expect(maskPhone("+919876543210")).toBe("+91 ••••• •3210"));
});

describe("isValidPin", () => {
  it("accepts 6 digits", () => expect(isValidPin("123456")).toBe(true));
  it("rejects shorter or non-numeric PINs", () => {
    expect(isValidPin("12345")).toBe(false);
    expect(isValidPin("12345a")).toBe(false);
  });
});

it("guest ids satisfy the 8-64 char rule", () => {
  const id = newGuestId();
  expect(id.length).toBeGreaterThanOrEqual(8);
  expect(id.length).toBeLessThanOrEqual(64);
});
