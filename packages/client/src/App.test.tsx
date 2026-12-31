import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { callback } = vi.hoisted(() => ({ callback: vi.fn() }));
vi.mock("./auth/auth", () => ({ userManager: { signinRedirectCallback: callback } }));
vi.mock("./hooks/useAuth", () => ({
  useAuth: () => ({ user: null, loading: false, login: vi.fn(), logout: vi.fn(), loginError: null })
}));
vi.mock("./hooks/useAuthenticatedUser", () => ({
  useAuthenticatedUser: () => ({ data: undefined, isLoading: false, isError: false })
}));
vi.mock("./components/AuthPage", () => ({ AuthPage: () => null }));

import App from "./App";

afterEach(() => {
  cleanup();
  callback.mockReset();
  window.history.replaceState({}, "", "/");
});

describe("OIDC callback", () => {
  it.each([
    [{ returnTo: "/utility-bills/7/2025" }, "/utility-bills/7/2025"],
    [{ returnTo: "/assets/7" }, "/assets/7"],
    [{ returnTo: "/assets/new" }, "/assets/new"],
    [{ returnTo: "/assets/2147483648" }, "/"],
    [{ returnTo: "//example.com" }, "/"],
    [{ returnTo: "/utility-bills/7/1800" }, "/"],
    [undefined, "/"]
  ])("returns only to valid bill routes", async (state, expected) => {
    window.history.replaceState({}, "", "/callback?code=example");
    callback.mockResolvedValue({ state });
    render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe(expected));
  });
});
