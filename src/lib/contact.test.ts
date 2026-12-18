import { describe, expect, it } from "vitest";
import { normalizePhone, whatsappLink, newGuestId } from "./contact";

describe("normalizePhone", () => {
  it("adds India code to a 10-digit mobile", () => expect(normalizePhone("98765 43210")).toBe("919876543210"));
  it("accepts +91 format", () => expect(normalizePhone("+91-9876543210")).toBe("919876543210"));
  it("strips a leading 0", () => expect(normalizePhone("09876543210")).toBe("919876543210"));
  it("rejects short numbers", () => expect(normalizePhone("12345")).toBeNull());
  it("rejects landline-style starts", () => expect(normalizePhone("1234567890")).toBeNull());
});

it("builds a WhatsApp link", () => {
  expect(whatsappLink("919876543210", "hi there")).toBe("https://wa.me/919876543210?text=hi%20there");
});

it("guest ids satisfy the 8-64 char rule", () => {
  const id = newGuestId();
  expect(id.length).toBeGreaterThanOrEqual(8);
  expect(id.length).toBeLessThanOrEqual(64);
});
