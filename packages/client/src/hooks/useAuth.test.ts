import { act, renderHook, waitFor } from "@testing-library/react";
import { User } from "oidc-client-ts";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUser, signinRedirect, signinSilent } = vi.hoisted(() => ({
  getUser: vi.fn(),
  signinRedirect: vi.fn(),
  signinSilent: vi.fn()
}));

vi.mock("../auth/auth", () => ({
  userManager: {
    getUser,
    events: {
      addUserLoaded: vi.fn(() => vi.fn()),
      addUserUnloaded: vi.fn(() => vi.fn())
    },
    signinRedirect,
    signinSilent,
    signoutRedirect: vi.fn()
  }
}));

import { useAuth } from "./useAuth";

describe("useAuth", () => {
  beforeEach(() => {
    getUser.mockReset().mockResolvedValue(null);
    signinRedirect.mockReset();
    signinSilent.mockReset();
  });

  function makeUser(expiresIn: number) {
    return new User({
      access_token: "access-token",
      token_type: "Bearer",
      profile: { sub: "user", iss: "issuer", aud: "client", exp: 0, iat: 0 },
      expires_at: Math.floor(Date.now() / 1000) + expiresIn
    });
  }

  it("uses a valid stored session without renewing it", async () => {
    const stored = makeUser(3600);
    getUser.mockResolvedValue(stored);
    const { result } = renderHook(() => useAuth());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBe(stored);
    expect(signinSilent).not.toHaveBeenCalled();
  });

  it("renews an expired stored session before finishing loading", async () => {
    const renewed = makeUser(3600);
    getUser.mockResolvedValue(makeUser(-60));
    let finishRenewal!: (user: User) => void;
    signinSilent.mockReturnValue(new Promise<User>((resolve) => { finishRenewal = resolve; }));
    const { result } = renderHook(() => useAuth());

    await waitFor(() => expect(signinSilent).toHaveBeenCalledOnce());
    expect(result.current.loading).toBe(true);
    await act(async () => finishRenewal(renewed));
    expect(result.current.loading).toBe(false);
    expect(result.current.user).toBe(renewed);
  });

  it("reports a failed session renewal and allows login", async () => {
    getUser.mockResolvedValue(makeUser(-60));
    signinSilent.mockRejectedValue(new Error("renewal failed"));
    const { result } = renderHook(() => useAuth());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeNull();
    expect(result.current.loginError).toContain("Please log in again");
    await act(async () => result.current.login());
    expect(signinRedirect).toHaveBeenCalledOnce();
    expect(result.current.loginError).toBeNull();
  });

  it("does not start renewal after unmounting", async () => {
    let finishLoading!: (user: User) => void;
    getUser.mockReturnValue(new Promise<User>((resolve) => { finishLoading = resolve; }));
    const { unmount } = renderHook(() => useAuth());

    unmount();
    await act(async () => finishLoading(makeUser(-60)));
    expect(signinSilent).not.toHaveBeenCalled();
  });

  it("reports when the identity provider cannot be reached", async () => {
    signinRedirect.mockRejectedValue(new TypeError("Failed to fetch"));
    const { result } = renderHook(() => useAuth());

    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => result.current.login());

    expect(result.current.loginError).toContain("Could not reach the identity provider");
  });

  it("preserves a bill detail URL when starting login", async () => {
    window.history.replaceState({}, "", "/utility-bills/7/2025");
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => result.current.login());
    expect(signinRedirect).toHaveBeenCalledWith({ state: { returnTo: "/utility-bills/7/2025" } });
    window.history.replaceState({}, "", "/");
  });

  it("preserves an asset detail URL when starting login", async () => {
    window.history.replaceState({}, "", "/assets/7");
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => result.current.login());
    expect(signinRedirect).toHaveBeenCalledWith({ state: { returnTo: "/assets/7" } });
    window.history.replaceState({}, "", "/");
  });
});
