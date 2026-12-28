-- Expected: all checks are true. Run with the database read-query tool.
SELECT
 (SELECT column_default IS NULL FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'role') AS public_signup_has_no_staff_role,
 NOT has_table_privilege('authenticated', 'public.user_roles', 'INSERT') AS clients_cannot_assign_staff_roles,
 NOT has_table_privilege('authenticated', 'public.user_roles', 'UPDATE') AS clients_cannot_change_staff_roles,
 EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.profiles'::regclass AND tgname = 'protect_profile_membership' AND tgenabled = 'O') AS profile_membership_guard_enabled,
 NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.tenant_id IS NOT NULL AND p.role IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id AND r.tenant_id = p.tenant_id AND r.role = p.role)) AS existing_staff_memberships_preserved;