CREATE OR REPLACE FUNCTION public.firm_security_members()
RETURNS TABLE(user_id uuid,full_name text,email text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT DISTINCT r.user_id,p.full_name,p.email FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id WHERE public.can_manage_firm_security(r.tenant_id);
$$;
REVOKE ALL ON FUNCTION public.firm_security_members() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.firm_security_members() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION app_private.can_access_document_storage(object_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT NOT EXISTS(SELECT 1 FROM public.ethical_walls w WHERE w.user_id=auth.uid() AND (
 w.matter_id::text=(storage.foldername(object_name))[3] OR EXISTS(SELECT 1 FROM public.documents d WHERE d.matter_id=w.matter_id AND d.file_url=object_name)))
 AND (EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND (storage.foldername(object_name))[1]=r.tenant_id::text AND public.has_permission('documents','view',r.tenant_id))
 OR EXISTS(SELECT 1 FROM public.clients c WHERE c.user_id=auth.uid() AND NOT EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid()) AND (storage.foldername(object_name))[1]=c.tenant_id::text AND (storage.foldername(object_name))[2]=c.id::text));
$$;
CREATE OR REPLACE FUNCTION app_private.can_upload_document_storage(object_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT app_private.can_access_document_storage(object_name) AND (
 EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND (storage.foldername(object_name))[1]=r.tenant_id::text AND public.has_permission('documents','create',r.tenant_id)) OR NOT EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid()));
$$;
CREATE OR REPLACE FUNCTION app_private.can_delete_document_storage(object_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT app_private.can_access_document_storage(object_name) AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND (storage.foldername(object_name))[1]=r.tenant_id::text AND public.has_permission('documents','delete',r.tenant_id));
$$;