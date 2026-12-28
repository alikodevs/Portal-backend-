# Frontend architecture and coding standards

Status: active refactor guidance
Scope: `src/` React/Vite application

## Target structure

```text
src/
  app/
    App.tsx
    queryClient.ts
    providers/
    routes/
  features/
    auth/
      api/
      model/
      ui/
    clients/
    matters/
    appointments/
    documents/
    billing/
    messaging/
    platform/
  shared/
    api/
    config/
    errors/
    hooks/
    lib/
    ui/
    types/
  services/
    compatibility facades only
```

The current folders remain as compatibility entry points during migration. New feature code should be placed under `features/` and shared infrastructure under `shared/`. Existing imports can continue through the facade files until each vertical is migrated.

## Responsibility boundaries

- `app` owns composition, providers, route definitions and global configuration.
- `features` owns one business capability. A feature may contain its API methods, Query hooks, schemas, model types and UI.
- `shared/api` owns transport, authentication headers, envelopes, retries, correlation IDs and error normalization.
- `shared/ui` contains reusable presentation components with no business API calls.
- `services` is a compatibility layer during migration. It should not contain React state or route decisions.
- `stores` is reserved for client state such as session state, tenant selection and display preferences. Server records belong to TanStack Query.
- `contexts` is reserved for cross-cutting runtime context. Do not use Context as a server cache.

## Dependency rules

1. UI components call feature hooks, never `fetch`, Supabase, Prisma or `localStorage` directly.
2. Feature hooks call feature API modules or shared query helpers.
3. Feature API modules call `shared/api` only.
4. `shared` cannot import from `features`, `pages` or layouts.
5. Route guards may read session and permission state but cannot decide authorization from persisted browser values.
6. A feature must receive tenant and user scope from verified session context. Forms must not invent `tenant_id`.
7. Platform cookie requests remain isolated from firm/client bearer requests.
8. Payment, booking, invitation and document mutations must remain server-confirmed and idempotent.

## KISS

- Prefer one obvious implementation over a generic framework inside the application.
- Keep functions focused and short. Extract a function when it has one clear reason to change.
- Keep response mapping at the API boundary. Do not repeat envelope parsing in screens.
- Use explicit names such as `useMatterQuery` and `updateMatterStage`.
- Avoid new global state for data that can be fetched and invalidated with TanStack Query.
- Avoid speculative abstractions. Add a shared helper after two concrete, equivalent uses.

## SOLID application

- Single responsibility. API transport, session coordination, Query hooks and screen rendering have separate modules.
- Open/closed. Add a new feature service and query keys without editing unrelated services.
- Liskov substitution. Service methods return typed domain responses and consistent `ApiError` values.
- Interface segregation. Components receive the fields and callbacks they use, rather than full service objects.
- Dependency inversion. Hooks depend on the shared API contract, while the transport implementation can switch between legacy Express and the microservices gateway.

## TypeScript standards

- Define request and response types at service boundaries.
- Use `unknown` for external data and narrow it with schemas.
- Avoid `any` in new code. Existing `any` is technical debt to remove as each vertical migrates.
- Use discriminated unions for auth status, payment status and async UI states.
- Keep IDs as branded or clearly named strings where mixing entities would be dangerous.
- Prefer `async` functions that return a typed result and throw `ApiError` for transport failures.

## React and Query standards

- Keep components presentational where possible.
- Put data reads in hooks with stable Query keys that include tenant and resource scope.
- Use Query mutations for server writes. Invalidate or update related keys only after server success.
- Do not optimistically update payments, appointment slots, documents, permissions or membership.
- Use React Hook Form and Zod for multi-field forms.
- Abort navigation-bound requests where the service supports `AbortSignal`.
- Render explicit loading, error, empty and unauthorized states.

## State ownership matrix

| State | Owner | Lifetime | Required behavior |
| --- | --- | --- | --- |
| Auth identity, token status and portal role | `useAuthStore` | Session | Revalidate with `/auth/me`; clear protected Query cache on expiry/logout |
| Tenant identity and branding | `TenantContext` + TanStack Query | Portal/tenant | Key by portal and verified tenant; clear cache when the scope changes |
| Lists, details and server records | TanStack Query | Request/cache | Stable tenant-scoped keys, explicit loading/error/empty states |
| Create/update/delete operations | TanStack Query mutations | Operation | Expose pending/error/success; invalidate or update only after server success |
| Forms and unsaved input | Component/form hook | Screen | Reset after success or cancellation; never use global state for field values |
| Navigation, dialogs and display preferences | Local state or small Zustand store | UI/session | Do not duplicate server records |
| Cross-flow request activity and failures | `useRequestState` | Runtime | Track active mutations and the latest transport error for global UX/telemetry |

Every flow must have an owner, a loading state, an error state, a success transition, and a reset/invalidation rule. A screen must not infer success from a browser redirect, local storage write, or optimistic payment/booking state.

## Session and security standards

- Treat `/auth/me` and verified membership responses as the source of identity and access.
- Keep access tokens in memory when refresh-cookie support is available. The current local-storage keys are a migration adapter.
- Use one single-flight refresh operation for concurrent 401 responses.
- Clear protected Query data on logout, expiry, portal switch and tenant switch.
- Keep platform sessions cookie-based and independent from firm/client sessions.
- Require server-verified AAL2 for staff dashboards and document storage.
- Never log access tokens, passwords, reset codes, document bytes or payment details.
- Invitation acceptance must verify the matching email, expiry and single-use state on the server.

## Naming and file standards

| Item | Standard |
| --- | --- |
| Components | PascalCase, one primary component per file |
| Hooks | `use` prefix and one concern per hook |
| Services | Noun plus `Service`, pure transport/domain adapter |
| Query keys | Lowercase domain name, then tenant and resource scope |
| Events | `serawit:<domain>-<event>` |
| Types | Domain names, no `Data1`, `Info`, or `Helper` suffixes |
| Booleans | `is`, `has`, `can`, or `should` prefix |
| Constants | UPPER_SNAKE_CASE only for module-level constants |

## Backend alignment

- `backend-microservices/apps/<service>` owns transport and service-specific domain behavior.
- `backend-microservices/libs/common` contains only stable cross-service contracts and helpers.
- Database clients stay inside their owning service.
- Controllers validate input and delegate to application services.
- Business transactions, authorization and tenant scoping happen on the server.
- Never move service-role payment recording, booking settlement or storage authorization into the browser.

## Refactor sequence

1. Keep the shared HTTP client and session coordinator as the only transport boundary.
2. Move Query client creation into `app/queryClient.ts`.
3. Migrate auth and tenant code into `features/auth` and `features/tenant`, leaving compatibility exports.
4. Migrate one vertical at a time from resource Zustand stores to feature API modules and Query hooks.
5. Replace direct Supabase calls in matter workspace, client tasks, notifications, trust and profile screens.
6. Delete empty compatibility facades only after route and browser tests pass.

## Required checks

Before merging frontend changes:

- `npm run lint`
- `npm run typecheck`
- `npm run build`
- feature-level browser tests for session boot, tenant isolation, permission denial and mutation retries
- `git diff --check`

All security-sensitive behavior must also be checked against the repository access rules in `AGENTS.md`.
