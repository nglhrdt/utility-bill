import type { PaperlessDocument, PaperlessUpload } from "@utility-bill/shared";
import { ArchiveError, type ArchiveUpload, type DocumentArchive } from "./document-archive.js";

const pendingLoginFlows = new Set([
  "provider_signup", "verify_email", "verify_phone", "mfa_authenticate",
  "mfa_signup_webauthn", "mfa_trust", "login_by_code", "reauthenticate", "reauthenticate_by_code"
]);

async function loginFlowDiagnostic(response: Response): Promise<string> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return "login response could not be read as JSON";
  }
  if (!body || typeof body !== "object" || !("data" in body) ||
      !body.data || typeof body.data !== "object" || !("flows" in body.data) || !Array.isArray(body.data.flows)) {
    return "login response has no flow details";
  }
  const pending = body.data.flows.flatMap((flow: unknown) =>
    flow && typeof flow === "object" && "id" in flow && typeof flow.id === "string" &&
    "is_pending" in flow && flow.is_pending === true && pendingLoginFlows.has(flow.id) ? [flow.id] : []
  );
  return pending.length ? `pending login flows: ${[...new Set(pending)].join(", ")}` : "no recognized pending login flows";
}

export interface PaperlessConfig {
  url: string;
  publicUrl: string;
  oidcClientId: string;
  oidcProviderId: string;
  tokenUrl: string;
  /** Client ID of this application, which performs the token exchange. */
  appClientId: string;
}

export class PaperlessArchive implements DocumentArchive {
  private readonly baseUrl: string;

  constructor(private readonly config: PaperlessConfig, private readonly request: typeof fetch = fetch) {
    this.baseUrl = config.url.replace(/\/$/, "");
  }

  async upload(userToken: string, document: ArchiveUpload): Promise<PaperlessUpload> {
    const token = await this.signIn(userToken);
    const tagId = await this.findTag(token, document.tag) ?? await this.createTag(token, document.tag);
    const form = new FormData();
    form.set("document", new Blob([new Uint8Array(document.content)], { type: "application/pdf" }), document.filename);
    form.set("title", document.title);
    form.set("created", document.created);
    form.set("tags", String(tagId));
    const taskId = await this.api<unknown>(token, "/api/documents/post_document/", { method: "POST", body: form });
    if (typeof taskId !== "string") throw new ArchiveError("unavailable");
    return { taskId };
  }

  async list(userToken: string, tag: string): Promise<PaperlessDocument[]> {
    const token = await this.signIn(userToken);
    const tagId = await this.findTag(token, tag);
    if (tagId === null) return [];
    const publicUrl = this.config.publicUrl.replace(/\/$/, "");
    const documents: PaperlessDocument[] = [];
    for (let page = 1; ; page++) {
      const result = await this.api<{ next: string | null; results: { id: number; title: string; created: string }[] }>(
        token, `/api/documents/?tags__id__all=${tagId}&ordering=-created&page_size=100&page=${page}`
      );
      documents.push(...result.results.map(({ id, title, created }) => ({
        id, title, created, url: `${publicUrl}/documents/${id}/details`
      })));
      if (!result.next) return documents;
    }
  }

  // Swaps the user's token for one issued to Paperless (RFC 8693), then signs in to Paperless with it.
  private async signIn(userToken: string): Promise<string> {
    const exchange = await this.send<{ access_token?: string }>(this.config.tokenUrl, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
        client_id: this.config.appClientId,
        subject_token: userToken,
        subject_token_type: "urn:ietf:params:oauth:token-type:access_token",
        audience: this.config.oidcClientId,
        scope: "openid profile email"
      })
    }, "denied");
    if (!exchange.access_token) throw new ArchiveError("denied");
    const login = await this.send<{ meta?: { access_token?: string } }>(
      `${this.baseUrl}/api/auth/headless/app/v1/auth/provider/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: this.config.oidcProviderId,
          process: "login",
          token: { client_id: this.config.oidcClientId, id_token: exchange.access_token }
        })
      },
      "denied",
      true
    );
    if (!login.meta?.access_token) throw new ArchiveError("denied");
    return login.meta.access_token;
  }

  private async findTag(token: string, name: string): Promise<number | null> {
    const result = await this.api<{ results: { id: number }[] }>(token, `/api/tags/?name__iexact=${encodeURIComponent(name)}`);
    return result.results[0]?.id ?? null;
  }

  private async createTag(token: string, name: string): Promise<number> {
    const tag = await this.api<{ id: number }>(token, "/api/tags/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // 0 disables Paperless's automatic matching for this tag.
      body: JSON.stringify({ name, matching_algorithm: 0 })
    });
    return tag.id;
  }

  private api<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
    return this.send<T>(`${this.baseUrl}${path}`, {
      ...init,
      headers: { ...init.headers as Record<string, string>, Authorization: `Token ${token}`, Accept: "application/json" }
    });
  }

  private async send<T>(url: string, init: RequestInit, rejection: "denied" | "unavailable" = "unavailable", diagnoseLogin = false): Promise<T> {
    let response: Response;
    try {
      response = await this.request(url, { ...init, signal: AbortSignal.timeout(15_000) });
      if (response.ok) return await response.json() as T;
    } catch (cause) {
      throw new ArchiveError("unavailable", { cause });
    }
    // Keep only the status, path and allowlisted flow names; bodies and requests can contain tokens.
    const diagnostic = diagnoseLogin && response.status === 401 ? `; ${await loginFlowDiagnostic(response)}` : "";
    const cause = new Error(`${new URL(url).pathname} responded with ${response.status}${diagnostic}`);
    const denied = response.status === 401 || response.status === 403 || (response.status < 500 && rejection === "denied");
    throw new ArchiveError(denied ? "denied" : "unavailable", { cause });
  }
}
