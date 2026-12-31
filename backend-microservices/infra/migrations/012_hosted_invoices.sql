CREATE TABLE stripe_invoice_customers (
 tenant_id uuid NOT NULL, config_id uuid NOT NULL, client_id uuid NOT NULL,
 operation_id uuid NOT NULL DEFAULT gen_random_uuid(), customer_id text,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(config_id,client_id), UNIQUE(config_id,customer_id),
 FOREIGN KEY(tenant_id,client_id) REFERENCES clients(tenant_id,id),
 FOREIGN KEY(tenant_id,config_id) REFERENCES tenant_stripe_configs(tenant_id,id)
);
ALTER TABLE stripe_invoice_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE stripe_invoice_customers FORCE ROW LEVEL SECURITY;
CREATE POLICY isolate ON stripe_invoice_customers USING
 (tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE stripe_attempts ADD COLUMN hosted_invoice_id text,
 ADD COLUMN hosted_state text CHECK(hosted_state IN ('PREPARING','DRAFT','ISSUED','PAID','REVIEW')),
 ADD UNIQUE(config_id,hosted_invoice_id);
CREATE UNIQUE INDEX one_hosted_invoice ON stripe_attempts(tenant_id,resource) WHERE hosted_state IS NOT NULL;

-- Lock the same invoice for all channels and modes before reserving collection.
CREATE FUNCTION guard_invoice_collection() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,app AS $$
DECLARE inv app.invoices%ROWTYPE; balance bigint;
BEGIN
 IF NEW.resource NOT LIKE 'invoice/%' THEN RETURN NEW; END IF;
 IF NEW.tenant_id IS DISTINCT FROM nullif(current_setting('app.tenant_id',true),'')::uuid
   OR NEW.resource IS DISTINCT FROM 'invoice/'||(NEW.metadata->>'invoiceId') THEN
   RAISE EXCEPTION 'Invoice scope mismatch'; END IF;
 SELECT * INTO STRICT inv FROM invoices WHERE tenant_id=NEW.tenant_id AND id=(NEW.metadata->>'invoiceId')::uuid FOR UPDATE;
 IF EXISTS(SELECT FROM stripe_attempts a WHERE a.tenant_id=NEW.tenant_id AND a.resource=NEW.resource
    AND (a.hosted_state IS NOT NULL OR (NEW.hosted_state IS NOT NULL AND a.status IN ('OPEN','SETTLED')))
    AND NOT (a.hosted_state IS NOT NULL AND NEW.hosted_state IS NOT NULL AND a.config_id=NEW.config_id))
    OR (inv.stripe_invoice_id IS NOT NULL AND NEW.hosted_state IS NULL)
 THEN RAISE EXCEPTION 'Invoice collection already reserved' USING ERRCODE='23505'; END IF;
 IF NEW.hosted_state IS NOT NULL THEN
   SELECT (inv.amount-coalesce(sum(amount),0))*100 INTO balance FROM payments
    WHERE tenant_id=inv.tenant_id AND invoice_id=inv.id AND status='SUCCESS';
   IF inv.status NOT IN ('DUE','OVERDUE') OR inv.client_id IS DISTINCT FROM (NEW.metadata->>'clientId')::uuid
     OR inv.stripe_checkout_session_id IS NOT NULL OR inv.stripe_invoice_id IS NOT NULL
     OR lower(inv.currency)<>'usd' OR NEW.currency<>'usd' OR balance<>NEW.amount_minor
   THEN RAISE EXCEPTION 'Invoice balance or collection changed' USING ERRCODE='23505'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_invoice_collection BEFORE INSERT ON stripe_attempts
FOR EACH ROW EXECUTE FUNCTION guard_invoice_collection();

CREATE FUNCTION protect_hosted_invoice() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,app AS $$
DECLARE target uuid;
BEGIN
 IF TG_TABLE_NAME='payments' THEN
   IF NEW.provider='STRIPE' THEN RETURN NEW; END IF;
   target:=NEW.invoice_id;
   PERFORM 1 FROM invoices WHERE id=target AND tenant_id=NEW.tenant_id FOR UPDATE;
 ELSE
   target:=OLD.id;
 END IF;
 IF EXISTS (SELECT FROM stripe_attempts WHERE resource='invoice/'||target::text AND hosted_state IS NOT NULL)
 THEN RAISE EXCEPTION 'Hosted invoice requires Stripe review' USING ERRCODE='23505'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_hosted_payment BEFORE INSERT ON payments FOR EACH ROW EXECUTE FUNCTION protect_hosted_invoice();
CREATE TRIGGER protect_hosted_edit BEFORE UPDATE OF amount,currency,client_id,line_items,invoice_number,due_date OR DELETE ON invoices
 FOR EACH ROW EXECUTE FUNCTION protect_hosted_invoice();
CREATE TRIGGER protect_hosted_void BEFORE UPDATE OF status ON invoices FOR EACH ROW WHEN (NEW.status='VOID')
 EXECUTE FUNCTION protect_hosted_invoice();

-- A single verified InvoicePayment allocation can post only once on the original account.
CREATE FUNCTION settle_hosted_invoice(event_key uuid, attempt_key uuid, allocation text, intent text, cents bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,app AS $$
DECLARE
 a app.stripe_attempts%ROWTYPE; inv app.invoices%ROWTYPE; prior app.payments%ROWTYPE;
 tenant uuid := nullif(current_setting('app.tenant_id',true),'')::uuid;
 balance bigint; payment_key uuid := gen_random_uuid();
BEGIN
 SELECT s.* INTO STRICT a FROM stripe_attempts s JOIN webhook_events w
 ON w.tenant_id=s.tenant_id AND w.config_id=s.config_id AND w.id=event_key
 WHERE s.tenant_id=tenant AND s.id=attempt_key AND w.status='PROCESSING'
 AND s.hosted_state IN ('ISSUED','PAID') AND s.currency='usd'
 AND ((w.object_id=s.hosted_invoice_id AND w.event_type='invoice.paid')
 OR (w.object_id=allocation AND w.event_type='invoice_payment.paid')) FOR UPDATE OF s;
 IF allocation IS NULL OR allocation !~ '^inpay_[A-Za-z0-9]+$' OR intent IS NULL OR intent !~ '^pi_[A-Za-z0-9]+$'
 OR cents IS NULL OR cents<=0 OR cents>a.amount_minor THEN RAISE EXCEPTION 'Invalid allocation'; END IF;
 SELECT * INTO STRICT inv FROM invoices WHERE id=(a.metadata->>'invoiceId')::uuid AND tenant_id=tenant
  AND stripe_invoice_id=a.hosted_invoice_id AND client_id=(a.metadata->>'clientId')::uuid AND lower(currency)=a.currency FOR UPDATE;
 SELECT * INTO prior FROM payments WHERE tenant_id=tenant AND provider='STRIPE' AND provider_payment_id=allocation;
 IF FOUND THEN
   IF prior.invoice_id<>inv.id OR prior.amount*100<>cents THEN RAISE EXCEPTION 'Allocation mismatch'; END IF;
   RETURN;
 END IF;
 SELECT (inv.amount-coalesce(sum(amount),0))*100 INTO balance FROM payments
  WHERE invoice_id=inv.id AND tenant_id=tenant AND status='SUCCESS';
 IF inv.status NOT IN ('DUE','OVERDUE') OR cents>balance THEN RAISE EXCEPTION 'Invoice balance changed'; END IF;
 INSERT INTO payments(id,tenant_id,invoice_id,payment_plan_id,amount,status,provider,provider_payment_id)
 VALUES(payment_key,tenant,inv.id,inv.payment_plan_id,cents/100.0,'SUCCESS','STRIPE',allocation);
 IF balance=cents THEN
   UPDATE invoices SET status='PAID',paid_at=now() WHERE tenant_id=tenant AND id=inv.id;
   UPDATE stripe_attempts SET hosted_state='PAID',status='PAID' WHERE id=a.id;
 END IF;
 INSERT INTO billing_outbox_events(id,tenant_id,event_type,payload) VALUES(gen_random_uuid(),tenant,'payment.succeeded',
 jsonb_build_object('paymentId',payment_key,'invoiceId',inv.id,'clientId',inv.client_id,'amount',cents/100.0,
 'invoicePaid',balance=cents,'allocationId',allocation,'intentId',intent));
END $$;
REVOKE ALL ON FUNCTION settle_hosted_invoice FROM PUBLIC;
