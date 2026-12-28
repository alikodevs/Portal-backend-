import { describe, expect, it } from "bun:test";
import { needsStaffVerification } from "../src/lib/staffSecurity";

describe("mandatory staff two-step verification", () => {
  it("requires verification for password-only staff sessions", () => {
    expect(needsStaffVerification(true, "aal1")).toBe(true);
  });
  it("allows a verified staff session", () => {
    expect(needsStaffVerification(true, "aal2")).toBe(false);
  });
  it("fails closed when the staff assurance level is unknown", () => {
    expect(needsStaffVerification(true, null)).toBe(true);
  });
  it("does not require staff verification for clients", () => {
    expect(needsStaffVerification(false, "aal1")).toBe(false);
  });
});