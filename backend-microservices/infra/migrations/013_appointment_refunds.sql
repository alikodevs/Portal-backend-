-- Only a claimed refund event and the original, fully paid consultation can
-- complete a cancellation. Other refunds remain visible in Stripe history.
CREATE FUNCTION settle_appointment_refund(event_key uuid, intent text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,app AS $$
DECLARE
  tenant uuid := nullif(current_setting('app.tenant_id',true),'')::uuid;
  payment_key uuid;
  appointment_key uuid;
BEGIN
  SELECT p.id, ap.id INTO STRICT payment_key, appointment_key
  FROM app.webhook_events w
  JOIN app.tenant_stripe_configs c ON c.tenant_id=w.tenant_id AND c.id=w.config_id
  JOIN app.stripe_resources r ON r.tenant_id=c.tenant_id AND r.config_id=c.id
    AND r.kind='refund' AND r.object_id=w.object_id
  JOIN app.stripe_attempts a ON a.tenant_id=c.tenant_id AND a.config_id=c.id AND a.intent_id=intent
  JOIN app.payments p ON p.tenant_id=a.tenant_id AND p.provider='STRIPE' AND p.provider_payment_id=a.intent_id
  JOIN app.invoices i ON i.tenant_id=p.tenant_id AND i.id=p.invoice_id
  JOIN app.appointments ap ON ap.tenant_id=p.tenant_id AND ap.payment_id=p.id AND ap.invoice_id=i.id
  WHERE w.tenant_id=tenant AND w.id=event_key AND w.status='PROCESSING'
    AND w.event_type IN ('refund.created','refund.updated')
    AND c.connection_type='CONNECT' AND c.mode='TEST'
    AND r.status='succeeded' AND r.amount_minor=a.amount_minor AND r.currency=a.currency
    AND a.status='PAID' AND a.metadata->>'kind' IN ('booking','appointment')
    AND a.metadata->>'appointmentId'=ap.id::text
    AND p.status IN ('SUCCESS','REFUNDED') AND p.amount*100=a.amount_minor
    AND lower(i.currency)=a.currency AND ap.consultation_fee*100=a.amount_minor
    AND ap.status='CANCELLED' AND ap.payment_status='REFUND_PENDING'
  FOR UPDATE OF p,ap;

  UPDATE app.payments SET status='REFUNDED' WHERE tenant_id=tenant AND id=payment_key;
  UPDATE app.appointments SET payment_status='REFUNDED' WHERE tenant_id=tenant AND id=appointment_key;
  RETURN true;
EXCEPTION WHEN NO_DATA_FOUND THEN
  RETURN false;
END $$;
REVOKE ALL ON FUNCTION settle_appointment_refund FROM PUBLIC;
