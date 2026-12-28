import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2.45.0";
import Stripe from "npm:stripe@17.5.0";

import { z } from "npm:zod@3.25.76";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const STRIPE_KEY = Deno.env.get("STRIPE_SANDBOX_API_KEY");
const requestSchema = z.object({ invoice_id: z.string().uuid() });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const jwt = authHeader.replace("Bearer ", "");
    if (!jwt) return json({ error: "Unauthorized" }, 401);

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);
    const { data: userRes, error: userErr } = await admin.auth.getUser(jwt);
    if (userErr || !userRes.user) return json({ error: "Unauthorized" }, 401);
    const user = userRes.user;

    const body = await req.json().catch(() => ({}));
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) return json({ error: "Valid invoice_id required" }, 400);
    const { invoice_id } = parsed.data;

    const { data: invoice, error: invErr } = await admin
      .from("invoices")
      .select("id, tenant_id, client_id, matter_id, amount, status, currency, line_items, payment_plan_id, clients(user_id, email, full_name)")
      .eq("id", invoice_id)
      .maybeSingle();
    if (invErr || !invoice) return json({ error: "Invoice not found" }, 404);
    if (!["DUE", "OVERDUE"].includes(invoice.status ?? "")) return json({ error: "Invoice is not payable" }, 400);

    // Authorize: client owner OR same-tenant staff
    const isOwner = (invoice.clients as any)?.user_id === user.id;
    let isStaff = false;
    if (!isOwner) {
      const scoped = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY") ?? "", { global: { headers: { Authorization: authHeader } } });
      const { data: allowed, error: accessError } = await scoped.rpc("has_verified_staff_access", { _tenant_id: invoice.tenant_id });
      isStaff = !accessError && allowed === true;
    }
    if (!isOwner && !isStaff) return json({ error: "Forbidden" }, 403);
    if (isStaff) {
      const scoped = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY") ?? "", { global: { headers: { Authorization: authHeader } } });
      const { data: allowed, error } = await scoped.rpc("has_permission", { _module: "billing", _action: "edit", _tenant_id: invoice.tenant_id, _matter_id: invoice.matter_id });
      if (error || !allowed) return json({ error: "Forbidden" }, 403);
    }

    const origin = req.headers.get("origin") ?? "";
    const allowedOrigin = origin === "https://serawitlaw.lovable.app" || origin === "http://localhost:8080" || /^https:\/\/id-preview--ee6e6880-5ba9-443d-8370-98c5d3cda35e\.lovable\.app$/.test(origin);
    if (!allowedOrigin) return json({ error: "Invalid return address" }, 400);
    const amountCents = Math.round(Number(invoice.amount) * 100);
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) return json({ error: "Invalid invoice amount" }, 400);
    if (!STRIPE_KEY) return json({ error: "Payments are unavailable. Please contact the firm." }, 503);
    const stripe = new Stripe(STRIPE_KEY, { apiVersion: "2024-12-18.acacia" });

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      customer_email: (invoice.clients as any)?.email ?? user.email ?? undefined,
      line_items: [{
        price_data: {
          currency: (invoice.currency || "usd").toLowerCase(),
          product_data: { name: `Invoice ${invoice.id.slice(0, 8).toUpperCase()}` },
          unit_amount: amountCents,
        },
        quantity: 1,
      }],
      success_url: `${origin}/client/payments?paid=1&invoice=${invoice.id}`,
      cancel_url: `${origin}/client/payments?canceled=1`,
      metadata: {
        invoice_id: invoice.id,
        tenant_id: invoice.tenant_id,
        client_id: invoice.client_id ?? "",
        payment_plan_id: invoice.payment_plan_id ?? "",
      },
    });

    const { error: saveError } = await admin.from("invoices").update({ stripe_checkout_session_id: session.id }).eq("id", invoice.id);
    if (saveError) {
      await stripe.checkout.sessions.expire(session.id);
      return json({ error: "Unable to save checkout. Please try again." }, 503);
    }

    return json({ url: session.url, sessionId: session.id });
  } catch (e) {
    return json({ error: "Unable to open secure checkout. Please try again or contact the firm." }, 503);
  }
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
