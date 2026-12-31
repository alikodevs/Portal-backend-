ALTER TABLE webhook_events ADD COLUMN lease_until timestamptz;
CREATE INDEX webhook_lease ON webhook_events(tenant_id,lease_until) WHERE status='PROCESSING';
