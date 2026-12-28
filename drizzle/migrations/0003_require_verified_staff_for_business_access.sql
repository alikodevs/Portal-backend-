CREATE OR REPLACE FUNCTION public.has_verified_staff_access(_tenant_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
 SELECT COALESCE(auth.jwt()->>'aal', '') = 'aal2' AND EXISTS (
   SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.tenant_id = _tenant_id
 );
$$;
REVOKE ALL ON FUNCTION public.has_verified_staff_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_verified_staff_access(uuid) TO authenticated, service_role;

DO $$
DECLARE p record;
BEGIN
 FOR p IN SELECT tablename, policyname, cmd FROM pg_policies
   WHERE schemaname='public' AND policyname LIKE 'Staff %'
 LOOP
   IF p.cmd = 'SELECT' THEN
     EXECUTE format('ALTER POLICY %I ON public.%I USING (public.has_verified_staff_access(tenant_id))', p.policyname, p.tablename);
   ELSE
     EXECUTE format('ALTER POLICY %I ON public.%I USING (public.has_verified_staff_access(tenant_id)) WITH CHECK (public.has_verified_staff_access(tenant_id))', p.policyname, p.tablename);
   END IF;
 END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION app_private.can_access_document_storage(object_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (
   SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid()
     AND COALESCE(auth.jwt()->>'aal', '') = 'aal2'
     AND (storage.foldername(object_name))[1] = r.tenant_id::text
 ) OR EXISTS (
   SELECT 1 FROM public.clients c WHERE c.user_id = auth.uid()
     AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid())
     AND (storage.foldername(object_name))[1] = c.tenant_id::text
     AND (storage.foldername(object_name))[2] = c.id::text
 );
$$;
CREATE OR REPLACE FUNCTION app_private.can_upload_document_storage(object_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT app_private.can_access_document_storage(object_name);
$$;
CREATE OR REPLACE FUNCTION app_private.can_delete_document_storage(object_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (
   SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid()
     AND COALESCE(auth.jwt()->>'aal', '') = 'aal2'
     AND (storage.foldername(object_name))[1] = r.tenant_id::text
 );
$$;