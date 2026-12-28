// These routing decisions consume verified server responses, never stored roles.
export function resolvePortalAccess(hasStaffMembership: boolean, hasClientRecord: boolean) {
  return { isStaff: hasStaffMembership, isClient: !hasStaffMembership && hasClientRecord };
}