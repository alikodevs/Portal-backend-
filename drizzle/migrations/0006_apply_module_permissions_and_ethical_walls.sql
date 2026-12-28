CREATE OR REPLACE FUNCTION public.can_access_unwalled_matter(_matter_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT _matter_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.ethical_walls WHERE matter_id=_matter_id AND user_id=auth.uid());
$$;
REVOKE ALL ON FUNCTION public.can_access_unwalled_matter(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_access_unwalled_matter(uuid) TO authenticated,service_role;
DO $$
DECLARE p record; module_name text; matter_expr text; action_name text; command_name text;
BEGIN
 FOR p IN SELECT tablename,policyname,cmd FROM pg_policies WHERE schemaname='public' AND policyname LIKE 'Staff %' AND tablename NOT IN ('permissions') LOOP
  module_name := CASE p.tablename WHEN 'matters' THEN 'matters' WHEN 'injury_case_details' THEN 'matters' WHEN 'case_assignments' THEN 'team' WHEN 'employees' THEN 'team' WHEN 'clients' THEN 'clients' WHEN 'leads' THEN 'leads' WHEN 'tasks' THEN 'tasks' WHEN 'client_tasks' THEN 'tasks' WHEN 'documents' THEN 'documents' WHEN 'intake_responses' THEN 'matters' WHEN 'appointments' THEN 'appointments' WHEN 'message_threads' THEN 'messages' WHEN 'messages' THEN 'messages' WHEN 'audit_logs' THEN 'audit' ELSE 'billing' END;
  matter_expr := CASE WHEN p.tablename='matters' THEN 'id' WHEN p.tablename IN ('injury_case_details','case_assignments','tasks','client_tasks','documents','intake_responses','appointments','message_threads','invoices','payment_plans') THEN 'matter_id' ELSE 'NULL::uuid' END;
  EXECUTE format('DROP POLICY %I ON public.%I',p.policyname,p.tablename);
  IF p.cmd='SELECT' THEN
   EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING(public.has_permission(%L,%L,tenant_id,%s))',p.policyname,p.tablename,module_name,'view',matter_expr);
  ELSE
   FOREACH command_name IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE'] LOOP
    action_name := CASE command_name WHEN 'SELECT' THEN 'view' WHEN 'INSERT' THEN 'create' WHEN 'UPDATE' THEN 'edit' ELSE 'delete' END;
    IF command_name='INSERT' THEN
     EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK(public.has_permission(%L,%L,tenant_id,%s))',p.policyname||' '||action_name,p.tablename,module_name,action_name,matter_expr);
    ELSIF command_name='UPDATE' THEN
     EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING(public.has_permission(%L,%L,tenant_id,%s)) WITH CHECK(public.has_permission(%L,%L,tenant_id,%s))',p.policyname||' '||action_name,p.tablename,module_name,action_name,matter_expr,module_name,action_name,matter_expr);
    ELSE
     EXECUTE format('CREATE POLICY %I ON public.%I FOR %s TO authenticated USING(public.has_permission(%L,%L,tenant_id,%s))',p.policyname||' '||action_name,p.tablename,command_name,module_name,action_name,matter_expr);
    END IF;
   END LOOP;
  END IF;
 END LOOP;
END;
$$;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['matters','injury_case_details','case_assignments','tasks','client_tasks','documents','intake_responses','appointments','message_threads','invoices','payment_plans'] LOOP
  EXECUTE format('CREATE POLICY "Ethical wall boundary" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING(public.can_access_unwalled_matter(%s)) WITH CHECK(public.can_access_unwalled_matter(%s))',t,CASE WHEN t='matters' THEN 'id' ELSE 'matter_id' END,CASE WHEN t='matters' THEN 'id' ELSE 'matter_id' END);
 END LOOP;
END;
$$;
CREATE POLICY "Message ethical wall boundary" ON public.messages AS RESTRICTIVE FOR ALL TO authenticated USING(EXISTS(SELECT 1 FROM public.message_threads t WHERE t.id=thread_id AND public.can_access_unwalled_matter(t.matter_id))) WITH CHECK(EXISTS(SELECT 1 FROM public.message_threads t WHERE t.id=thread_id AND public.can_access_unwalled_matter(t.matter_id)));
CREATE POLICY "Payment ethical wall boundary" ON public.payments AS RESTRICTIVE FOR ALL TO authenticated USING(EXISTS(SELECT 1 FROM public.invoices i WHERE i.id=invoice_id AND public.can_access_unwalled_matter(i.matter_id))) WITH CHECK(EXISTS(SELECT 1 FROM public.invoices i WHERE i.id=invoice_id AND public.can_access_unwalled_matter(i.matter_id)));
CREATE POLICY "Reminder ethical wall boundary" ON public.payment_reminders AS RESTRICTIVE FOR ALL TO authenticated USING(EXISTS(SELECT 1 FROM public.invoices i WHERE i.id=invoice_id AND public.can_access_unwalled_matter(i.matter_id))) WITH CHECK(EXISTS(SELECT 1 FROM public.invoices i WHERE i.id=invoice_id AND public.can_access_unwalled_matter(i.matter_id)));

CREATE OR REPLACE FUNCTION public.current_permission_modules()
RETURNS TABLE(module text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT DISTINCT p.module FROM public.permissions p WHERE EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND public.has_permission(p.module,'view',r.tenant_id));
$$;
REVOKE ALL ON FUNCTION public.current_permission_modules() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.current_permission_modules() TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.set_role_permission(_role_id uuid,_permission_id uuid,_enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE firm uuid;
BEGIN
 SELECT tenant_id INTO firm FROM public.roles WHERE id=_role_id;
 IF NOT public.can_manage_firm_security(firm) THEN RAISE EXCEPTION 'Firm administrator access required'; END IF;
 IF EXISTS(SELECT 1 FROM public.roles WHERE id=_role_id AND key IN ('owner','admin')) THEN RAISE EXCEPTION 'Owner and administrator permissions are protected'; END IF;
 IF _enabled THEN INSERT INTO public.role_permissions(role_id,permission_id) VALUES(_role_id,_permission_id) ON CONFLICT DO NOTHING;
 ELSE DELETE FROM public.role_permissions WHERE role_id=_role_id AND permission_id=_permission_id; END IF;
 INSERT INTO public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,metadata) VALUES(firm,auth.uid(),'role.permission_changed','role',_role_id,jsonb_build_object('permission_id',_permission_id,'enabled',_enabled));
END;
$$;
REVOKE ALL ON FUNCTION public.set_role_permission(uuid,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_role_permission(uuid,uuid,boolean) TO authenticated,service_role;