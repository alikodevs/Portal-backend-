CREATE TABLE platform_checkout_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id uuid NOT NULL REFERENCES platform_firms(id),
  mode text NOT NULL CHECK (mode IN ('test','live')),
  fingerprint text NOT NULL,
  session_id text UNIQUE,
  state text NOT NULL DEFAULT 'OPEN' CHECK (state IN ('OPEN','EXPIRED','COMPLETE')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX platform_pending_checkout ON platform_checkout_operations(firm_id) WHERE state='OPEN';
CREATE INDEX stripe_outstanding ON stripe_attempts(config_id,created_at) WHERE status IN ('OPEN','SETTLED');
