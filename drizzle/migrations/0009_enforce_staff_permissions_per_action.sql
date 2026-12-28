DO $$
DECLARE t text; m text; c text; a text;
BEGIN
 FOREACH t IN ARRAY ARRAY['matters','clients','documents','appointments','intake_responses','message_threads','messages','invoices','payments','payment_plans','payment_reminders','client_tasks','injury_case_details'] LOOP
  IF t='matters' THEN DROP POLICY "Staff cannot reuse legacy client matter access" ON public.matters;
  ELSE EXECUTE format('DROP POLICY "Separate staff from legacy client access" ON public.%I',t); END IF;
  m:=CASE t WHEN 'matters' THEN 'matters' WHEN 'clients' THEN 'clients' WHEN 'documents' THEN 'documents' WHEN 'appointments' THEN 'appointments' WHEN 'intake_responses' THEN 'matters' WHEN 'injury_case_details' THEN 'matters' WHEN 'message_threads' THEN 'messages' WHEN 'messages' THEN 'messages' WHEN 'client_tasks' THEN 'tasks' ELSE 'billing' END;
  FOREACH c IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE'] LOOP
   a:=CASE c WHEN 'SELECT' THEN 'view' WHEN 'INSERT' THEN 'create' WHEN 'UPDATE' THEN 'edit' ELSE 'delete' END;
   IF c='INSERT' THEN EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(NOT EXISTS(SELECT 1 FROM public.current_staff_membership()) OR public.has_permission(%L,%L,tenant_id))','Separate staff permission '||a,t,m,a);
   ELSIF c='UPDATE' THEN EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING(NOT EXISTS(SELECT 1 FROM public.current_staff_membership()) OR public.has_permission(%L,%L,tenant_id)) WITH CHECK(NOT EXISTS(SELECT 1 FROM public.current_staff_membership()) OR public.has_permission(%L,%L,tenant_id))','Separate staff permission '||a,t,m,a,m,a);
   ELSE EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR %s TO authenticated USING(NOT EXISTS(SELECT 1 FROM public.current_staff_membership()) OR public.has_permission(%L,%L,tenant_id))','Separate staff permission '||a,t,c,m,a); END IF;
  END LOOP;
 END LOOP;
END;
$$;
CREATE POLICY "Audit ethical wall boundary" ON public.audit_logs AS RESTRICTIVE FOR SELECT TO authenticated USING(public.can_access_unwalled_matter(entity_id));
CREATE OR REPLACE FUNCTION app_private.can_update_document_storage(object_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT app_private.can_access_document_storage(object_name) AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND public.has_permission('documents','edit',r.tenant_id) AND (storage.foldername(object_name))[1]=r.tenant_id::text);
$$;
REVOKE ALL ON FUNCTION app_private.can_update_document_storage(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION app_private.can_update_document_storage(text) TO authenticated,service_role;
ALTER POLICY "Users can update documents they have access to" ON storage.objects USING(bucket_id='documents' AND app_private.can_update_document_storage(name)) WITH CHECK(bucket_id='documents' AND app_private.can_update_document_storage(name));