ALTER TABLE stripe_mfa
  ADD COLUMN attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN window_start timestamptz NOT NULL DEFAULT now();
