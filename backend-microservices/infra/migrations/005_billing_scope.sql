DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['invoices','payments','payment_plans','payment_reminders'] LOOP
   EXECUTE format('ALTER TABLE %I ADD FOREIGN KEY(tenant_id) REFERENCES tenants(id)',t);
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
   EXECUTE format('CREATE POLICY isolate ON %I USING (tenant_id = nullif(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id = nullif(current_setting(''app.tenant_id'',true),'''')::uuid)',t);
 END LOOP;
END $$;
ALTER TABLE clients ADD UNIQUE(tenant_id,id);
ALTER TABLE matters ADD UNIQUE(tenant_id,id);
ALTER TABLE invoices ADD FOREIGN KEY(tenant_id,client_id) REFERENCES clients(tenant_id,id);
ALTER TABLE invoices ADD FOREIGN KEY(tenant_id,matter_id) REFERENCES matters(tenant_id,id);
ALTER TABLE payment_plans ADD FOREIGN KEY(tenant_id,client_id) REFERENCES clients(tenant_id,id);
ALTER TABLE payment_plans ADD FOREIGN KEY(tenant_id,matter_id) REFERENCES matters(tenant_id,id);
CREATE UNIQUE INDEX affiliate_payout_reference ON affiliate_commissions(payout_reference) WHERE payout_reference IS NOT NULL;
