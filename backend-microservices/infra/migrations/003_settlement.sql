-- A verified, claimed event and its local attempt are required for every online payment.
CREATE FUNCTION settle_stripe(event_key uuid,attempt_key uuid,intent text,client_key uuid)
RETURNS TABLE(id uuid,"invoiceId" uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,app AS $$
DECLARE
 a app.stripe_attempts%ROWTYPE;
 inv app.invoices%ROWTYPE;
 prior app.payments%ROWTYPE;
 balance bigint;
 invoice_key uuid;
 payment_key uuid := gen_random_uuid();
 tenant uuid := nullif(current_setting('app.tenant_id',true),'')::uuid;
BEGIN
 SELECT s.* INTO STRICT a FROM app.stripe_attempts s JOIN app.webhook_events w
 ON w.tenant_id=s.tenant_id AND w.config_id=s.config_id AND w.id=event_key
 WHERE s.tenant_id=tenant AND s.id=attempt_key AND w.status='PROCESSING'
 AND ((w.object_id=s.session_id AND w.event_type IN ('checkout.session.completed','checkout.session.async_payment_succeeded'))
 OR (w.object_id=s.intent_id AND w.event_type='payment_intent.succeeded')) FOR UPDATE OF s;
 IF intent IS NULL OR intent NOT LIKE 'pi\_%' OR (a.intent_id IS NOT NULL AND a.intent_id<>intent)
 THEN RAISE EXCEPTION 'Invalid payment reference'; END IF;
 invoice_key := (a.metadata->>'invoiceId')::uuid;
 SELECT p.* INTO prior FROM app.payments p WHERE p.tenant_id=tenant AND p.provider='STRIPE' AND p.provider_payment_id=intent;
 IF FOUND THEN
   IF prior.status<>'SUCCESS' OR prior.amount*100<>a.amount_minor OR (invoice_key IS NOT NULL AND invoice_key<>prior.invoice_id)
     OR a.intent_id IS DISTINCT FROM intent THEN RAISE EXCEPTION 'Reference mismatch'; END IF;
   RETURN QUERY SELECT prior.id,prior.invoice_id;
   RETURN;
 END IF;
 IF a.status<>'OPEN' THEN RAISE EXCEPTION 'Attempt closed'; END IF;
 IF invoice_key IS NULL THEN
   IF a.metadata->>'appointmentId' IS NULL OR NOT EXISTS(SELECT FROM app.clients c WHERE c.tenant_id=tenant AND c.id=client_key)
   THEN RAISE EXCEPTION 'Missing appointment or client'; END IF;
   invoice_key:=gen_random_uuid();
   INSERT INTO app.invoices(id,tenant_id,client_id,invoice_number,amount,currency)
   VALUES(invoice_key,tenant,client_key,'CONS-'||(a.metadata->>'appointmentId'),a.amount_minor/100.0,upper(a.currency));
 END IF;
 SELECT i.* INTO STRICT inv FROM app.invoices i WHERE i.id=invoice_key AND i.tenant_id=tenant FOR UPDATE;
 SELECT (inv.amount-coalesce(sum(p.amount),0))*100 INTO balance FROM app.payments p WHERE p.tenant_id=tenant AND p.invoice_id=inv.id AND p.status='SUCCESS';
 IF inv.status NOT IN ('DUE','OVERDUE') OR lower(inv.currency)<>lower(a.currency) OR balance<>a.amount_minor
 THEN RAISE EXCEPTION 'Invoice balance or currency changed'; END IF;
 INSERT INTO app.payments(id,tenant_id,invoice_id,payment_plan_id,amount,status,provider,provider_payment_id)
 VALUES(payment_key,tenant,inv.id,inv.payment_plan_id,a.amount_minor/100.0,'SUCCESS','STRIPE',intent);
 UPDATE app.invoices i SET status='PAID',paid_at=now() WHERE i.id=invoice_key;
 UPDATE app.stripe_attempts s SET intent_id=intent,status='SETTLED' WHERE s.id=a.id;
 INSERT INTO app.billing_outbox_events(id,tenant_id,event_type,payload) VALUES(gen_random_uuid(),tenant,'payment.succeeded',
 jsonb_strip_nulls(jsonb_build_object('paymentId',payment_key,'invoiceId',inv.id,'clientId',inv.client_id,'amount',a.amount_minor/100.0,
 'invoicePaid',true,'appointmentId',a.metadata->>'appointmentId')));
 RETURN QUERY SELECT payment_key,inv.id;
END $$;
REVOKE ALL ON FUNCTION settle_stripe FROM PUBLIC;
