-- All checks must be true. Runtime ownership checks additionally run through authenticated API requests.
SELECT
 (SELECT count(*)=9 FROM public.roles WHERE tenant_id='00000000-0000-0000-0000-000000000001') AS nine_default_staff_roles,
 (SELECT count(*)=165 FROM public.permissions) AS module_action_scope_catalog,
 NOT has_table_privilege('authenticated','public.user_roles','INSERT') AS users_cannot_grant_membership,
 NOT has_table_privilege('authenticated','public.staff_invitations','INSERT') AS invitations_use_validated_function,
 NOT has_function_privilege('anon','public.accept_staff_invitation(uuid)','EXECUTE') AS anonymous_cannot_accept_invitation,
 (SELECT count(*)=11 FROM pg_policies WHERE schemaname='public' AND policyname='Ethical wall boundary' AND permissive='RESTRICTIVE') AS eleven_direct_case_boundaries,
 (SELECT count(*)=3 FROM pg_policies WHERE schemaname='public' AND policyname IN ('Message ethical wall boundary','Payment ethical wall boundary','Reminder ethical wall boundary') AND permissive='RESTRICTIVE') AS three_related_case_boundaries;