import { supabase } from "@/integrations/supabase/client";

export async function getVerifiedStaffTenantId(): Promise<string> {
  const { data, error } = await supabase.rpc("current_staff_membership");
  if (error || data?.length !== 1 || !data[0]?.tenant_id) throw new Error("A single verified firm membership is required.");
  const tenantId = data[0].tenant_id;
  const access = await supabase.rpc("has_verified_staff_access", { _tenant_id: tenantId });
  if (access.error || !access.data) throw new Error("Verify your staff session before changing firm records.");
  return tenantId;
}