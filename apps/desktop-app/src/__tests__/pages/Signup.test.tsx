import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Signup from "../../pages/Signup";

const mockSignUp = vi.fn();

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    signIn: vi.fn(),
    signOut: vi.fn(),
    signUp: mockSignUp,
    verifyOtp: vi.fn(),
    loading: false,
    session: null,
  }),
}));

describe("Signup page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders email, password, confirm password inputs and register button", () => {
    render(<Signup onSuccess={vi.fn()} onBack={vi.fn()} />);

    expect(screen.getByLabelText("邮箱")).toBeInTheDocument();
    expect(screen.getByLabelText("密码")).toBeInTheDocument();
    expect(screen.getByLabelText("确认密码")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /注册/i })).toBeInTheDocument();
  });

  it("calls signUp and onSuccess with email on valid submit", async () => {
    mockSignUp.mockResolvedValue({ error: null });
    const onSuccess = vi.fn();

    render(<Signup onSuccess={onSuccess} onBack={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("邮箱"), {
      target: { value: "new@example.com" },
    });
    fireEvent.change(screen.getByLabelText("密码"), {
      target: { value: "password123" },
    });
    fireEvent.change(screen.getByLabelText("确认密码"), {
      target: { value: "password123" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: /注册/i }).closest("form")!,
    );

    await waitFor(() =>
      expect(mockSignUp).toHaveBeenCalledWith({
        email: "new@example.com",
        password: "password123",
      }),
    );
    expect(onSuccess).toHaveBeenCalledWith("new@example.com");
  });

  it("shows server error when signUp fails", async () => {
    mockSignUp.mockResolvedValue({ error: "Email already registered" });

    render(<Signup onSuccess={vi.fn()} onBack={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("邮箱"), {
      target: { value: "existing@example.com" },
    });
    fireEvent.change(screen.getByLabelText("密码"), {
      target: { value: "password123" },
    });
    fireEvent.change(screen.getByLabelText("确认密码"), {
      target: { value: "password123" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: /注册/i }).closest("form")!,
    );

    await waitFor(() =>
      expect(
        screen.getByText("Email already registered"),
      ).toBeInTheDocument(),
    );
  });

  it("calls onBack when back button is clicked", () => {
    const onBack = vi.fn();
    render(<Signup onSuccess={vi.fn()} onBack={onBack} />);

    fireEvent.click(screen.getByRole("button", { name: /返回登录/i }));
    expect(onBack).toHaveBeenCalled();
  });
});
