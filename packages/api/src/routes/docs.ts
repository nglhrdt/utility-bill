import { Router } from "express";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import swaggerUi from "swagger-ui-express";
import { parseDocument } from "yaml";
import type { SwaggerOAuthConfig } from "../config.js";

const specificationPath = fileURLToPath(new URL("../../openapi.yaml", import.meta.url));

export function createDocsRouter(oauth: SwaggerOAuthConfig) {
  const router = Router();
  const options = {
    swaggerUrl: "./openapi.yaml",
    swaggerOptions: {
      validatorUrl: null,
      persistAuthorization: false,
      oauth: {
        clientId: oauth.clientId,
        scopes: ["openid", "profile", "email"],
        usePkceWithAuthorizationCodeGrant: true
      }
    }
  };

  router.get("/openapi.yaml", async (_req, res) => {
    const document = parseDocument(await readFile(specificationPath, "utf8"));
    if (document.errors.length) throw document.errors[0];
    const path = ["components", "securitySchemes", "authentik", "flows", "authorizationCode"];
    if (!document.hasIn([...path, "authorizationUrl"]) || !document.hasIn([...path, "tokenUrl"])) {
      throw new Error("OpenAPI specification is missing Authentik OAuth endpoints");
    }
    document.setIn([...path, "authorizationUrl"], oauth.authorizationUrl);
    document.setIn([...path, "tokenUrl"], oauth.tokenUrl);
    res.type("application/yaml").send(document.toString());
  });
  router.use(swaggerUi.serveFiles(undefined, options));
  router.get("/", swaggerUi.setup(undefined, options));

  return router;
}
