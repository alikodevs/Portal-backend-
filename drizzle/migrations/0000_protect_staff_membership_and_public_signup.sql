CREATE TABLE public.user_roles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 role public.user_role NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (user_id, tenant_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read their own protected memberships" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
INSERT INTO public.user_roles (user_id, tenant_id, role)
SELECT id, tenant_id, role FROM public.profiles WHERE tenant_id IS NOT NULL AND role IS NOT NULL
ON CONFLICT DO NOTHING;
ALTER TABLE public.profiles ALTER COLUMN role SET DEFAULT NULL;
COMMENT ON COLUMN public.profiles.role IS 'DEPRECATED as authorization source: protected memberships live in public.user_roles. Retained for legacy policy compatibility; client writes are prohibited.';
CREATE OR REPLACE FUNCTION public.protect_profile_membership()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF current_user IN ('anon', 'authenticated') THEN
  IF TG_OP = 'INSERT' THEN
   IF NEW.role IS NOT NULL OR NEW.tenant_id IS NOT NULL THEN
    RAISE EXCEPTION 'Staff membership can only be assigned by an authorized invitation' USING ERRCODE = '42501';
   END IF;
  ELSIF NEW.role IS DISTINCT FROM OLD.role OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
   RAISE EXCEPTION 'Staff membership cannot be changed through profile settings' USING ERRCODE = '42501';
  END IF;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_profile_membership() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER protect_profile_membership BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_profile_membership();
CREATE OR REPLACE FUNCTION public.current_staff_membership()
RETURNS TABLE (tenant_id uuid, role public.user_role)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
 SELECT r.tenant_id, r.role FROM public.user_roles r WHERE r.user_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.current_staff_membership() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_staff_membership() TO authenticated, service_role;