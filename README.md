# Utility Bill

A minimal TypeScript monorepo with an OIDC-authenticated React client and Node.js API.

## Architecture

```mermaid
flowchart LR
  Browser["Browser: React client"]
  API["Node.js / Express API"]
  Authentik["Authentik (OIDC)"]
  DB[("PostgreSQL application database")]
  Shared["Shared TypeScript DTOs"]

  Browser -->|"Authorization code + PKCE, logout"| Authentik
  Browser -->|"API requests with access token"| API
  API -->|"OIDC discovery / JWKS"| Authentik
  API -->|"Application data"| DB
  API -->|"Token exchange"| Authentik
  API -->|"Upload and list statements (optional)"| Paperless["Paperless-ngx"]
  Paperless -->|"OIDC discovery / JWKS"| Authentik
  Browser -.->|"imports"| Shared
  API -.->|"imports"| Shared
```

In production the API also serves the built client; Authentik and PostgreSQL are separate services. In development, Vite proxies `/api` requests to the API.

When components, dependencies, authentication, deployment, or communication paths change, update this Mermaid diagram to match the client, API, shared package, and deployment configuration. Preview the README on GitHub (or in a Mermaid-enabled Markdown preview) to check that it renders.

## Entity relationship diagram

The application tables are defined in [`packages/api/schema.sql`](packages/api/schema.sql); Authentik's own tables are separate.

```mermaid
erDiagram
  app_users ||--o{ personal_users : owns
  app_users ||--o{ assets : owns
  app_users ||--o{ utility_bills : owns
  personal_users o|--o{ assets : landlord
  personal_users o|--o{ assets : tenant
  assets ||--o{ utility_bills : has

  app_users {
    TEXT subject PK
    TEXT name
    TEXT email
    TEXT postal_address
    TIMESTAMPTZ created_at
    TIMESTAMPTZ updated_at
  }
  personal_users {
    INTEGER id PK
    TEXT owner_subject FK
    TEXT name
    TEXT email
    TEXT postal_address
  }
  assets {
    INTEGER id PK
    TEXT owner_subject FK
    TEXT type
    TEXT postal_address
    INTEGER landlord_user_id FK
    INTEGER tenant_user_id FK
  }
  utility_bills {
    TEXT owner_subject PK, FK
    INTEGER asset_id PK, FK
    INTEGER year PK
    JSONB positions
    JSONB fee_changes
  }
```

The landlord and tenant references are nullable: a null reference represents the owner. They must be distinct. Their foreign keys include `owner_subject`, as does the bill's asset reference, ensuring related records belong to the same owner. A bill is identified by owner, asset, and year.

When the database schema changes, update the entities, columns, keys, and relationship cardinalities in this diagram alongside `packages/api/schema.sql` and any applicable migration. Verify composite keys and constraints against the SQL, then preview the Mermaid diagram in GitHub or a compatible Markdown preview.

## Setup

1. Start the devcontainer. Its PostgreSQL service is available as `db:5432`, and Authentik is available inside containers at `http://authentik:9000`.
2. Open the forwarded Authentik port and complete initial setup.
3. The mounted blueprint at `.devcontainer/blueprints/utility-bill-oidc.yaml` creates the `utility-bill` application and its public OIDC provider. It uses Authorization Code with PKCE, client ID `utility-bill-client`, app callback `http://localhost:5173/callback`, Swagger callback `http://localhost:5173/api/docs/oauth2-redirect.html`, and post-logout URI `http://localhost:5173`.
4. If the workspace-root `.env` does not exist, copy `.env.example` to create it. Otherwise merge its values without overwriting existing secrets. Set `VITE_OIDC_ISSUER` and `OIDC_ISSUER` to the same issuer URL using the URL your browser uses to reach Authentik. `http://localhost:9000` is an example for local port forwarding; use the actual forwarded host in Codespaces or other remote setups. The API can reach JWKS using the internal `http://authentik:9000` URL in `OIDC_JWKS_URI`. Restart the API and client after changing `.env`.
5. If the Authentik services were already running when you added the blueprint mount, recreate them so Docker applies the new volume:

```sh
docker compose -f .devcontainer/docker-compose.yml up -d --force-recreate authentik authentik-worker
```

6. Wait for the worker to apply the blueprint, then verify the `Utility Bill` application and both authorization redirect URIs appear in Authentik. For an existing provider, add the Swagger callback in the provider settings if it has not been applied. If using a different browser origin for the client, update the blueprint redirect/logout URIs and the corresponding client `.env` values.

The client requests `offline_access` and uses refresh tokens to renew sessions, including expired tokens when the page loads. Enable the refresh-token grant and `offline_access` scope mapping on the provider. Tokens are kept in the tab's session storage; after closing the tab, sign in again. Whether Authentik asks for a password depends on its session and authentication policies.

7. Never commit secrets or `.env` files. Install dependencies and build the API:

```sh
npm install
npm run build -w @utility-bill/shared
npm run build -w @utility-bill/api
```

For a new database with no application tables, initialize the schema **once**:

```sh
node --env-file=.env packages/api/dist/init-db.js
```

Skip this step if the application tables already exist. Initialization is transactional and fails if its tables already exist; it does not migrate existing data. The API no longer changes the schema on startup.

For an existing database created before asset fee histories were introduced, back it up and run the migration once before deploying the updated API:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/api/migrations/001-asset-fees.sql
```

The migration moves each existing bill's fee changes into its asset, retaining their bill year. It must not be run on a newly initialized database.

8. Run the application:

```sh
npm run dev:api
npm run dev:client
```

Open `http://localhost:5173`.

## Commands

- `npm run build` - build shared DTOs, API, and client
- `npm test` - run unit tests
- `npm run dev:api` - run the API
- `npm run dev:client` - run the React client

The PostgreSQL integration tests are opt-in. Set `TEST_DATABASE_URL` to a test database and run `npm run test -w @utility-bill/api -- src/assets.integration.test.ts src/utility-bills.integration.test.ts`. Each creates an isolated schema inside a transaction and rolls it back; the database user must be allowed to create schemas.

Use **Users** in the menu to see your own profile and the users you have added. Set your postal address there; your name and email come from Authentik. Added users are private to you, have a name, email, and postal address, and cannot sign in. Existing signed-in users may not have a postal address or an email from Authentik until those details are supplied.

Use **Assets** to add and view your houses and apartments. Each asset has a postal address and distinct landlord and tenant selected from your user list, which includes your own profile. Assets are private to their creator. Manage monthly tenant fees on each asset by starting year and month. A fee applies to the whole starting month and continues until the next change, including across years; months before the first change count as zero. Editing the history recalculates existing bills as well as future bills.

Use **Utility bills** to create and edit one bill per asset and calendar year. Copy an existing bill to prefill a new bill's positions, then choose a year and edit them before creating it. Add named positions in EUR on the allocable and non-allocable cost tabs; existing positions are allocable. Names match ignoring case within each cost type across years and can be reused from the suggestions. The form and comparison show each cost type's sum and the overall sum. The tenant balance is allocable costs minus tenant fees (a positive amount is owed; a negative amount is a credit). Choose a from year and a to year to see their differences; missing positions count as zero. Fees are read from the asset and treated as paid for every applicable month; partial or missed payments are not tracked separately.

The home page lists bills for all your assets. Open a card's link to view its positions and totals at `/utility-bills/{assetId}/{year}`; the asset and year together identify a bill. When signing in from a bill link, the app returns to that bill after the OIDC callback. The Utility bills menu remains available for creating, editing, and comparing bills.

The Assets page lists basic information in cards. Open an asset's details to manage its monthly tenant fees, or use Add asset to create one. Asset links return to the requested page after sign-in.

The API exposes `GET /api/health`, authenticated `GET /api/me`, `PUT /api/me/address`, `GET` and `POST` on `/api/users` and `/api/assets`, `PUT /api/assets/{assetId}/fees`, `GET /api/assets/{assetId}/documents`, and bill listing, creation, updates, PDF creation and Paperless upload under `/api/utility-bills`. Its full contract is in `packages/api/openapi.yaml`.

## Production container

The image contains the API and built client, not Authentik or PostgreSQL. It serves the app and `/api` on the same origin. On pushes to `main`, `.github/workflows/release.yml` builds, tests, smoke-tests and publishes `ghcr.io/nglhrdt/utility-bill:latest` and `ghcr.io/nglhrdt/utility-bill:sha-<full-commit-sha>`. Enable GitHub Actions and allow the workflow to write packages. Package visibility and any private-package pull permissions are managed in GitHub Packages; authenticate to GHCR on the server if needed. Publishing does **not** deploy or restart the container.

Use an HTTPS reverse proxy that forwards all paths, including `/api`, `/callback`, and `/api/docs/`, to the container on port 3001. Host the app at the origin root, not a URL subpath. Configure production Authentik as below, then create a private environment file on the deployment host (replace every example value):

```dotenv
DATABASE_URL=postgres://app_user:replace-me@postgres.example:5432/utility_bill
OIDC_ISSUER=https://auth.example.com/application/o/utility-bill/
OIDC_AUDIENCE=utility-bill-client
VITE_OIDC_CLIENT_ID=utility-bill-client
CORS_ORIGIN=https://bills.example.com
PORT=3001
```

Protect this file (for example, `chmod 600 production.env`), never commit it, and use appropriate PostgreSQL transport security and network restrictions. URL-encode special characters in database credentials. Use a dedicated empty application database, separate from Authentik and other applications. The database user needs permission to create tables and indexes for initialization and to read and write the resulting tables during operation.

`OIDC_ISSUER` must exactly match the `issuer` in Authentik's discovery document and in issued tokens; it must be reachable by the browser and, by default, by the API. If the API needs a different network route to the same provider's public keys, set `OIDC_JWKS_URI` to its reachable JWKS URL without changing the issuer. The audience must match the access token's `aud` claim. `VITE_OIDC_CLIENT_ID` is a public client ID, not a secret. The API supplies public browser configuration at runtime, so the same image can be used in different environments. By default the browser uses its current origin for logout and `<origin>/callback` for login; `VITE_OIDC_REDIRECT_URI` and `VITE_OIDC_POST_LOGOUT_REDIRECT_URI` optionally override these. If Swagger's endpoints differ from the standard Authentik paths, configure `SWAGGER_OIDC_AUTHORIZATION_URL` and `SWAGGER_OIDC_TOKEN_URL`.

Pull the chosen image, then initialize the empty database **once**, before starting the service:

```sh
docker pull ghcr.io/nglhrdt/utility-bill:latest
docker run --rm --env-file production.env ghcr.io/nglhrdt/utility-bill:latest node packages/api/dist/init-db.js
docker run -d --name utility-bill --restart unless-stopped \
  --env-file production.env -p 127.0.0.1:3001:3001 \
  ghcr.io/nglhrdt/utility-bill:latest
```

Use the immutable commit-SHA tag instead of `latest` for reproducible deployments. If a private package cannot be pulled, sign in with `docker login ghcr.io` using credentials permitted to read that package. Ensure the container can reach PostgreSQL and Authentik; `localhost` inside a container refers to that container, not the host. The initialization command refuses to recreate existing tables and rolls back on error. Do not run it during ordinary restarts or upgrades. There are no automatic schema migrations: review future schema changes, back up data, and apply necessary changes separately before upgrading.

After startup, check `/api/health`, load the app through HTTPS, sign in and out, and exercise an authenticated API request. `/api/health` checks the database connection, not the schema or Authentik. Restrict access to `/api/docs/` at the proxy if you do not want the public documentation exposed.

### Wire the existing Authentik service

1. Copy `.devcontainer/blueprints/utility-bill-oidc.yaml` to your Authentik administration configuration; do not start the devcontainer's Authentik or PostgreSQL services in production. Review the blueprint: applying it creates or updates the provider named `Utility Bill OIDC` and application slug `utility-bill`. Change those identifiers if they would collide with existing objects, and keep the slug consistent in the issuer URL.
2. Replace the three localhost redirect entries with strict URLs for your public app origin: `https://bills.example.com/callback` and `https://bills.example.com/api/docs/oauth2-redirect.html` as authorization redirects, and `https://bills.example.com` as the logout redirect. Match the exact URLs your app uses, including trailing slashes.
3. Keep the public client, authorization-code and refresh-token grants, PKCE, and `openid`, `profile`, `email`, and `offline_access` mappings. Set the client ID to the same value as `VITE_OIDC_CLIENT_ID`. Verify the named authorization and invalidation flows, scope mappings, and signing key referenced by the blueprint exist in your Authentik installation; substitute the appropriate existing names if necessary. The signing key must have a private key. Set access policies for the users who should be allowed to use the application.
4. Place the customized file in a directory already mounted under `/blueprints` in the existing **worker** container, or add a read-only file mount to that worker without replacing its existing `/blueprints` directory. Authentik discovers and applies custom blueprint files; check the blueprint status and worker logs in the Authentik admin interface. The blueprint is reconciled, so make persistent changes in the file, not just in the UI. See [Authentik's blueprint documentation](https://docs.goauthentik.io/customize/blueprints/). Do not alter Authentik's database tables directly.
5. Open `https://auth.example.com/application/o/utility-bill/.well-known/openid-configuration` and use its exact `issuer` as `OIDC_ISSUER`. Ensure the browser can access discovery, authorization and token endpoints, the token endpoint permits the app origin via CORS, and the API can access discovery/JWKS. Verify that access tokens are signed JWTs containing the expected `iss`, `aud`, `sub`, and `exp` claims; set `OIDC_AUDIENCE` to the intended API audience. Test login, an authenticated API request, and logout through your production origin. Do not paste tokens into public debugging tools or logs.

## Paperless-ngx

On a bill's detail page, **Download PDF** creates a German statement (Nebenkostenabrechnung) from the landlord to the tenant with the allocable positions, monthly prepayments and balance. Both need a postal address under **Users**. **Send PDF to Paperless** uploads it with the tag `Nebenkosten #<asset ID> <asset address>`, and the page lists all Paperless documents with that tag, so you can also add other documents for the asset to it in Paperless.

The API acts in Paperless as the signed-in user; it stores no Paperless password or token. It exchanges the user's access token at Authentik for one issued to the Paperless provider ([RFC 8693](https://datatracker.ietf.org/doc/html/rfc8693)), then signs in through Paperless's headless OIDC endpoint. Paperless is optional and disabled when `PAPERLESS_URL` is unset.

Prerequisites:

1. Paperless already offers login with Authentik (OpenID Connect in `PAPERLESS_SOCIALACCOUNT_PROVIDERS`), and each user has signed in that way at least once (or social signup is allowed). The account needs permission to view and add documents and tags. Accounts with Paperless MFA cannot be signed in this way.
2. Authentik supports token exchange (a 2026 release such as the devcontainer's 2026.11).
3. In the **Utility Bill** provider, enable the **Token Exchange** grant type. The blueprint does this.
4. In the **Paperless** provider, add the Utility Bill provider under **Federated OIDC Providers**. Without it the exchange is refused. The user must also be allowed to access both applications.

Configure the API and restart it:

| Variable | Value |
| --- | --- |
| `PAPERLESS_URL` | Paperless base URL reachable by the API |
| `PAPERLESS_OIDC_CLIENT_ID` | Client ID of the Paperless provider (public identifier, same as in Paperless) |
| `PAPERLESS_OIDC_PROVIDER_ID` | `provider_id` in `PAPERLESS_SOCIALACCOUNT_PROVIDERS`; default `authentik` |
| `PAPERLESS_PUBLIC_URL` | Optional browser URL for document links; default `PAPERLESS_URL` |
| `PAPERLESS_OIDC_TOKEN_URL` | Optional Authentik token endpoint; default `/application/o/token/` on the issuer host |

Authentik derives the issuer of the exchanged token from the host used to call the token endpoint, and Paperless rejects a mismatch. Use the same Authentik host in the token URL as in Paperless's `server_url`.

If headless sign-in returns 401, the API log reports any recognized pending login steps, such as email verification or MFA, without logging response bodies or tokens. The absence of a recognized step does not identify the cause.

## shadcn/ui

The client uses the Radix shadcn/ui configuration in `packages/client/components.json`. Run the CLI from the repository root with `npx shadcn@latest add <component> --cwd packages/client`. Tailwind's preflight reset is intentionally omitted to preserve the existing application styles. VS Code's shadcn MCP server is configured to run in the client package; start it from the MCP servers view when needed.

## Interactive API documentation

With the API and client running, open `http://localhost:5173/api/docs/` (or use your browser-reachable client origin). Swagger UI and the OpenAPI specification are public; the protected API endpoints still require authentication.

To try an authenticated endpoint, select **Authorize**, then use the **authentik** authorization-code flow to log in. Swagger uses `VITE_OIDC_CLIENT_ID`, the same public client as the app, with PKCE; leave the client-secret field blank. Select **Logout** in Swagger's authorization dialog to clear its local authorization. It does not sign you out of Authentik.

The Swagger callback must exactly match a permitted authorization redirect URI in Authentik. For remote or forwarded URLs, register `<your-client-origin>/api/docs/oauth2-redirect.html` instead of the localhost example. The browser must be able to reach Authentik's authorization and token endpoints, and the token endpoint must allow the Swagger origin through CORS. The API derives those public endpoint URLs from the `OIDC_ISSUER` host; if your deployment uses different paths, set `SWAGGER_OIDC_AUTHORIZATION_URL` and `SWAGGER_OIDC_TOKEN_URL` to the browser-reachable URLs and restart the API. The access token must have the issuer and audience configured for the API.
