import { createClient } from "npm:@supabase/supabase-js@2.45.0";
import Stripe from "npm:stripe@17.5.0";
Deno.serve(async (req) => {
 const url=Deno.env.get('SUPABASE_URL');const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');const stripeKey=Deno.env.get('STRIPE_SANDBOX_API_KEY');const secret=Deno.env.get('PAYMENTS_SANDBOX_WEBHOOK_SECRET');
 if(!url||!key||!stripeKey||!secret)return new Response('Payments unavailable',{status:503});
 const signature=req.headers.get('stripe-signature');if(!signature)return new Response('Missing signature',{status:400});
 const stripe=new Stripe(stripeKey,{apiVersion:'2024-12-18.acacia'});let event:Stripe.Event;
 try{event=await stripe.webhooks.constructEventAsync(await req.text(),signature,secret);}catch{return new Response('Invalid signature',{status:400});}
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type))return new Response(JSON.stringify({received:true}),{headers:{'Content-Type':'application/json'}});
 const session=event.data.object as Stripe.Checkout.Session;
 if(session.payment_status!=='paid')return new Response(JSON.stringify({received:true}),{headers:{'Content-Type':'application/json'}});
 const invoiceId=session.metadata?.invoice_id;const firmId=session.metadata?.tenant_id;
 if(!invoiceId||!firmId)return new Response('Missing invoice metadata',{status:400});
 const providerId=typeof session.payment_intent==='string'?session.payment_intent:session.payment_intent?.id??session.id;
 const admin=createClient(url,key);
 const {error}=await admin.rpc('record_verified_invoice_payment',{_event_id:event.id,_invoice_id:invoiceId,_firm_id:firmId,_session_id:session.id,_provider_id:providerId,_amount_cents:session.amount_total??0,_currency:session.currency??'usd'});
 if(error)return new Response('Unable to record verified payment',{status:500});
 return new Response(JSON.stringify({received:true}),{headers:{'Content-Type':'application/json'}});
});
