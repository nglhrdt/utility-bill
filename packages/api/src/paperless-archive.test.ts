import { describe, expect, it, vi } from "vitest";
import { PaperlessArchive } from "./paperless-archive.js";

const config = {
  url: "http://paperless:8000/", publicUrl: "https://docs.example", oidcClientId: "paperless-client",
  oidcProviderId: "authentik", tokenUrl: "https://auth.example/application/o/token/", appClientId: "app-client"
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function setup(api: (url: URL, init: RequestInit) => Response) {
  const request = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    if (url.pathname === "/application/o/token/") return json({ access_token: "paperless-jwt" });
    if (url.pathname === "/api/auth/headless/app/v1/auth/provider/token") return json({ meta: { access_token: "drf" } });
    return api(url, init);
  });
  return { archive: new PaperlessArchive(config, request), request };
}

const upload = { tag: "Nebenkosten #7 Main St", title: "Bill", filename: "bill.pdf", created: "2026-01-02", content: new Uint8Array([1, 2]) };

describe("PaperlessArchive", () => {
  it("signs in as the user through token exchange and uploads with a new asset tag", async () => {
    const { archive, request } = setup((url, init) => {
      if (url.pathname === "/api/documents/post_document/") return json("task-1");
      return init.method === "POST" ? json({ id: 4 }, 201) : json({ results: [] });
    });
    await expect(archive.upload("user-token", upload)).resolves.toEqual({ taskId: "task-1" });

    const [exchange, login, find, create, post] = request.mock.calls;
    expect(Object.fromEntries(exchange[1]!.body as URLSearchParams)).toMatchObject({
      grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
      client_id: "app-client", subject_token: "user-token", audience: "paperless-client"
    });
    expect(JSON.parse(login[1]!.body as string)).toEqual({
      provider: "authentik", process: "login", token: { client_id: "paperless-client", id_token: "paperless-jwt" }
    });
    expect(String(find[0])).toBe("http://paperless:8000/api/tags/?name__iexact=Nebenkosten%20%237%20Main%20St");
    expect(JSON.parse(create[1]!.body as string)).toEqual({ name: upload.tag, matching_algorithm: 0 });
    expect(post[1]!.headers).toMatchObject({ Authorization: "Token drf" });
    const form = post[1]!.body as FormData;
    expect(form.get("tags")).toBe("4");
    expect(form.get("created")).toBe("2026-01-02");
    expect((form.get("document") as File).name).toBe("bill.pdf");
  });

  it("lists every page of documents with the asset tag", async () => {
    const { archive } = setup((url) => {
      if (url.pathname === "/api/tags/") return json({ results: [{ id: 4 }] });
      expect(url.searchParams.get("tags__id__all")).toBe("4");
      const page = Number(url.searchParams.get("page"));
      return json({ next: page === 1 ? "next" : null, results: [{ id: page, title: `Doc ${page}`, created: "2026-01-02", content: "private" }] });
    });
    await expect(archive.list("user-token", upload.tag)).resolves.toEqual([1, 2].map((id) => ({
      id, title: `Doc ${id}`, created: "2026-01-02", url: `https://docs.example/documents/${id}/details`
    })));
  });

  it("returns no documents when the tag does not exist, without creating it", async () => {
    const { archive, request } = setup(() => json({ results: [] }));
    await expect(archive.list("user-token", upload.tag)).resolves.toEqual([]);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("distinguishes rejected sign-in from an unreachable server", async () => {
    const rejected = new PaperlessArchive(config, vi.fn(async () => json({ error: "invalid_grant" }, 400)));
    await expect(rejected.list("user-token", "tag")).rejects.toMatchObject({ reason: "denied" });
    const offline = new PaperlessArchive(config, vi.fn(async () => { throw new TypeError("fetch failed"); }));
    await expect(offline.list("user-token", "tag")).rejects.toMatchObject({ reason: "unavailable" });
    const { archive } = setup(() => json({}, 403));
    await expect(archive.upload("user-token", upload)).rejects.toMatchObject({ reason: "denied" });
  });

  it("reports only recognized pending Paperless login flows, without response data", async () => {
    const request = vi.fn(async (input: string | URL | Request) =>
      new URL(String(input)).pathname === "/application/o/token/"
        ? json({ access_token: "paperless-jwt" })
        : json({
          data: { flows: [
            { id: "verify_email", is_pending: true },
            { id: "mfa_authenticate", is_pending: false },
            { id: "secret-token", is_pending: true }
          ] },
          meta: { session_token: "secret-token" }
        }, 401)
    );
    const archive = new PaperlessArchive(config, request);
    await expect(archive.list("user-token", "tag")).rejects.toMatchObject({
      reason: "denied",
      cause: { message: "/api/auth/headless/app/v1/auth/provider/token responded with 401; pending login flows: verify_email" }
    });
  });

  it("reports when a rejected login has no usable flow details", async () => {
    const request = vi.fn(async (input: string | URL | Request) =>
      new URL(String(input)).pathname === "/application/o/token/"
        ? json({ access_token: "paperless-jwt" })
        : new Response("secret-token", { status: 401 })
    );
    const archive = new PaperlessArchive(config, request);
    await expect(archive.list("user-token", "tag")).rejects.toMatchObject({
      reason: "denied",
      cause: { message: "/api/auth/headless/app/v1/auth/provider/token responded with 401; login response could not be read as JSON" }
    });
  });

  it("does not mistake available or unknown flows for a recognized pending step", async () => {
    const request = vi.fn(async (input: string | URL | Request) =>
      new URL(String(input)).pathname === "/application/o/token/"
        ? json({ access_token: "paperless-jwt" })
        : json({ data: { flows: [{ id: "verify_email" }, { id: "unknown", is_pending: true }] } }, 401)
    );
    await expect(new PaperlessArchive(config, request).list("user-token", "tag")).rejects.toMatchObject({
      cause: { message: "/api/auth/headless/app/v1/auth/provider/token responded with 401; no recognized pending login flows" }
    });
  });
});
