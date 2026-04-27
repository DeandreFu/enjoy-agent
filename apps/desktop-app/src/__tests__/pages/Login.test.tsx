import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Login from "../../pages/Login";

const mockSignIn = vi.fn();

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    signIn: mockSignIn,
    loading: false,
    session: null,
    signOut: vi.fn(),
    signUp: vi.fn(),
    verifyOtp: vi.fn(),
  }),
}));

describe("Login page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders email, password inputs and sign-in button", () => {
    render(<Login onSuccess={vi.fn()} onSignUp={vi.fn()} />);

    expect(screen.getByLabelText("邮箱")).toBeInTheDocument();
    expect(screen.getByLabelText("密码")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /登录/i }),
    ).toBeInTheDocument();
  });

  it("calls signIn with credentials on submit", async () => {
    mockSignIn.mockResolvedValue({ error: null });
    const onSuccess = vi.fn();

    render(<Login onSuccess={onSuccess} onSignUp={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("邮箱"), {
      target: { value: "test@example.com" },
    });
    fireEvent.change(screen.getByLabelText("密码"), {
      target: { value: "secret123" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: /登录/i }).closest("form")!,
    );

    await waitFor(() =>
      expect(mockSignIn).toHaveBeenCalledWith({
        email: "test@example.com",
        password: "secret123",
      }),
    );
    expect(onSuccess).toHaveBeenCalled();
  });

  it("shows server error on auth failure", async () => {
    mockSignIn.mockResolvedValue({ error: "Invalid credentials" });

    render(<Login onSuccess={vi.fn()} onSignUp={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("邮箱"), {
      target: { value: "bad@example.com" },
    });
    fireEvent.change(screen.getByLabelText("密码"), {
      target: { value: "wrongpassword" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: /登录/i }).closest("form")!,
    );

    await waitFor(() =>
      expect(screen.getByText("Invalid credentials")).toBeInTheDocument(),
    );
  });

  it("calls onSignUp when the sign-up link is clicked", () => {
    const onSignUp = vi.fn();
    render(<Login onSuccess={vi.fn()} onSignUp={onSignUp} />);

    fireEvent.click(screen.getByRole("button", { name: /立即注册/i }));
    expect(onSignUp).toHaveBeenCalled();
  });
});

