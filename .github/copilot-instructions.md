# Project instructions

## Goal

Build a TypeScript application with a Node.js API and a React client. Use the
existing devcontainer's authentik for authentication and PostgreSQL for API
data. The initial client should provide a way to log in and, after login, show
only a card and a logout button. Do not invent utility-bill features, data
models, or card content; ask for requirements when they are needed.

## Architecture

- Keep client, API, and shared DTOs in clearly separated packages or
  directories. Both the client and API must import the same TypeScript DTO
  definitions; do not duplicate API contracts.
- Put application and business logic in services. Keep React components
  focused on presentation and user interaction, and keep API route handlers
  focused on HTTP concerns and delegation to services.
- Validate untrusted request data at the API boundary. TypeScript types alone
  do not validate runtime input. Return meaningful errors and appropriate HTTP
  status codes without exposing sensitive details.
- Document every API endpoint in an OpenAPI specification, including its
  authentication requirements, parameters, request and response schemas, and
  error responses. Keep the specification in sync with API changes.
- Persist application data in PostgreSQL through the API. Do not access the
  database directly from the browser or modify authentik's tables. Use
  migrations for application schema changes and parameterized queries or a
  suitable database library to avoid SQL injection.

## Authentication and configuration

- Integrate with authentik using OpenID Connect. Use a standard, maintained
  OIDC library and authorization code flow with PKCE for browser login. Do not
  implement authentication protocols or token verification from scratch.
- Protect API endpoints that require authentication. Validate credentials
  according to the provider and token type, including issuer, audience,
  signature and expiry where applicable; never trust client-provided identity
  data without verification. Implement logout using the provider's supported
  flow and clear local authentication state.
- Make authentik URLs, client IDs, database connection settings, and other
  environment-specific values configurable. Never commit secrets, credentials,
  tokens, or generated `.env` files; document required variables without real
  secrets. Keep confidential credentials on the server.
- In the devcontainer, PostgreSQL is available at `db:5432` and authentik at
  `http://authentik:9000` from containers. Port 9000 is forwarded for browser
  access. The browser cannot assume container DNS names resolve; configure a
  browser-reachable authentik URL and a consistent OIDC issuer, including for
  API token validation. Document provider, redirect URI, logout URI, and local
  setup steps without assuming the forwarded URL or provider already exists.
- Treat the devcontainer's PostgreSQL settings as local development defaults
  only. Keep application data separate from authentik data and do not disrupt
  the existing authentik installation.

## Client

- Use shadcn/ui for UI components and TanStack Query (React Query) for server
  data fetching and mutations.
- Put each query or mutation in a dedicated custom hook; components should use
  those hooks instead of calling query APIs or fetching server data directly.
  Handle loading, empty, and error states where applicable.
- Keep the initial authenticated screen limited to the card and logout button.
  Do not show the card before authentication or add unrelated application
  features.

## Testing and quality

- Unit test all application functions and all React components, including
  services, authentication and authorization behavior, custom hooks, and
  loading and error states as applicable. Test behavior and edge cases, not
  implementation details. Exercise private helpers through their public
  behavior; do not modify or separately test generated or third-party code.
- Isolate unit tests from real authentik, PostgreSQL, and network services with
  appropriate mocks or test doubles. Add integration tests where needed to
  verify the real API, database, or authentication wiring.
- Keep types strict, use existing project conventions and tooling, and run the
  relevant tests, type checks, and lint checks for each change. Document setup,
  commands, configuration, and any changes to the authentication flow.
