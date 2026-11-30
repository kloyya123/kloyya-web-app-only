# Security policy

Security is a core requirement for Kloyya because the application handles connected work accounts, private documents, and AI-generated outputs.

## Supported versions

Security fixes should target the current default development branch. Kloyya is under active development and does not currently publish a formal supported-version matrix.

## Reporting a vulnerability

Please do not disclose suspected vulnerabilities in public GitHub issues, discussions, or social media.

Use GitHub's **Private vulnerability reporting** feature for this repository if it is enabled. If it is unavailable, contact the repository owner through the contact information on the GitHub profile and request a private channel. Include enough detail to reproduce the issue safely.

Please include:

- A concise description and impact.
- Affected routes, components, or configurations.
- Reproduction steps or a minimal proof of concept.
- Any relevant logs with credentials and personal data removed.
- Suggested mitigation, if known.

Do not access, modify, or retain other users' data while investigating a vulnerability.

## What to expect

The maintainer will review the report, may ask for clarification, and will coordinate a fix and disclosure timeline. Please allow reasonable time for investigation before public disclosure.

## Security-sensitive areas

Examples include:

- Cross-workspace data access or RLS bypass.
- Authentication, session handling, and workspace membership.
- OAuth state validation, token storage, refresh, and revocation.
- Server-side secrets and client bundle exposure.
- File upload, parsing, and private object storage.
- AI prompt construction and untrusted connected content.
- Authorization for task, project, draft, and future external actions.

## Safe development

Never commit real credentials, access tokens, customer data, production database dumps, or unredacted logs. Use local test accounts and synthetic data.
