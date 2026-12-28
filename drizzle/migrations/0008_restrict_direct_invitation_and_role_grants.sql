REVOKE INSERT, UPDATE, DELETE ON public.staff_invitations FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.role_permissions FROM authenticated;
CREATE POLICY "Staff cannot reuse legacy client matter access" ON public.matters AS RESTRICTIVE FOR SELECT TO authenticated USING (NOT EXISTS(SELECT 1 FROM public.current_staff_membership()) OR public.has_permission('matters','view',tenant_id,id));
DO $$
DECLARE t text; m text;
BEGIN
 FOREACH t IN ARRAY ARRAY['clients','documents','appointments','intake_responses','message_threads','messages','invoices','payments','payment_plans','payment_reminders','client_tasks','injury_case_details'] LOOP
 m := CASE t WHEN 'clients' THEN 'clients' WHEN 'documents' THEN 'documents' WHEN 'appointments' THEN 'appointments' WHEN 'intake_responses' THEN 'matters' WHEN 'injury_case_details' THEN 'matters' WHEN 'message_threads' THEN 'messages' WHEN 'messages' THEN 'messages' WHEN 'client_tasks' THEN 'tasks' ELSE 'billing' END;
 EXECUTE format('CREATE POLICY "Separate staff from legacy client access" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING(NOT EXISTS(SELECT 1 FROM public.current_staff_membership()) OR public.has_permission(%L,%L,tenant_id)) WITH CHECK(NOT EXISTS(SELECT 1 FROM public.current_staff_membership()) OR public.has_permission(%L,%L,tenant_id))',t,m,'view',m,'view');
 END LOOP;
END;
$$;