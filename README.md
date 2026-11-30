# Kloyya

<p align="center">
  <strong>Your AI chief of staff for connected work.</strong>
  <br />
  Connect your work tools. Ask questions across the information they contain. Find the context that matters and prepare work for your review.
</p>

<p align="center">
  <a href="https://github.com/chrismsmr-celcom/kloyya-web-app/stargazers"><img src="https://img.shields.io/github/stars/chrismsmr-celcom/kloyya-web-app?style=flat" alt="GitHub stars" /></a>
  <a href="https://github.com/chrismsmr-celcom/kloyya-web-app/commits/feat/nextjs-supabase-migration"><img src="https://img.shields.io/github/last-commit/chrismsmr-celcom/kloyya-web-app/feat/nextjs-supabase-migration?style=flat" alt="Last commit" /></a>
  <img src="https://img.shields.io/badge/Next.js-15-black?logo=next.js" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/React-19-149eca?logo=react" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Status-Early%20development-orange" alt="Early development" />
</p>

<p align="center">
  <a href="https://kloyya-web-app-web.vercel.app">Live application</a> ·
  <a href="https://github.com/chrismsmr-celcom/kloyya-web-app/issues">Issues</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="SECURITY.md">Security</a>
</p>

---

## What is Kloyya?

Work is spread across email, calendars, documents, project tools, and CRMs. The important context is often present, but fragmented.

Kloyya is being built as an AI chief of staff that brings this information together. It connects to work applications, synchronizes supported data, makes that data searchable, answers questions with source citations, and helps prepare follow-up work.

The product direction is:

**Observe → Understand → Prepare → Act with permission.**

Kloyya should not silently take consequential actions. Human approval is part of the product model, not an afterthought.

> **Project status:** Kloyya is under active development. The repository contains working foundations and real integrations, alongside mock-backed areas and capabilities that are not implemented yet. Read [Product status](docs/PRODUCT_STATUS.md) before relying on a feature.

## What works today

The current codebase includes:

- **Workspace authentication** with Supabase Auth.
- **Multi-tenant data access** built around PostgreSQL row-level security and server-derived tenant context.
- **OAuth connections** for Google, Microsoft, and Notion, when configured with provider credentials.
- **Incremental data synchronization** for supported resources:
  - Google: Gmail, Calendar, and Drive metadata.
  - Microsoft: Outlook mail and Outlook Calendar.
  - Notion: pages and databases.
- **Document uploads** with private Supabase Storage and text extraction.
- **Ask Kloyya**: an AI-backed question-and-answer path that retrieves matching connected records and uploaded documents, then returns citations.
- **Draft and task foundations**, organization settings, billing abstractions, and feedback services.
- **Mock services** that allow parts of the interface to be explored without configuring the production backend.

Some UI areas still use mock data even when the real API mode is enabled. The current retrieval implementation uses PostgreSQL full-text search; it is not yet semantic/vector retrieval or a cross-application knowledge graph. The product-status document lists these boundaries explicitly.

## Product direction

The goal is not to build another chat interface or a passive dashboard.

Kloyya is intended to build a useful working context from connected applications. For example, a future daily briefing should be able to connect:

1. An email received from a customer.
2. The same customer's open opportunity in a CRM.
3. A meeting scheduled with that customer.
4. A previous commitment that still needs a response.

It should show the underlying evidence, explain why the items are related, and prepare a response or next step for the user to approve.

That end-to-end proactive workflow is a product goal, not a claim that the current repository already delivers it.

## Architecture

Kloyya is a pnpm/Turborepo monorepo. The web application and API are delivered by one Next.js application; Supabase provides the managed backend services.

```mermaid
flowchart TB
    U[User] --> WEB[Next.js 15 app on Vercel]
    WEB --> UI[React 19 interface]
    WEB --> API[API Route Handlers /api/v1]
    API --> AUTH[Supabase Auth]
    API --> DB[PostgreSQL + RLS]
    API --> STORAGE[Private Supabase Storage]
    API --> AI[AI provider adapter]
    API --> OAUTH[Google / Microsoft / Notion APIs]
    OAUTH --> SYNC[Integration sync pipeline]
    SYNC --> DB
    DB --> RETRIEVAL[PostgreSQL full-text retrieval]
    RETRIEVAL --> AI
    AI --> API
    API --> WEB
```

### Workspace layout

| Path | Responsibility |
| --- | --- |
| `apps/web` | Next.js application, UI, API route handlers, server-side services, integrations, and AI |
| `packages/core` | Framework-independent domain types, API contracts, permissions, preferences, and entitlements |
| `packages/db` | Drizzle schema, migrations, database client, and tenant-scoped database access |
| `packages/config` | Shared TypeScript configuration |

### Data isolation

Workspace data access is designed around PostgreSQL RLS. Server-side services resolve the authenticated identity from the Supabase session and use the tenant-scoped database helper. Client-provided workspace identifiers must not be treated as authorization.

OAuth tokens are encrypted at rest. Secrets belong in server-side environment variables and must never be exposed through client bundles, logs, or API responses.

See [Architecture](docs/ARCHITECTURE.md) for more detail.

## Technology

- **Application:** Next.js 15, React 19, TypeScript
- **Monorepo:** pnpm workspaces, Turborepo
- **Database:** Supabase PostgreSQL, Drizzle ORM
- **Authentication and storage:** Supabase Auth, Supabase Storage
- **AI:** provider adapter for OpenAI and Anthropic
- **Integrations:** direct OAuth/API integrations for Google, Microsoft, and Notion
- **Testing:** Vitest, Testing Library, PGLite, Playwright dependencies

## Getting started

### Requirements

- Node.js 20 or newer
- pnpm 11.11.0 (the version pinned by `package.json`)
- A Supabase project only if you want to run against the real backend

### 1. Install dependencies

```bash
git clone https://github.com/chrismsmr-celcom/kloyya-web-app.git
cd kloyya-web-app
pnpm install
```

### 2. Run in mock mode

Mock mode is the quickest way to explore the interface. It does not require Supabase credentials.

```bash
pnpm --filter @kloyya/web dev
```

Open [http://localhost:3000](http://localhost:3000).

### 3. Configure the real backend (optional)

Copy the environment template and configure the values for your own Supabase project:

```bash
cp .env.example .env
```

For local Next.js execution, Next.js reads the application environment from `apps/web/.env.local`:

```bash
cp .env.example apps/web/.env.local
```

Edit the files and provide the required Supabase URL, public key, server-side service-role key, database URLs, and token encryption key. Configure OAuth credentials and AI provider keys only for the integrations and AI provider you intend to use.

Set:

```dotenv
NEXT_PUBLIC_USE_REAL_API=true
```

Apply database migrations to your own Supabase project:

```bash
pnpm --filter @kloyya/db migrate
```

Then start the app:

```bash
pnpm --filter @kloyya/web dev
```

The root `.env` is used by database scripts through their dotenv configuration. Never commit either environment file. See [Deployment](DEPLOY.md) for Supabase setup, OAuth redirect URLs, Vercel configuration, and smoke tests.

## Development commands

Run these from the repository root:

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start workspace development tasks |
| `pnpm build` | Build workspace packages and application |
| `pnpm lint` | Run ESLint |
| `pnpm typecheck` | Run TypeScript checks |
| `pnpm test` | Run the configured Vitest suites |
| `pnpm --filter @kloyya/web verify` | Run web typecheck, lint, tests, and production build |
| `pnpm --filter @kloyya/db check` | Check Drizzle migrations |

Before opening a pull request, run the checks relevant to your change. Do not report a check as passing unless you ran it and observed the result.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — application boundaries, data flow, and security model.
- [Product status](docs/PRODUCT_STATUS.md) — implemented, partial, mock-backed, and planned capabilities.
- [Deployment](DEPLOY.md) — Supabase, Vercel, environment variables, OAuth, and smoke tests.
- [Contributing](CONTRIBUTING.md) — development workflow and pull request expectations.
- [Security policy](SECURITY.md) — responsible vulnerability reporting.

## Contributing

Contributions are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), check existing issues before starting substantial work, and keep documentation and tests aligned with code changes.

For larger changes, open an issue or discussion first so the scope and approach can be agreed before implementation.

## Security

If you discover a security issue, do not publish exploit details in a public issue. Follow the private reporting guidance in [SECURITY.md](SECURITY.md).

## License

No license file is currently present in this repository. Until a license is added by the project owner, do not assume that the source code is available for unrestricted reuse, redistribution, or commercial use.
