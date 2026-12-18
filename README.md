# Utility Bill

A minimal TypeScript monorepo with an OIDC-authenticated React client and Node.js API.

## Setup

1. Start the devcontainer. Its PostgreSQL service is available as `db:5432`, and Authentik is available inside containers at `http://authentik:9000`.
2. Open the forwarded Authentik port and complete initial setup.
3. The mounted blueprint at `.devcontainer/blueprints/utility-bill-oidc.yaml` creates the `utility-bill` application and its public OIDC provider. It uses Authorization Code with PKCE, client ID `utility-bill-client`, callback `http://localhost:5173/callback`, and post-logout URI `http://localhost:5173`.
4. If the workspace-root `.env` does not exist, copy `.env.example` to create it. Otherwise merge its values without overwriting existing secrets. Set `VITE_OIDC_ISSUER` and `OIDC_ISSUER` to the same issuer URL using the URL your browser uses to reach Authentik. `http://localhost:9000` is an example for local port forwarding; use the actual forwarded host in Codespaces or other remote setups. The API can reach JWKS using the internal `http://authentik:9000` URL in `OIDC_JWKS_URI`. Restart the client after changing `.env`.
5. If the Authentik services were already running when you added the blueprint mount, recreate them so Docker applies the new volume:

```sh
docker compose -f .devcontainer/docker-compose.yml up -d --force-recreate authentik authentik-worker
```

6. Wait for the worker to apply the blueprint, then verify the `Utility Bill` application appears in Authentik. If using a different browser origin for the client, update the blueprint redirect/logout URIs and the corresponding client `.env` values.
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

Use the menu to add landlords and view their contact details. Landlords are shared with all authenticated users and stored in PostgreSQL; the API applies the schema migration on startup.

The API exposes `GET /api/health`, authenticated `GET /api/me`, and authenticated `GET` and `POST /api/landlords`. Its full contract is in `packages/api/openapi.yaml`.
