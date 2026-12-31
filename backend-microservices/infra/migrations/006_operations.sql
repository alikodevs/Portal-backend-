CREATE TABLE platform_stripe_inbox(
 event_id text PRIMARY KEY, live boolean NOT NULL, attempts integer NOT NULL DEFAULT 0,
 due timestamptz DEFAULT now(), processed_at timestamptz
);
CREATE INDEX platform_inbox_due ON platform_stripe_inbox(due) WHERE processed_at IS NULL;
CREATE FUNCTION stripe_health() RETURNS TABLE(firm text,environment text,state text,pending int,failed int,discrepancies int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,app AS $$
 SELECT t.name::text,c.mode,c.status,
 (SELECT count(*)::int FROM webhook_events w WHERE w.config_id=c.id AND w.status NOT IN ('DEAD_LETTER','PROCESSED')),
 (SELECT count(*)::int FROM webhook_events w WHERE w.config_id=c.id AND w.status='DEAD_LETTER'),
 (SELECT jsonb_array_length(r.discrepancies) FROM reconciliation_runs r WHERE r.config_id=c.id ORDER BY r.checked_at DESC LIMIT 1)
 FROM tenant_stripe_configs c JOIN tenants t ON t.id=c.tenant_id ORDER BY t.name,c.mode
$$;
REVOKE ALL ON FUNCTION stripe_health FROM PUBLIC;
