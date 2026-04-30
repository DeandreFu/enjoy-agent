import {
  act,
  render,
  screen,
  waitFor,
  fireEvent,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Toast } from "../../pages/Toast";

const toastAPI = {
  getPayload: vi.fn(),
  dismiss: vi.fn(),
};

describe("Toast", () => {
  beforeEach(() => {
    vi.useRealTimers();
    toastAPI.getPayload.mockResolvedValue({
      title: "桌面查询完成",
      detail: "已查到十四个项目。",
    });
    toastAPI.dismiss.mockResolvedValue(undefined);
    Object.defineProperty(window, "toastAPI", {
      value: toastAPI,
      writable: true,
      configurable: true,
    });
  });

  it("renders the toast payload and opens console on click", async () => {
    render(<Toast />);

    expect(await screen.findByText("桌面查询完成")).toBeInTheDocument();
    expect(screen.getByText("已查到十四个项目。")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "打开控制台" }));

    await waitFor(() => {
      expect(toastAPI.dismiss).toHaveBeenCalledWith({ openConsole: true });
    });
  });

  it("auto-dismisses after 2500ms", async () => {
    vi.useFakeTimers();
    render(<Toast />);

    await act(async () => undefined);
    expect(screen.getByText("桌面查询完成")).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });

    expect(toastAPI.dismiss).toHaveBeenCalledWith({ openConsole: false });
  });
});
