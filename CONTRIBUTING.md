# Contributing to Kloyya

Thank you for considering a contribution.

Kloyya is an early-stage product. The codebase contains production-oriented foundations, real integrations, and areas that are still mock-backed or under development. Contributions should improve the reliability of what exists without overstating capabilities that are not yet implemented.

## Before you start

1. Read the [README](README.md) to understand the product and repository layout.
2. Read [Architecture](docs/ARCHITECTURE.md) and [Product status](docs/PRODUCT_STATUS.md).
3. Search existing issues and pull requests before opening a new one.
4. For a substantial feature or architectural change, open an issue first to discuss the problem and proposed approach.

If you are unsure whether a feature is in scope, ask before investing in a large implementation.

## Development environment

### Requirements

- Node.js 20+
- pnpm 11.11.0
- Supabase project and credentials for real-backend work

Install dependencies:

```bash
pnpm install
```

Run the application in mock mode:

```bash
pnpm --filter @kloyya/web dev
```

For real-backend development, configure `.env` and `apps/web/.env.local` using [`.env.example`](.env.example), then follow [DEPLOY.md](DEPLOY.md) for database and provider setup.

Never commit secrets, OAuth tokens, local environment files, customer data, or real production exports.

## Project structure

| Directory | Responsibility |
| --- | --- |
| `apps/web` | UI, API routes, server services, integrations, and AI |
| `packages/core` | Domain contracts, types, permissions, preferences, and entitlements |
| `packages/db` | Database schema, migrations, and tenant-scoped access |
| `packages/config` | Shared TypeScript configuration |
| `docs` | Architecture, product status, and engineering documentation |

Keep business rules in the appropriate domain or server layer. Avoid putting authorization, tenant resolution, or provider credentials in client components.

## Engineering principles

### 1. Security and tenant isolation are requirements

- Resolve identity and workspace membership on the server.
- Use the tenant-scoped database access pattern for tenant-owned records.
- Never trust a workspace or organization ID supplied only by the client.
- Do not expose service-role keys, OAuth secrets, access tokens, or encryption keys to browser code.
- Validate and normalize data received from external providers.
- Treat connected content as untrusted input when constructing AI prompts.
- Keep authorization checks close to the operation they protect.

### 2. Keep provider integrations behind boundaries

Provider-specific API shapes should stay inside integration adapters. Convert external data at the boundary and avoid leaking provider-specific assumptions throughout the UI or domain layer.

Do not add an integration to the product catalogue and describe it as functional unless its OAuth, token handling, data access, sync behavior, and error paths are implemented.

### 3. Be explicit about mock and real behavior

Mock services are useful for interface development, but they are not evidence that a production capability exists. If a service remains mock-backed under `NEXT_PUBLIC_USE_REAL_API=true`, preserve that distinction in code and documentation.

### 4. Test behavior, not just implementation details

Add tests for:
- Successful behavior.
- Invalid and malformed input.
- Authorization and cross-tenant isolation.
- Provider errors, expired credentials, and retryable failures where relevant.
- Empty states and partial data.
- Regression cases for bugs being fixed.

Use the existing Vitest and PGLite patterns where appropriate. Add or update Playwright coverage for user-critical browser flows when the change affects them.

### 5. Documentation ships with the code

Documentation is a first-class deliverable. Update the README, architecture docs, product status, environment examples, or deployment guide whenever your change affects them.

Do not document intended future behavior as an implemented feature. Include configuration requirements, limitations, and operational consequences.

## Quality checks

Run the checks that apply to your change:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

For a focused web change, the package-level command is also available:

```bash
pnpm --filter @kloyya/web verify
```

Database changes should additionally be checked with:

```bash
pnpm --filter @kloyya/db check
```

If you cannot run a check, say so clearly in the pull request. Include the command and the reason it could not be run. Never claim that tests pass based only on code inspection.

## Pull request guidelines

A good pull request should:

- Solve one coherent problem.
- Explain the user or engineering problem.
- Describe the implementation and any trade-offs.
- Include tests or explain why tests are not applicable.
- Update relevant documentation.
- Include screenshots or a short recording for meaningful UI changes.
- Identify migrations, new environment variables, provider setup, and rollout risks.
- Avoid unrelated formatting or refactoring.

Suggested pull request structure:

```markdown
## Summary
What changed and why?

## Implementation
How was it implemented?

## Validation
- [ ] pnpm typecheck
- [ ] pnpm lint
- [ ] pnpm test
- [ ] pnpm build

## Documentation
Which docs or configuration examples were updated?

## Risks / follow-up
Migrations, rollout notes, limitations, or known gaps.
```

## Commit messages

Use short, descriptive commit messages. Conventional Commit prefixes are encouraged:

- `feat:` new capability
- `fix:` bug fix
- `docs:` documentation
- `test:` tests
- `refactor:` behavior-preserving refactor
- `chore:` maintenance

## Reporting bugs

When opening an issue, include:
- Expected behavior.
- Actual behavior.
- Reproduction steps.
- Relevant logs with secrets and personal data removed.
- Environment details (OS, Node.js, pnpm, browser).
- Whether the issue occurs in mock mode, real-backend mode, or both.

Do not include access tokens, private customer information, database URLs, or unredacted environment files.

## Security vulnerabilities

Please do not report exploitable vulnerabilities in public issues. Follow the private reporting instructions in [SECURITY.md](SECURITY.md).

Thank you for helping make Kloyya more reliable.
