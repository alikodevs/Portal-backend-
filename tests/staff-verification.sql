-- Run with the database read-query tool. All checks must be true.
SELECT
 (SELECT count(*) > 19 AND bool_and(qual LIKE '%has_permission%' OR qual LIKE '%aal2%' OR cmd='INSERT')
  FROM pg_policies WHERE schemaname='public' AND policyname LIKE 'Staff %') AS all_legacy_staff_policies_require_verified_permissions,
 NOT has_function_privilege('anon', 'public.has_verified_staff_access(uuid)', 'EXECUTE') AS anonymous_cannot_call_staff_access,
 has_function_privilege('authenticated', 'public.has_verified_staff_access(uuid)', 'EXECUTE') AS signed_in_can_check_staff_access,
 (SELECT prosrc LIKE '%aal2%' AND prosrc LIKE '%r.user_id = auth.uid()%'
  FROM pg_proc WHERE oid='public.has_verified_staff_access(uuid)'::regprocedure) AS access_requires_assurance_and_membership;