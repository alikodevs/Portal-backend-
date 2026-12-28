CREATE OR REPLACE FUNCTION public.create_staff_invitation(_tenant_id uuid,_email text,_full_name text,_role_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE new_id uuid;
BEGIN
 IF NOT public.can_manage_firm_security(_tenant_id) THEN RAISE EXCEPTION 'Firm administrator access required'; END IF;
 IF length(trim(_full_name))<2 OR length(_full_name)>100 OR length(_email)>255 OR _email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN RAISE EXCEPTION 'Valid name and email required'; END IF;
 INSERT INTO public.staff_invitations(tenant_id,email,full_name,role_id,invited_by) VALUES(_tenant_id,lower(trim(_email)),trim(_full_name),_role_id,auth.uid()) RETURNING id INTO new_id;
 INSERT INTO public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id) VALUES(_tenant_id,auth.uid(),'staff.invited','staff_invitation',new_id);
 RETURN new_id;
END;
$$;
CREATE OR REPLACE FUNCTION public.accept_staff_invitation(_invitation_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.staff_invitations; assigned public.roles; verified_email text;
BEGIN
 SELECT email INTO verified_email FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL;
 IF verified_email IS NULL THEN RAISE EXCEPTION 'Sign in with your verified invited email first'; END IF;
 SELECT * INTO inv FROM public.staff_invitations WHERE id=_invitation_id FOR UPDATE;
 IF inv.id IS NULL OR lower(inv.email)<>lower(verified_email) OR inv.revoked_at IS NOT NULL OR inv.expires_at<=now() THEN RAISE EXCEPTION 'Invitation is unavailable for this account'; END IF;
 IF inv.accepted_at IS NOT NULL THEN
  IF inv.accepted_by=auth.uid() THEN RETURN inv.tenant_id; END IF;
  RAISE EXCEPTION 'Invitation already used';
 END IF;
 IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid()) THEN RAISE EXCEPTION 'Existing staff membership must be managed by your firm'; END IF;
 SELECT * INTO assigned FROM public.roles WHERE id=inv.role_id AND tenant_id=inv.tenant_id;
 IF assigned.id IS NULL THEN RAISE EXCEPTION 'Invited role no longer exists'; END IF;
 INSERT INTO public.user_roles(user_id,tenant_id,role,custom_role_id) VALUES(auth.uid(),inv.tenant_id,COALESCE(assigned.legacy_role,'STAFF'::public.user_role),assigned.id);
 UPDATE public.staff_invitations SET accepted_at=now(),accepted_by=auth.uid() WHERE id=inv.id;
 INSERT INTO public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id) VALUES(inv.tenant_id,auth.uid(),'staff.invitation_accepted','staff_invitation',inv.id);
 RETURN inv.tenant_id;
END;
$$;
CREATE OR REPLACE FUNCTION public.revoke_staff_invitation(_invitation_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE firm uuid;
BEGIN
 SELECT tenant_id INTO firm FROM public.staff_invitations WHERE id=_invitation_id;
 IF NOT public.can_manage_firm_security(firm) THEN RAISE EXCEPTION 'Firm administrator access required'; END IF;
 UPDATE public.staff_invitations SET revoked_at=now() WHERE id=_invitation_id AND accepted_at IS NULL;
 INSERT INTO public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id) VALUES(firm,auth.uid(),'staff.invitation_revoked','staff_invitation',_invitation_id);
END;
$$;
REVOKE ALL ON FUNCTION public.create_staff_invitation(uuid,text,text,uuid),public.accept_staff_invitation(uuid),public.revoke_staff_invitation(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_staff_invitation(uuid,text,text,uuid),public.accept_staff_invitation(uuid),public.revoke_staff_invitation(uuid) TO authenticated,service_role;