# Workflow Cleanup + Documents & Audit Logs

Two coordinated tracks. No backend schema changes needed — `matters.stage`, `documents`, and `audit_logs` tables already exist.

## Track 1 — Workflow Stage Boards

Replace the flat tables on Immigration and Injury pages with Kanban-style stage boards so staff can drag matters between stages.

**Immigration board** (`/app/matters?type=immigration`)
- Columns from `matterStageLabels`: Intake → Consult Done → Retained → Docs Pending → Docs Complete → Prep → Review → Filed → Decision → Closed
- Cards show: matter title, client name, case type badge, assigned staff avatars, last updated
- Drag card to a new column → `updateMatter({ id, stage })` + write `audit_logs` row (`action: 'matter.stage_changed'`)
- Keep current table view behind a toggle (Board / Table)

**Injury board** (`/app/injury`)
- 13-stage injury lifecycle from project memory: Intake → Investigation → Medical Treatment → Records Collection → Demand Prep → Demand Sent → Negotiation → Litigation Filed → Discovery → Mediation → Settlement → Disbursement → Closed
- Same card + drag behavior, scoped to matters with `case_type = 'PERSONAL_INJURY'`
- Requires extending the `matter_stage` enum with the injury-specific stages (migration), keeping existing immigration stages intact

**Shared**
- New `src/components/workflow/StageBoard.tsx` (generic, takes stages + matters + onMove)
- Use `@dnd-kit/core` for drag/drop (already React-friendly, lightweight)
- Empty-column placeholders, count badge per column

## Track 2 — Documents & Audit Logs

**Documents hardening**
- Storage already gated by `can_access_document_storage` / `can_upload_document_storage` / `can_delete_document_storage` (good)
- Standardize upload path: `{tenant_id}/{client_id}/{matter_id}/{uuid}-{filename}` in both client and staff upload flows
- Add file-type allowlist + 25 MB size cap in `DocumentsPage` and `ClientDocumentsContent`
- Add per-document actions: download (signed URL, 60s), preview (PDF/image), staff-only delete, staff approve/reject (updates `documents.status` + `staff_comment`)
- Show uploader badge (Client / Staff) and timestamp

**Audit log writes** (insert via service role from triggers, or from client with a SECURITY DEFINER RPC `log_audit(action, entity_type, entity_id, metadata)`)
- Events to log: `document.uploaded`, `document.approved`, `document.rejected`, `document.deleted`, `document.downloaded`, `matter.stage_changed`, `matter.created`, `payment_plan.created`, `invoice.paid`
- RPC enforces `tenant_id = caller's tenant`, sets `actor_user_id = auth.uid()` and `actor_role` from profile

**Audit log viewer**
- New page `/app/audit` (staff only) with filters: entity type, action, date range, actor
- Table: time, actor, role, action, entity (link), metadata preview
- Add sidebar entry "Audit Logs" under Settings group

## Technical details

- New migration: extend `matter_stage` enum with injury stages; create `public.log_audit` SECURITY DEFINER function with proper GRANT to authenticated
- New files: `src/components/workflow/StageBoard.tsx`, `src/components/workflow/StageColumn.tsx`, `src/components/workflow/MatterCard.tsx`, `src/pages/app/AuditLogsPage.tsx`, `src/hooks/useAuditLog.ts`, `src/lib/workflowStages.ts`
- Edited: `MattersPage.tsx` (board toggle), `InjuryCasesPage.tsx` (board view), `DocumentsPage.tsx` + `ClientDocumentsContent.tsx` (validation, signed URLs, actions), `StaffLayout.tsx` (sidebar entry), `App.tsx` (audit route)
- Deps: `@dnd-kit/core`, `@dnd-kit/sortable`

## Out of scope
- Document encryption-at-rest beyond Supabase Storage defaults (would need KMS integration)
- Email/SMS notifications on stage changes
- Stripe live wiring (separate track)
