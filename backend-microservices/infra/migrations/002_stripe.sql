CREATE UNIQUE INDEX firm_tenant_link ON platform_firms("tenantId") WHERE "tenantId" IS NOT NULL;
ALTER TABLE platform_firms ADD COLUMN tenant_uuid uuid GENERATED ALWAYS AS ("tenantId"::uuid) STORED REFERENCES tenants(id);

CREATE VIEW tenant_memberships AS
SELECT p.id user_id,p.tenant_id,p.role::text role,p.permissions,p.email,p.password_hash
FROM profiles p LEFT JOIN employees e ON e.id=p.employee_id AND e.tenant_id=p.tenant_id
WHERE p.tenant_id IS NOT NULL AND (p.employee_id IS NULL OR e.status='ACTIVE');

ALTER TABLE invoices ADD UNIQUE(tenant_id,id);
ALTER TABLE payments ADD UNIQUE(tenant_id,id);
ALTER TABLE payment_plans ADD UNIQUE(tenant_id,id);
ALTER TABLE payments ADD FOREIGN KEY(tenant_id,invoice_id) REFERENCES invoices(tenant_id,id);
ALTER TABLE invoices ADD FOREIGN KEY(tenant_id,payment_plan_id) REFERENCES payment_plans(tenant_id,id);
ALTER TABLE payments ADD FOREIGN KEY(tenant_id,payment_plan_id) REFERENCES payment_plans(tenant_id,id);
ALTER TABLE payment_reminders ADD FOREIGN KEY(tenant_id,invoice_id) REFERENCES invoices(tenant_id,id);
CREATE UNIQUE INDEX stripe_payment_once ON payments(tenant_id,provider_payment_id) WHERE provider='STRIPE';

-- Only routing and dispatch identifiers are visible before a tenant transaction.
CREATE TABLE stripe_routes(
 token text PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES tenants, config_id uuid NOT NULL,
 mode text NOT NULL CHECK(mode IN ('TEST','LIVE')), secret_ref text NOT NULL,
 expires_at timestamptz, UNIQUE(tenant_id,config_id,token)
);
CREATE TABLE tenant_stripe_configs(
 id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES tenants, mode text NOT NULL CHECK(mode IN ('TEST','LIVE')),
 account_id text NOT NULL, key_ref text NOT NULL, masked_key text NOT NULL, publishable_key text,
 endpoint_id text, token text UNIQUE, status text NOT NULL CHECK(status IN ('PENDING','ACTIVE','FAILED','DISCONNECTED')),
 version integer NOT NULL DEFAULT 1, verified_at timestamptz, updated_at timestamptz DEFAULT now(),
 UNIQUE(tenant_id,mode), UNIQUE(account_id,mode), UNIQUE(tenant_id,id)
);
ALTER TABLE stripe_routes ADD FOREIGN KEY(tenant_id,config_id) REFERENCES tenant_stripe_configs(tenant_id,id);
CREATE TABLE stripe_attempts(
 id uuid PRIMARY KEY,tenant_id uuid NOT NULL, config_id uuid NOT NULL, resource text NOT NULL,
 metadata jsonb NOT NULL, amount_minor bigint NOT NULL CHECK(amount_minor>0), currency text NOT NULL,
 session_id text, intent_id text, status text NOT NULL DEFAULT 'OPEN', result jsonb, created_at timestamptz DEFAULT now(),
 UNIQUE(config_id,session_id), UNIQUE(config_id,intent_id),
 FOREIGN KEY(tenant_id,config_id) REFERENCES tenant_stripe_configs(tenant_id,id)
);
CREATE UNIQUE INDEX stripe_open_attempt ON stripe_attempts(config_id,resource) WHERE status='OPEN';
CREATE TABLE webhook_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, config_id uuid NOT NULL,
 event_id text NOT NULL, event_type text NOT NULL, object_id text NOT NULL,
 status text NOT NULL DEFAULT 'RECEIVED', attempts integer NOT NULL DEFAULT 0,
 received_at timestamptz DEFAULT now(), processed_at timestamptz, last_error text,
 UNIQUE(config_id,event_id), UNIQUE(tenant_id,id),
 FOREIGN KEY(tenant_id,config_id) REFERENCES tenant_stripe_configs(tenant_id,id)
);
CREATE INDEX stripe_history ON webhook_events(tenant_id,received_at DESC);
CREATE TABLE stripe_dispatch(
 id uuid PRIMARY KEY, tenant_id uuid NOT NULL, due timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,id) REFERENCES webhook_events(tenant_id,id)
);
CREATE INDEX stripe_dispatch_due ON stripe_dispatch(due);
CREATE TABLE stripe_audit(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants,
 actor uuid NOT NULL,action text NOT NULL,created_at timestamptz DEFAULT now()
);
CREATE TABLE stripe_mfa(
 tenant_id uuid NOT NULL REFERENCES tenants, user_id uuid NOT NULL, secret_ref text NOT NULL,
 confirmed boolean DEFAULT false,last_step bigint DEFAULT 0,PRIMARY KEY(tenant_id,user_id)
);
CREATE TABLE stripe_resources(
 tenant_id uuid NOT NULL, config_id uuid NOT NULL, kind text NOT NULL, object_id text NOT NULL,
 status text, amount_minor bigint, currency text, updated_at timestamptz DEFAULT now(),
 PRIMARY KEY(config_id,kind,object_id), FOREIGN KEY(tenant_id,config_id) REFERENCES tenant_stripe_configs(tenant_id,id)
);
CREATE TABLE reconciliation_runs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, config_id uuid NOT NULL,
 checked_at timestamptz DEFAULT now(), discrepancies jsonb NOT NULL,
 FOREIGN KEY(tenant_id,config_id) REFERENCES tenant_stripe_configs(tenant_id,id)
);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['tenant_stripe_configs','stripe_attempts','webhook_events','stripe_audit','stripe_mfa','stripe_resources','reconciliation_runs'] LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
   EXECUTE format('CREATE POLICY isolate ON %I USING (tenant_id = nullif(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id = nullif(current_setting(''app.tenant_id'',true),'''')::uuid)',t);
   EXECUTE format('CREATE INDEX ON %I(tenant_id)',t);
 END LOOP;
END $$;
CREATE FUNCTION resolve_stripe_route(endpoint text) RETURNS TABLE(tenant_id uuid,config_id uuid,mode text,secret_ref text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,app AS $$
 SELECT tenant_id,config_id,mode,secret_ref FROM app.stripe_routes WHERE token=endpoint AND (expires_at IS NULL OR expires_at>now())
$$;
REVOKE ALL ON FUNCTION resolve_stripe_route FROM PUBLIC;
