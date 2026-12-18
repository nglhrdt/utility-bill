# Dev container

The dev container starts authentik's server and worker using the existing
PostgreSQL database. Open the forwarded authentik port (9000) and complete the
initial setup to create the `akadmin` password. From the app container,
authentik is available at `http://authentik:9000`.

The read-only `blueprints/` mount provisions the Utility Bill public OIDC
provider and application from `blueprints/utility-bill-oidc.yaml`. The worker
applies the blueprint automatically. Recreate the Authentik services after
adding or changing the mount, and check **Customization > Blueprints** if the
application is not created.

Set the workspace-root `.env` OIDC issuer to the browser-reachable Authentik
URL; the default local forwarded address is often `http://localhost:9000`. In
remote devcontainers, use the actual forwarded URL instead. The API validates
tokens against that issuer while fetching JWKS internally from
`http://authentik:9000`.

The dev container initialization command generates `.env` with a random
authentik secret key on the host. Keep this file when retaining the database:
changing the key can make encrypted authentik data inaccessible. For manual
Docker Compose use, first run `sh .devcontainer/initialize.sh` from the
workspace root.

The PostgreSQL credentials are for local development only. Docker socket access
is not enabled, so authentik outposts must be managed manually.
