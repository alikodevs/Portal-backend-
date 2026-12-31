GRANT SELECT,INSERT,UPDATE,DELETE ON tenants,
 profiles,
 clients,
 employees,
 custom_roles,
 password_reset_codes,
 audit_logs,
 user_outbox_events,
 user_processed_events,
 leads,
 practice_areas,
 matter_types,
 stage_templates,
 matters,
 case_assignments,
 tasks,
 documents,
 appointments,
 injury_case_details,
 intake_responses,
 uscis_forms,
 practice_outbox_events,
 practice_processed_events,
 message_threads,
 messages,
 notifications,
 device_tokens,
 communication_processed_events,
 payment_plans,
 invoices,
 payments,
 payment_reminders,
 billing_outbox_events,
 billing_processed_events,
 platform_admin_users,
 sales_registrations,
 platform_firms,
 platform_firm_users,
 platform_plans,
 platform_subscriptions,
 platform_invoices,
 platform_leads,
 platform_tickets,
 platform_content_entries,
 platform_settings,
 platform_notes,
 platform_releases,
 platform_audit,
 affiliate_partners,
 referral_attributions,
 affiliate_commissions,
 sync_delivery_logs,
 platform_processed_events TO portal_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON tenant_stripe_configs,stripe_attempts,webhook_events,stripe_dispatch,stripe_mfa,stripe_resources,reconciliation_runs TO stripe_runtime;
GRANT INSERT ON stripe_audit TO stripe_runtime;
GRANT SELECT ON tenant_memberships TO stripe_runtime;
GRANT INSERT,UPDATE,DELETE ON stripe_routes TO stripe_runtime;
GRANT SELECT(tenant_id,config_id,expires_at) ON stripe_routes TO stripe_runtime;
GRANT EXECUTE ON FUNCTION resolve_stripe_route TO stripe_runtime;
GRANT EXECUTE ON FUNCTION settle_stripe TO stripe_runtime;
GRANT SELECT(user_id,tenant_id,role,permissions) ON tenant_memberships TO portal_runtime;
GRANT EXECUTE ON FUNCTION stripe_health TO portal_runtime;
GRANT SELECT, INSERT, UPDATE ON staff_mfa TO portal_runtime;
GRANT INSERT ON platform_stripe_inbox TO stripe_runtime;
GRANT SELECT,UPDATE ON platform_stripe_inbox TO portal_runtime;
GRANT SELECT,INSERT,UPDATE ON platform_checkout_operations TO portal_runtime;
GRANT SELECT,INSERT,UPDATE ON stripe_invoice_customers TO stripe_runtime;
GRANT EXECUTE ON FUNCTION settle_hosted_invoice TO stripe_runtime;
GRANT EXECUTE ON FUNCTION settle_appointment_refund TO stripe_runtime;
