import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2.45.0";
import { z } from "npm:zod@3.25.76";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const DEFAULT_TENANT_ID = "00000000-0000-0000-0000-000000000001";

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);

const contactSchema = z.object({
  kind: z.literal("contact"),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().max(30).optional().nullable(),
  caseType: z.string().trim().max(50).optional().nullable(),
  message: z.string().trim().min(5).max(5000),
});

const bookingSchema = z.object({
  kind: z.literal("booking"),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().min(5).max(30),
  appointmentType: z.string().trim().min(1).max(50),
  applicationType: z.string().trim().min(1).max(50),
  uscisFormCode: z.string().trim().max(20).optional().nullable(),
  dateTime: z.string().datetime(),
  clientNote: z.string().trim().max(2000).optional().nullable(),
});

const bodySchema = z.discriminatedUnion("kind", [contactSchema, bookingSchema]);

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return json({ error: "Invalid input", details: parsed.error.flatten() }, 400);
  }
  const data = parsed.data;

  try {
    if (data.kind === "contact") {
      const { error } = await admin.from("leads").insert({
        tenant_id: DEFAULT_TENANT_ID,
        full_name: data.name,
        email: data.email,
        phone: data.phone ?? null,
        case_type: (data.caseType as unknown) ?? "NOT_SURE",
        source: "contact_form",
        status: "NEW",
        notes: data.message,
      });
      if (error) throw error;
      return json({ ok: true });
    }

    // Paid booking is unavailable until hosted Checkout is connected.
    // Never accept a browser callback as evidence of payment.
    return json({ error: "Online booking is temporarily unavailable. Please contact the firm to schedule." }, 503);
  } catch (_e) {
    return json({ error: "Unable to submit. Please try again or contact us directly." }, 500);
  }
});
