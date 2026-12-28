CREATE TABLE public.roles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 key text NOT NULL, name text NOT NULL, legacy_role public.user_role, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id,key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roles TO authenticated;
GRANT ALL ON public.roles TO service_role;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.permissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), module text NOT NULL, action text NOT NULL,
 scope text NOT NULL DEFAULT 'all', UNIQUE(module,action,scope),
 CONSTRAINT permissions_action_valid CHECK (action IN ('view','create','edit','delete','export')),
 CONSTRAINT permissions_scope_valid CHECK (scope IN ('own','team','all'))
);
GRANT SELECT ON public.permissions TO authenticated;
GRANT ALL ON public.permissions TO service_role;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read permission catalog" ON public.permissions FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.current_staff_membership()) AND auth.jwt()->>'aal'='aal2');

CREATE TABLE public.role_permissions (
 role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
 permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
 PRIMARY KEY(role_id,permission_id)
);
GRANT SELECT, INSERT, DELETE ON public.role_permissions TO authenticated;
GRANT ALL ON public.role_permissions TO service_role;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ADD COLUMN custom_role_id uuid REFERENCES public.roles(id);

CREATE TABLE public.staff_invitations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 email text NOT NULL, full_name text NOT NULL, role_id uuid NOT NULL REFERENCES public.roles(id),
 invited_by uuid NOT NULL, expires_at timestamptz NOT NULL DEFAULT (now()+interval '7 days'),
 accepted_at timestamptz, accepted_by uuid, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.staff_invitations TO authenticated;
GRANT ALL ON public.staff_invitations TO service_role;
ALTER TABLE public.staff_invitations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.ethical_walls (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 matter_id uuid NOT NULL REFERENCES public.matters(id), user_id uuid NOT NULL,
 reason text NOT NULL, created_by uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(matter_id,user_id)
);
GRANT SELECT, INSERT, DELETE ON public.ethical_walls TO authenticated;
GRANT ALL ON public.ethical_walls TO service_role;
ALTER TABLE public.ethical_walls ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_manage_firm_security(_tenant_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT COALESCE(auth.jwt()->>'aal','')='aal2' AND EXISTS(
  SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.tenant_id=_tenant_id AND r.role IN ('SUPER_ADMIN','FIRM_ADMIN')
 );
$$;
REVOKE ALL ON FUNCTION public.can_manage_firm_security(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_manage_firm_security(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.has_permission(_module text, _action text, _tenant_id uuid, _matter_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT COALESCE(auth.jwt()->>'aal','')='aal2'
 AND NOT EXISTS(SELECT 1 FROM public.ethical_walls w WHERE w.matter_id=_matter_id AND w.user_id=auth.uid())
 AND EXISTS(
 SELECT 1 FROM public.user_roles u
 JOIN public.roles r ON r.tenant_id=u.tenant_id AND ((u.custom_role_id IS NOT NULL AND r.id=u.custom_role_id) OR (u.custom_role_id IS NULL AND r.legacy_role=u.role))
 JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id
 WHERE u.user_id=auth.uid() AND u.tenant_id=_tenant_id AND p.module=_module AND p.action=_action
 AND (p.scope='all' OR (_matter_id IS NOT NULL AND EXISTS(
 SELECT 1 FROM public.case_assignments a JOIN public.employees e ON e.id=a.employee_id
 WHERE a.matter_id=_matter_id AND a.tenant_id=_tenant_id AND a.status='ACTIVE'
 AND lower(e.email)=lower(auth.jwt()->>'email')
 )))
 );
$$;
REVOKE ALL ON FUNCTION public.has_permission(text,text,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.has_permission(text,text,uuid,uuid) TO authenticated,service_role;

CREATE POLICY "Verified staff read firm roles" ON public.roles FOR SELECT TO authenticated USING(public.has_verified_staff_access(tenant_id));
CREATE POLICY "Owners manage firm roles" ON public.roles FOR ALL TO authenticated USING(public.can_manage_firm_security(tenant_id)) WITH CHECK(public.can_manage_firm_security(tenant_id));
CREATE POLICY "Verified staff read role permissions" ON public.role_permissions FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.roles r WHERE r.id=role_id AND public.has_verified_staff_access(r.tenant_id)));
CREATE POLICY "Owners manage role permissions" ON public.role_permissions FOR ALL TO authenticated USING(EXISTS(SELECT 1 FROM public.roles r WHERE r.id=role_id AND public.can_manage_firm_security(r.tenant_id))) WITH CHECK(EXISTS(SELECT 1 FROM public.roles r WHERE r.id=role_id AND public.can_manage_firm_security(r.tenant_id)));
CREATE POLICY "Owners read staff invitations" ON public.staff_invitations FOR SELECT TO authenticated USING(public.can_manage_firm_security(tenant_id));
CREATE POLICY "Owners manage ethical walls" ON public.ethical_walls FOR ALL TO authenticated USING(public.can_manage_firm_security(tenant_id)) WITH CHECK(public.can_manage_firm_security(tenant_id));

CREATE OR REPLACE FUNCTION public.validate_firm_security_record()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_TABLE_NAME='ethical_walls' THEN
  IF NOT EXISTS(SELECT 1 FROM public.matters WHERE id=NEW.matter_id AND tenant_id=NEW.tenant_id)
   OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=NEW.user_id AND tenant_id=NEW.tenant_id) THEN RAISE EXCEPTION 'Matter and user must belong to this firm'; END IF;
 ELSIF TG_TABLE_NAME='staff_invitations' THEN
  IF NOT EXISTS(SELECT 1 FROM public.roles WHERE id=NEW.role_id AND tenant_id=NEW.tenant_id) THEN RAISE EXCEPTION 'Invitation role must belong to this firm'; END IF;
 ELSIF TG_TABLE_NAME='user_roles' AND NEW.custom_role_id IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.roles WHERE id=NEW.custom_role_id AND tenant_id=NEW.tenant_id) THEN RAISE EXCEPTION 'Membership role must belong to this firm'; END IF;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_firm_security_record() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_ethical_wall BEFORE INSERT OR UPDATE ON public.ethical_walls FOR EACH ROW EXECUTE FUNCTION public.validate_firm_security_record();
CREATE TRIGGER validate_staff_invitation BEFORE INSERT OR UPDATE ON public.staff_invitations FOR EACH ROW EXECUTE FUNCTION public.validate_firm_security_record();
CREATE TRIGGER validate_membership_role BEFORE INSERT OR UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.validate_firm_security_record();