import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import VerifyOtp from "../../pages/VerifyOtp";

const mockVerifyOtp = vi.fn();

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    signIn: vi.fn(),
    signOut: vi.fn(),
    signUp: vi.fn(),
    verifyOtp: mockVerifyOtp,
    loading: false,
    session: null,
  }),
}));

describe("VerifyOtp page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the email, OTP input and verify button", () => {
    render(
      <VerifyOtp
        email="user@example.com"
        onSuccess={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByText("user@example.com")).toBeInTheDocument();
    expect(screen.getByLabelText("验证码")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /验证/i })).toBeInTheDocument();
  });

  it("calls verifyOtp with email and token on submit", async () => {
    mockVerifyOtp.mockResolvedValue({ error: null });
    const onSuccess = vi.fn();

    render(
      <VerifyOtp
        email="user@example.com"
        onSuccess={onSuccess}
        onBack={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("验证码"), {
      target: { value: "123456" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: /验证/i }).closest("form")!,
    );

    await waitFor(() =>
      expect(mockVerifyOtp).toHaveBeenCalledWith({
        email: "user@example.com",
        token: "123456",
      }),
    );
    expect(onSuccess).toHaveBeenCalled();
  });

  it("shows server error when verification fails", async () => {
    mockVerifyOtp.mockResolvedValue({ error: "Invalid OTP" });

    render(
      <VerifyOtp
        email="user@example.com"
        onSuccess={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("验证码"), {
      target: { value: "000000" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: /验证/i }).closest("form")!,
    );

    await waitFor(() =>
      expect(screen.getByText("Invalid OTP")).toBeInTheDocument(),
    );
  });

  it("calls onBack when back button is clicked", () => {
    const onBack = vi.fn();
    render(
      <VerifyOtp
        email="user@example.com"
        onSuccess={vi.fn()}
        onBack={onBack}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /返回注册/i }));
    expect(onBack).toHaveBeenCalled();
  });
});
