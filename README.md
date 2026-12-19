# Utility Bill

A minimal TypeScript monorepo with an OIDC-authenticated React client and Node.js API.

## Setup

1. Start the devcontainer. Its PostgreSQL service is available as `db:5432`, and Authentik is available inside containers at `http://authentik:9000`.
2. Open the forwarded Authentik port and complete initial setup.
3. The mounted blueprint at `.devcontainer/blueprints/utility-bill-oidc.yaml` creates the `utility-bill` application and its public OIDC provider. It uses Authorization Code with PKCE, client ID `utility-bill-client`, app callback `http://localhost:5173/callback`, Swagger callback `http://localhost:5173/api/docs/oauth2-redirect.html`, and post-logout URI `http://localhost:5173`.
4. If the workspace-root `.env` does not exist, copy `.env.example` to create it. Otherwise merge its values without overwriting existing secrets. Set `VITE_OIDC_ISSUER` and `OIDC_ISSUER` to the same issuer URL using the URL your browser uses to reach Authentik. `http://localhost:9000` is an example for local port forwarding; use the actual forwarded host in Codespaces or other remote setups. The API can reach JWKS using the internal `http://authentik:9000` URL in `OIDC_JWKS_URI`. Restart the client after changing `.env`.
5. If the Authentik services were already running when you added the blueprint mount, recreate them so Docker applies the new volume:

```sh
docker compose -f .devcontainer/docker-compose.yml up -d --force-recreate authentik authentik-worker
```

6. Wait for the worker to apply the blueprint, then verify the `Utility Bill` application and both authorization redirect URIs appear in Authentik. For an existing provider, add the Swagger callback in the provider settings if it has not been applied. If using a different browser origin for the client, update the blueprint redirect/logout URIs and the corresponding client `.env` values.
7. Never commit secrets or `.env` files. Install and run:

```sh
npm install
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

Use **Assets** to add and view your houses and apartments. Each asset has a postal address and distinct landlord and tenant selected from your user list, which includes your own profile. Assets are private to their creator.

Use **Utility bills** to create and edit one bill per asset and calendar year. Add named positions in EUR; names match ignoring case across years and can be reused from the suggestions. The comparison shows costs, tenant fees, and the balance (a positive amount is owed; a negative amount is a credit). Choose a from year and a to year to see their differences; missing positions count as zero. Enter the January monthly fee and any changes effective from a later month. Each amount is treated as paid for every applicable month through December; partial or missed payments are not tracked separately.

The API exposes `GET /api/health`, authenticated `GET /api/me`, `PUT /api/me/address`, `GET` and `POST` on `/api/users` and `/api/assets`, and bill listing, creation, and updates under `/api/utility-bills`. Its full contract is in `packages/api/openapi.yaml`.

## shadcn/ui

The client uses the Radix shadcn/ui configuration in `packages/client/components.json`. Run the CLI from the repository root with `npx shadcn@latest add <component> --cwd packages/client`. Tailwind's preflight reset is intentionally omitted to preserve the existing application styles. VS Code's shadcn MCP server is configured to run in the client package; start it from the MCP servers view when needed.

## Interactive API documentation

With the API and client running, open `http://localhost:5173/api/docs/` (or use your browser-reachable client origin). Swagger UI and the OpenAPI specification are public; the protected API endpoints still require authentication.

To try an authenticated endpoint, select **Authorize**, then use the **authentik** authorization-code flow to log in. Swagger uses `VITE_OIDC_CLIENT_ID`, the same public client as the app, with PKCE; leave the client-secret field blank. Select **Logout** in Swagger's authorization dialog to clear its local authorization. It does not sign you out of Authentik.

The Swagger callback must exactly match a permitted authorization redirect URI in Authentik. For remote or forwarded URLs, register `<your-client-origin>/api/docs/oauth2-redirect.html` instead of the localhost example. The browser must be able to reach Authentik's authorization and token endpoints, and the token endpoint must allow the Swagger origin through CORS. The API derives those public endpoint URLs from the `OIDC_ISSUER` host; if your deployment uses different paths, set `SWAGGER_OIDC_AUTHORIZATION_URL` and `SWAGGER_OIDC_TOKEN_URL` to the browser-reachable URLs and restart the API. The access token must have the issuer and audience configured for the API.
