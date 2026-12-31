ALTER TABLE tenant_stripe_configs
  ADD COLUMN connection_type text NOT NULL DEFAULT 'KEY' CHECK (connection_type IN ('KEY','CONNECT')),
  ADD COLUMN card_status text,
  ADD COLUMN payout_status text,
  ADD COLUMN requirements_status text,
  ADD CONSTRAINT sandbox_connect CHECK (connection_type <> 'CONNECT' OR (
    mode = 'TEST' AND account_id ~ '^acct_[a-zA-Z0-9]+$' AND key_ref = '' AND masked_key = ''
    AND token IS NULL AND endpoint_id IS NULL AND publishable_key IS NULL
  ));

-- Short-lived authorization for Connect.js to renew an expired Account Session.
ALTER TABLE stripe_mfa
  ADD COLUMN connect_grant_hash text,
  ADD COLUMN connect_grant_until timestamptz;
