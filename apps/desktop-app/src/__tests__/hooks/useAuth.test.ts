import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useAuth } from "../../hooks/useAuth";
import { mockElectronAPI } from "../setup";

// Use vi.hoisted so the mock factory can reference these before they're initialized
const {
  mockSignInWithPassword,
  mockSignOut,
  mockGetSession,
  mockOnAuthStateChange,
} = vi.hoisted(() => ({
  mockSignInWithPassword: vi.fn(),
  mockSignOut: vi.fn(),
  mockGetSession: vi.fn(),
  mockOnAuthStateChange: vi.fn(),
}));

// Mock supabase module
vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: mockGetSession,
      signInWithPassword: mockSignInWithPassword,
      signOut: mockSignOut,
      onAuthStateChange: mockOnAuthStateChange,
    },
  },
}));

describe("useAuth", () => {
  const unsubscribe = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({ data: { session: null } });
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe } },
    });
  });

  it("starts with loading=true then loading=false after session resolves", async () => {
    const { result } = renderHook(() => useAuth());

    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.session).toBeNull();
  });

  it("signIn calls supabase.auth.signInWithPassword and returns no error on success", async () => {
    mockSignInWithPassword.mockResolvedValue({ error: null });

    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.loading).toBe(false));

    let response!: { error: string | null };
    await act(async () => {
      response = await result.current.signIn({
        email: "test@example.com",
        password: "secret",
      });
    });

    expect(mockSignInWithPassword).toHaveBeenCalledWith({
      email: "test@example.com",
      password: "secret",
    });
    expect(response.error).toBeNull();
  });

  it("signIn returns error message on failure", async () => {
    mockSignInWithPassword.mockResolvedValue({
      error: { message: "Invalid credentials" },
    });

    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.loading).toBe(false));

    let response!: { error: string | null };
    await act(async () => {
      response = await result.current.signIn({
        email: "bad@example.com",
        password: "wrong",
      });
    });

    expect(response.error).toBe("Invalid credentials");
  });

  it("signOut calls supabase.auth.signOut and clears token in store", async () => {
    mockSignOut.mockResolvedValue({});

    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.signOut();
    });

    expect(mockSignOut).toHaveBeenCalled();
    expect(mockElectronAPI.storeSet).toHaveBeenCalledWith("authToken", "");
  });

  it("stores token when auth state changes to signed-in session", async () => {
    let capturedCallback:
      | ((event: string, session: unknown) => void)
      | undefined;

    mockOnAuthStateChange.mockImplementation(
      (cb: (event: string, session: unknown) => void) => {
        capturedCallback = cb;
        return { data: { subscription: { unsubscribe } } };
      },
    );

    renderHook(() => useAuth());
    await waitFor(() => {
      expect(capturedCallback).toBeDefined();
    });

    act(() => {
      capturedCallback!("SIGNED_IN", { access_token: "tok-abc" });
    });

    expect(mockElectronAPI.storeSet).toHaveBeenCalledWith(
      "authToken",
      "tok-abc",
    );
  });
});
