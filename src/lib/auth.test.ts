import { describe, expect, it } from "vitest";
import { wrongPinErrorMessage } from "./auth.functions";
import { phoneToSyntheticEmail } from "./contact";

describe("PIN auth helpers", () => {
  it("returns generic wrong-PIN error when unlocked and lockout error when locked", () => {
    const unlocked = wrongPinErrorMessage(false);
    const locked = wrongPinErrorMessage(true);
    expect(unlocked).toBe("Wrong PIN for this number");
    expect(locked).toContain("15 minutes");
    expect(unlocked).not.toContain("@users.ridemate.invalid");
    expect(locked).not.toContain("@users.ridemate.invalid");
  });

  it("maps valid Indian mobile numbers to deterministic synthetic email", () => {
    expect(phoneToSyntheticEmail("9876543210")).toBe("919876543210@users.ridemate.invalid");
    expect(phoneToSyntheticEmail("+91 98765 43210")).toBe("919876543210@users.ridemate.invalid");
  });
});
