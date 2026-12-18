import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { signinRedirect } = vi.hoisted(() => ({ signinRedirect: vi.fn() }));

vi.mock("../auth/auth", () => ({
  userManager: {
    getUser: vi.fn().mockResolvedValue(null),
    events: {
      addUserLoaded: vi.fn(() => vi.fn()),
      addUserUnloaded: vi.fn(() => vi.fn())
    },
    signinRedirect,
    signoutRedirect: vi.fn()
  }
}));

import { useAuth } from "./useAuth";

describe("useAuth", () => {
  beforeEach(() => {
    signinRedirect.mockReset();
  });

  it("reports when the identity provider cannot be reached", async () => {
    signinRedirect.mockRejectedValue(new TypeError("Failed to fetch"));
    const { result } = renderHook(() => useAuth());

    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => result.current.login());

    expect(result.current.loginError).toContain("Could not reach the identity provider");
  });
});
