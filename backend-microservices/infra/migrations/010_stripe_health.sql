-- Only operational fields may cross the tenant boundary into platform support.
DROP FUNCTION stripe_health();
CREATE FUNCTION stripe_health() RETURNS TABLE(
  firm text, environment text, state text, pending int, failed int, discrepancies int,
  connection_type text, card_status text, payout_status text, verified_at timestamptz, last_event_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,app AS $$
  SELECT t.name::text, c.mode, coalesce(c.status,'UNCONNECTED'),
    (SELECT count(*)::int FROM webhook_events w WHERE w.config_id=c.id AND w.status NOT IN ('DEAD_LETTER','PROCESSED')),
    (SELECT count(*)::int FROM webhook_events w WHERE w.config_id=c.id AND w.status='DEAD_LETTER'),
    (SELECT jsonb_array_length(r.discrepancies) FROM reconciliation_runs r WHERE r.config_id=c.id ORDER BY r.checked_at DESC LIMIT 1),
    c.connection_type,c.card_status,c.payout_status,c.verified_at,
    (SELECT max(w.received_at) FROM webhook_events w WHERE w.config_id=c.id)
  FROM tenants t LEFT JOIN tenant_stripe_configs c ON t.id=c.tenant_id ORDER BY t.name,t.id,c.mode
$$;
REVOKE ALL ON FUNCTION stripe_health FROM PUBLIC;
