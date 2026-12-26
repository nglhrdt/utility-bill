# Project instructions

## Architecture

- Keep client, API, and shared DTOs in clearly separated packages or
  directories. Both the client and API must import the same TypeScript DTO
  definitions; do not duplicate API contracts.
- Put application and business logic in services. Keep React components
  focused on presentation and user interaction, and keep API route handlers
  focused on HTTP concerns and delegation to services.
- Access persistent data through repository interfaces. Services must depend on
  those interfaces, not on database clients or SQL; keep database-specific
  implementations separate and inject them at application composition.
- Define API routes in dedicated routers grouped by resource under
  `packages/api/src/routes`. Mount those routers in `app.ts` rather than
  defining endpoint handlers there.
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
- Associate every user-generated database object with its creating user. Derive
  the user identity from the authenticated server-side context, not request
  data, and scope every data fetch to that user so users only receive their
  own related data.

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

- Design the application mobile-first, starting with small-screen layouts and
  progressively enhancing them for larger screens with responsive breakpoints.
- Build the UI with shadcn/ui components and Tailwind CSS utility classes.
  Reuse and compose existing shadcn/ui components instead of recreating them.
- Use TanStack Query (React Query) for server data fetching and mutations.
- Put each query or mutation in a dedicated custom hook; components should use
  those hooks instead of calling query APIs or fetching server data directly.
  Handle loading, empty, and error states where applicable.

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
