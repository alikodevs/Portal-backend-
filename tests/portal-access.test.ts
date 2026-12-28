import { describe, it, expect } from "bun:test";
import { resolvePortalAccess } from "../src/lib/portalAccess";

describe("separate client and staff dashboard access", () => {
  it("does not classify staff as clients even with a legacy linked client record", () => {
    expect(resolvePortalAccess(true, true)).toEqual({ isStaff: true, isClient: false });
  });
  it("does not grant a client staff access", () => {
    expect(resolvePortalAccess(false, true)).toEqual({ isStaff: false, isClient: true });
  });
  it("does not grant an unlinked account a role", () => {
    expect(resolvePortalAccess(false, false)).toEqual({ isStaff: false, isClient: false });
  });
});