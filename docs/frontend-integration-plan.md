# Frontend integration plan

Updated 2026-12-18 for the `portal-transformation` branch.

## Implemented on this branch

- The shared HTTP client uses the local gateway at `http://127.0.0.1:3000/api` in development. Set `VITE_API_BASE_URL` to override it. The platform control plane keeps its separate cookie and CSRF flow.
- Public requests use the selected firm slug, with `serawit` as the default. Protected requests use the portal tenant ID. The server must verify membership on every protected operation.
- Firm and client sessions revalidate against `/auth/me`. The app creates a separate Query cache when the portal, user or tenant changes. Native storage events synchronize tabs.
- Contact, booking and payment submissions use mutations. The booking screen requires a server response with a confirmed appointment and paid status. An uncertain payment blocks another submission and asks the user to contact the firm.
- The employee screen omits staff impersonation controls because the current API has no verified identity-switch operation.

The remaining plan describes target behavior. Refresh cookies, server-enforced AAL2, invitation delivery and end-to-end role validation require backend and deployment verification. Keep `VITE_ENABLE_SESSION_REFRESH` disabled until the gateway supports refresh cookies.

## Outcome

The frontend should have one explicit session model for the client portal, firm workspace and platform administration. TanStack Query should own server data and cache invalidation. Zustand should own only authentication state, tenant selection state and small cross-page UI state. Route access, tenant membership, AAL2 requirements and ethical-wall visibility must come from verified server responses.

The migration should keep the current screens usable while replacing direct database reads and mixed authentication paths behind typed service boundaries.

## Baseline before integration

| Area | Current implementation | Integration concern |
| --- | --- | --- |
| Staff and client auth | `useAuthStore` plus `localStorage` portal keys | Bearer tokens are persisted in browser storage. The client can retain stale identity and tenant metadata. |
| Platform auth | `useQuery(['me'])`, `credentials: include`, platform cookie | This is the correct session shape for the Express platform control plane. It needs a shared query and event contract with the other sessions. |
| Server data | TanStack Query in hooks and Zustand resource stores | Data ownership is split. Some stores duplicate cache and mutation behavior already handled by Query. |
| API clients | `services/apiClient.ts`, platform `lib/platform/api.ts`, direct `fetch` helpers | Headers, envelopes, error handling, upload behavior and 401 handling are inconsistent. |
| Tenant context | `TenantContext` derives a slug from URL and local storage, then calls the API | A slug is a selector, not proof of membership. Staff membership must be verified by the server before staff data renders. |
| Supabase | Compatibility client is `null`, while several screens still call `supabase.from` and `supabase.auth` | These paths will fail or bypass the gateway. They must be migrated before the corresponding screens are enabled in production. |
| MFA | Staff verification uses the old Supabase MFA surface | The backend contract must expose an AAL2 challenge or verified assurance state. |

## Target architecture

```text
Browser
  ├─ Router guards and portal shell
  ├─ Auth/session store      Zustand, no server records
  ├─ Tenant/session context  verified membership only
  ├─ Query hooks              TanStack Query server state
  ├─ Forms                    React Hook Form + Zod
  └─ Gateway clients          one request, upload and download boundary
       ├─ /api/auth, /api/tenants, /api/internal
       ├─ /api/matters, /api/appointments, /api/documents
       ├─ /api/invoices, /api/payments
       └─ /api/platform       legacy platform cookie session during migration
```

### State ownership

| State | Owner | Persistence | Invalidation |
| --- | --- | --- | --- |
| Access session, user, assurance level, active portal | `useSessionStore` | Access token in memory. Refresh session in an HttpOnly cookie. | Clear on logout, refresh failure or membership mismatch. |
| Tenant candidates and active tenant | `useTenantStore` or `TenantContext` | Store only a non-sensitive tenant slug preference. Revalidate the tenant and membership on boot and switch. | Clear on session change. |
| Matters, appointments, clients, leads, tasks, documents, messages, billing | TanStack Query | Memory cache. Persist only deliberately selected, non-sensitive view preferences. | Query keys include tenant, user and matter scope. |
| Modal state, filters, table density, navigation | Small Zustand UI stores | Optional local storage for harmless preferences. | Local action. |
| Form drafts and validation | React Hook Form | Memory by default. Explicit draft endpoint for recoverable legal work. | Reset after successful mutation or tenant switch. |
| Platform admin identity and permissions | TanStack Query `['platform','me']` | Express HttpOnly cookie. | `pp:signed-out` and `pp:2fa-required` events. |

Do not add new resource-specific Zustand stores. Migrate existing resource stores one feature at a time by making their hooks call the service layer and Query cache.

## Session and boot sequence

### Firm and client portals

1. Determine the requested portal from the route. A `/client` route requests a client session. An `/app` route requests a staff session.
2. Ask the session client for the current session. The first request uses the refresh cookie to obtain a short-lived access token in memory.
3. Fetch `/api/auth/me` with the access token. Treat the response as the source of user identity, role, permissions, tenant membership and session assurance.
4. Fetch the verified membership and tenant presentation. Never promote a stored role, tenant ID or client record into authorization.
5. Resolve access using server membership. Staff membership takes precedence when a user also has a legacy client linkage.
6. Require AAL2 before staff dashboard, document storage or other protected staff capabilities. Render a step-up screen while the session is authenticated but under-assured.
7. Start tenant-scoped Query providers only after the session and membership are ready. Include the verified tenant ID in the Query key and request context.
8. On refresh failure or a 401 that cannot be renewed, clear the portal session, cancel protected queries and redirect to the correct sign-in route with a safe return URL.

### Platform administration

Keep the platform flow cookie-based with `credentials: 'include'`. The platform boot query remains `['platform','me']`. A 401 redirects to `/platform/login`. A `TWO_FACTOR_REQUIRED` response redirects to platform settings and blocks protected pages until the server reports `mustEnable2fa: false`.

Do not share firm/client bearer tokens with the platform control plane. The platform cookie and firm/client session are independent and may coexist in separate tabs.

### Token refresh and logout

The gateway must provide a refresh endpoint before the frontend removes long-lived browser tokens. The request client should use one single-flight refresh promise so concurrent 401 responses do not create a refresh storm.

The target flow is:

```text
request → 401 → refresh cookie → retry once → success
                         └→ failure → clear session, clear cache, redirect
```

Logout should revoke the refresh session server-side, clear in-memory state, remove legacy portal keys during the migration window and remove all tenant-scoped Query data. A logout network failure must still clear the browser session.

The browser sends storage events to other tabs when a portal token or user changes. Revalidate only the active portal. When tokens move to memory, use BroadcastChannel to announce changes without sending credentials.

## Gateway client contract

Consolidate `services/apiClient.ts`, platform `lib/platform/api.ts`, upload helpers and download helpers behind a typed client package.

The client boundary should:

- derive the active tenant from verified session context and attach `x-tenant-id` only after membership verification
- attach `x-tenant-slug` for public tenant discovery and booking where required
- attach the in-memory bearer token for firm/client requests
- use `credentials: 'include'` for platform cookies and any refresh request
- preserve raw bytes for Stripe webhooks and multipart boundaries for uploads
- normalize `{ success, data, message }` and legacy response shapes in one adapter
- expose typed `ApiError` values with status, request ID, field errors and a retry classification
- support `AbortSignal` on navigation-bound reads and uploads
- add an `x-correlation-id` to every request and log it with the screen and mutation name
- add an idempotency key to payment, booking and other retryable writes
- never put passwords, access tokens, reset codes or document contents in Query cache persistence or telemetry

The frontend must stop sending arbitrary `tenant_id` values from form state. The server should derive ownership from the verified session and accept a tenant ID only for an explicitly authorized, server-to-server operation.

## Query and mutation conventions

Use stable keys with identity and scope in a consistent order.

```ts
['session', portal]
['tenant', tenantId]
['dashboard', tenantId, timeframe]
['matters', tenantId, { filters }]
['matter', tenantId, matterId]
['documents', tenantId, matterId]
['messages', tenantId, threadId]
['invoices', tenantId, { clientId, status }]
```

Mutation rules:

1. Validate with the same Zod schema used to describe the form.
2. Disable duplicate submits and carry an idempotency key for booking and payment.
3. Prefer server response data as the cache update source.
4. Invalidate related keys after writes. For example, a matter stage update invalidates the matter, matter list, dashboard and activity keys.
5. Use optimistic updates only for reversible UI state such as read receipts or local filters. Documents, payments, appointment slots and permissions stay pessimistic until the server confirms.
6. Surface `401`, `403`, `409`, `422`, `429` and `5xx` with distinct UI states. A `409` booking conflict should preserve the form and offer a new slot.

## Route and authorization model

Build route guards around verified session state rather than role strings in storage.

- `PublicRoute` allows tenant discovery, public site content, contact, intake, booking and payment setup.
- `AuthenticatedRoute` requires a valid session and verified tenant membership.
- `StaffRoute` requires staff membership, the requested permission and AAL2 where the resource demands it.
- `ClientRoute` requires client membership and scopes all records to the authenticated client.
- `PlatformRoute` uses the platform cookie, platform permission and two-factor state.
- `InvitationRoute` accepts an invitation only when the server confirms the verified email, expiry and single-use status.

UI permission checks are for navigation and affordances. The server and database policies remain the authorization boundary. A hidden button must not be treated as access control.

## Migration phases

### Phase 0 — Contract and safety baseline

Deliverables:

- Add typed gateway contracts for auth, session, membership, tenant, AAL2 and error envelopes.
- Add refresh-session, revoke-session and current-membership backend endpoints.
- Define allowed assurance levels for dashboard, documents, billing and tenant administration.
- Confirm the platform cookie, CSRF policy, CORS origins and refresh-cookie settings in each environment.
- Add a feature flag for gateway mode and a kill switch back to the current API origin.

Exit criteria: the frontend can boot each portal from a fresh browser with no manually seeded local-storage token.

### Phase 1 — Session foundation

Deliverables:

- Replace `initAuth` token recovery with a session bootstrap state machine: `unknown`, `refreshing`, `authenticated`, `step_up_required`, `signed_out`, `error`.
- Keep `portalSession.ts` as a temporary migration adapter. Stop writing long-lived access tokens to new sessions.
- Verify single-flight refresh and logout cleanup. Add BroadcastChannel synchronization when tokens move to memory and validate return URLs.
- Make `AuthProvider` select the portal from route intent and prevent cross-portal identity reuse.
- Replace direct `supabase.auth` calls in password and MFA screens with the agreed gateway/AAL2 contract.

The current compatibility implementation keeps refresh disabled unless `VITE_ENABLE_SESSION_REFRESH=true`. Enable it only after the gateway exposes `/api/auth/refresh` with an HttpOnly refresh cookie and a verified user response.

Exit criteria: refresh, reload, duplicate tabs, logout in another tab, expired sessions and wrong-portal sessions all produce deterministic behavior.

### Phase 2 — Tenant and access boundary

Deliverables:

- Make `TenantContext` consume verified membership responses.
- Add a tenant switch flow that clears old Query data before activating the new tenant.
- Add staff membership precedence over legacy client linkage.
- Add AAL2 gating around dashboard and document storage.
- Add invitation acceptance with verified email, expiry and single-use enforcement. Until transactional email is connected, show explicit share-link instructions and do not imply that an email was delivered.

Exit criteria: a user cannot view another firm by changing a slug, ID, URL or local-storage value.

### Phase 3 — Data and service migration

Migrate one vertical at a time in this order:

1. Dashboard and tenant settings
2. Clients, leads and appointments
3. Matters, intake and tasks
4. Documents and downloads
5. Messages and notifications
6. Invoices, payments and refunds
7. Trust ledger and remaining legacy screens

For each vertical, replace direct Supabase/database calls, add a service method, add Query hooks, add loading/error/empty states, update invalidation and remove the old path behind the feature flag.

Exit criteria: the screen has no direct database client, tenant scope comes from the verified session, and the vertical passes route, authorization, retry and offline-transition tests.

### Phase 4 — Hardening and cutover

Deliverables:

- Enable strict TypeScript response contracts and remove compatibility `any` at service boundaries.
- Add browser tests for portal boot, refresh, 401 retry, tenant switching, AAL2 gating and invitation acceptance.
- Add end-to-end tests for paid booking, payment return verification, document access and cross-tenant denial.
- Verify no sensitive values enter logs, persisted Query cache, URL parameters or analytics.
- Remove the Supabase compatibility stub and legacy token writes after migration telemetry shows zero usage.

Exit criteria: gateway mode is the default in staging, all critical workflows pass, and rollback can be done by changing one feature flag without data loss.

## Recommended implementation map

| File or area | Planned responsibility |
| --- | --- |
| `src/services/apiClient.ts` | Shared request, refresh, error, correlation and tenant header policy |
| `src/services/sessionService.ts` | Bootstrap, refresh, revoke, current user and assurance |
| `src/stores/authStore.ts` | Session state machine and portal identity only |
| `src/lib/portalSession.ts` | Temporary compatibility adapter, then removal of token persistence |
| `src/contexts/TenantContext.tsx` | Verified membership, active tenant and tenant switch lifecycle |
| `src/lib/platform/api.ts` | Keep cookie transport, align errors and event names with shared session coordinator |
| `src/hooks/use*.ts` | Query keys and mutation invalidation for each vertical |
| `src/services/*Service.ts` | Typed gateway methods. No direct database client calls. |
| `src/components/auth/*` | Login, refresh failure, step-up and invitation states |
| `src/pages/*` | Route guards and user-facing loading/error/empty states |
| `src/integrations/supabase/*` | Remove after all direct reads and writes are migrated |

## Test matrix

| Scenario | Expected result |
| --- | --- |
| Reload with valid firm session | Refreshes, verifies membership, renders staff shell |
| Reload with valid client session at `/app` | Rejects wrong portal and redirects to staff sign-in |
| Staff token without AAL2 opens dashboard | Step-up screen, no protected data query |
| Client changes tenant slug in URL | Server membership denies access |
| Two tabs, one logs out | Other tab clears session and protected cache |
| Five requests receive 401 together | One refresh, one retry per request, one logout on failure |
| Network loss during mutation | No false success. Retry is safe only with an idempotency key. |
| Document URL copied to another tenant | Server and storage policy deny access |
| Invitation accepted by a different email | Server rejects and frontend shows a clear error |
| Paid booking times out after payment | No unconnected appointment is created; status is reconciled server-side |

## Decisions required before implementation

1. Choose the refresh-session contract and cookie domain for local, staging and production.
2. Confirm the AAL2 provider and how the backend communicates current assurance to the frontend.
3. Confirm whether tenant switching is available to staff with multiple memberships.
4. Decide which legacy screens remain behind Express during the migration window.
5. Define telemetry retention and redaction for legal, payment and document events.

## Definition of done

The integration is complete when all protected screens boot from verified sessions, every server-backed feature uses TanStack Query through typed gateway services, no authorization decision relies on local storage, staff and document access enforce AAL2, tenant changes clear old data, payment and booking retries are idempotent, and the direct Supabase compatibility paths have been removed or explicitly retired.
