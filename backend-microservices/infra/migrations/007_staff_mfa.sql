-- Keep factor secrets out of the profiles returned by the portal.
CREATE TABLE staff_mfa (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  secret_ref text NOT NULL,
  pending_login uuid,
  last_step bigint NOT NULL DEFAULT -1,
  last_login uuid,
  window_start timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, user_id)
);
REVOKE ALL ON staff_mfa FROM PUBLIC;
