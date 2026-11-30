# Kloyya architecture

This document describes the architecture present in the repository. It distinguishes implemented infrastructure from product capabilities that remain incomplete.

## 1. System overview

Kloyya is a pnpm/Turborepo monorepo with one Next.js application. The Next.js application serves the user interface and the `/api/v1` HTTP API. Supabase provides authentication, PostgreSQL, and object storage.

```mermaid
flowchart TB
    Browser[Browser] --> Next[Next.js 15 / Vercel]
    Next --> UI[React UI]
    Next --> Routes[API Route Handlers]
    Routes --> Tenant[Server identity and tenant context]
    Tenant --> Scope[withTenantScope]
    Scope --> Postgres[(Supabase PostgreSQL / RLS)]
    Routes --> Auth[Supabase Auth]
    Routes --> Files[Supabase Storage]
    Routes --> Connectors[OAuth and provider adapters]
    Connectors --> Providers[Google / Microsoft / Notion]
    Providers --> Sync[Incremental sync services]
    Sync --> Postgres
    Routes --> Ask[Ask service]
    Ask --> Retrieval[Postgres full-text retrieval]
    Retrieval --> Postgres
    Ask --> Model[OpenAI / Anthropic provider adapter]
```

## 2. Monorepo boundaries

- `apps/web`: Next.js App Router UI, API route handlers, server-side services, authentication integration, OAuth connectors, and AI provider integration.
- `packages/core`: framework-independent domain types and contracts, permissions, preferences, and entitlements.
- `packages/db`: Drizzle schema, migrations, database client, and tenant-scope helper.
- `packages/config`: shared TypeScript configuration.

The service registry in `apps/web/services/index.ts` selects mock or HTTP-backed frontend services. This is the seam between the UI and backend APIs.

## 3. Request and tenant context

Authenticated requests are resolved from the Supabase session on the server. Tenant-owned database operations should execute through `withTenantScope`, which establishes the tenant context used by PostgreSQL RLS.

Security invariants:

1. Never authorize a request using a workspace ID supplied only by the browser.
2. Resolve the current user and workspace membership server-side.
3. Keep tenant-owned reads and writes inside the tenant-scoped database boundary.
4. Apply permission checks to operations, not only to navigation or UI visibility.
5. Keep Supabase service-role credentials server-only.

RLS is a defense-in-depth boundary. It does not remove the need for correct application authorization.

## 4. Integration lifecycle

The current provider adapters implement OAuth and API access for Google, Microsoft, and Notion. The sync layer stores provider records in the `sync_records` table with integration/resource identifiers, provider IDs, payloads, timestamps, and deletion markers.

The sync implementation uses provider-specific incremental mechanisms where available:

- Google APIs use history or page tokens depending on the resource.
- Microsoft Graph uses delta links for supported resources.
- Notion uses an edited-time watermark because its API does not provide the same change-feed model.

The sync pipeline validates provider data before landing it and records removals as tombstones rather than treating them as ordinary live records.

A sync route is an HTTP-triggered execution path. Do not assume that a durable background queue, recurring scheduler, or autonomous daily sync worker exists unless a corresponding implementation is added and verified.

## 5. Authorization and connection lifecycle

API handlers that mutate workspace data must enforce permissions on the server through `assertPermission`. The task create, update, and delete endpoints require the centralized `task:manage` permission. Read-only roles (guest, contractor, auditor, and support) and machine roles without task-management authority cannot mutate tasks. UI visibility is not an authorization boundary.

Integration lifecycle states are enforced by the token access layer, not only by the UI or sync route. Both refreshable OAuth tokens and static provider tokens are refused when the stored connection state is `paused`. A direct sync request therefore cannot bypass a paused connection. A sync already in progress when the user pauses an integration may finish its in-flight provider request; pause prevents subsequent sync runs.

## 6. Ask and retrieval

The current Ask path:

1. Receives a user question.
2. Retrieves matching connected records and uploaded-document text within the tenant scope.
3. Builds a prompt with the retrieved context.
4. Calls the configured AI provider.
5. Returns an answer with source citations.

The current retrieval implementation uses PostgreSQL full-text search (`plainto_tsquery`) over provider payload text and extracted document text. It is not vector search, embedding retrieval, entity resolution, or a knowledge graph.

The AI provider adapter supports OpenAI and Anthropic configurations. Missing provider credentials should be represented as a not-configured state rather than silently implying that AI is available.

## 7. Documents

Uploaded documents are stored in a private Supabase Storage bucket. The application extracts text and makes it available to the Ask retrieval path. Upload limits and the direct-to-Storage path are documented in [DEPLOY.md](../DEPLOY.md).

## 7. Mock and real services

`NEXT_PUBLIC_USE_REAL_API=true` switches only services with HTTP implementations to the real backend. The service registry currently leaves several areas on mock implementations.

This is intentional incremental migration behavior, but it must remain visible in product documentation. See [Product status](PRODUCT_STATUS.md) for the current service-by-service boundary.

## 8. Important gaps and architectural direction

The current architecture is a foundation, not the final proactive assistant architecture. Major capabilities still to be built include:

- Durable scheduling and background sync orchestration.
- A normalized cross-provider context model.
- Entity resolution across contacts, organizations, conversations, meetings, and tasks.
- Evidence-backed proactive briefings and recommendations.
- A consistent action proposal, approval, execution, and audit lifecycle.
- Fine-grained permission enforcement for every state-changing operation.

These capabilities should be implemented incrementally, with tenant isolation, provenance, idempotency, and tests treated as core requirements.
