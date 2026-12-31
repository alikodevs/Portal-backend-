-- Run inside a rolled-back transaction against a clean migrated test database.
INSERT INTO tenants(id,name) VALUES('00000000-0000-4000-8000-000000000001','Alpha'),('00000000-0000-4000-8000-000000000002','Beta');
INSERT INTO invoices(id,tenant_id,amount) VALUES('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001',25);
SET LOCAL ROLE stripe_runtime;
SELECT set_config('app.tenant_id','00000000-0000-4000-8000-000000000001',true);
INSERT INTO tenant_stripe_configs(id,tenant_id,mode,account_id,key_ref,masked_key,status)
VALUES('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','TEST','acct_A','ref','masked','ACTIVE');
INSERT INTO stripe_attempts(id,tenant_id,config_id,resource,metadata,amount_minor,currency,session_id)
VALUES('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000004','invoice',jsonb_build_object('invoiceId','00000000-0000-4000-8000-000000000003'::uuid),2500,'usd','cs_test');
INSERT INTO webhook_events(id,tenant_id,config_id,event_id,event_type,object_id,status)
VALUES('00000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000004','evt_test','checkout.session.completed','cs_test','PROCESSING');
SELECT * FROM settle_stripe('00000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000005','pi_test',NULL);
SELECT * FROM settle_stripe('00000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000005','pi_test',NULL);
SELECT set_config('app.tenant_id','00000000-0000-4000-8000-000000000002',true);
DO $check$
BEGIN
 IF EXISTS(SELECT FROM stripe_attempts) THEN RAISE EXCEPTION 'tenant leak'; END IF;
 BEGIN
   INSERT INTO stripe_audit(tenant_id,actor,action) VALUES('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','invalid');
   RAISE EXCEPTION 'cross tenant insert allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $check$;
SELECT set_config('app.tenant_id','',true);
DO $check$
BEGIN
 IF EXISTS(SELECT FROM tenant_stripe_configs) THEN RAISE EXCEPTION 'unscoped access'; END IF;
END $check$;
RESET ROLE;
DO $check$
BEGIN
 IF (SELECT count(*) FROM payments WHERE invoice_id='00000000-0000-4000-8000-000000000003')<>1 OR (SELECT status FROM invoices WHERE id='00000000-0000-4000-8000-000000000003')<>'PAID'
 OR (SELECT count(*) FROM billing_outbox_events WHERE tenant_id='00000000-0000-4000-8000-000000000001')<>1 THEN RAISE EXCEPTION 'non-atomic settlement'; END IF;
END $check$;
SELECT 'RLS and duplicate settlement OK' AS result;
