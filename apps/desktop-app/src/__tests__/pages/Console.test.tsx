import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, beforeEach } from "vitest";
import { Console } from "../../pages/Console";
import { mockElectronAPI } from "../setupTests";

describe("Console", () => {
  beforeEach(() => {
    mockElectronAPI.storeGet.mockResolvedValue(null);
    mockElectronAPI.getToolHistory.mockResolvedValue([]);
  });

  it("renders persisted conversation messages from voice-session:messages", async () => {
    mockElectronAPI.storeGet.mockResolvedValue(
      JSON.stringify([
        {
          id: "user-1",
          role: "user",
          content: "帮我查询桌面上有哪些文件",
          createdAt: 1777516200000,
        },
        {
          id: "assistant-1",
          role: "assistant",
          content: "桌面共有十四个项目。",
          createdAt: 1777516201000,
        },
      ]),
    );
    mockElectronAPI.getToolHistory.mockResolvedValue([
      {
        id: 1,
        toolName: "list_files",
        riskLevel: "low",
        decision: "allowed",
        auditMode: "summary",
        summary: "Listed 14 entries in Desktop.",
        params: '{"directory":"Desktop"}',
        result: "Listed 14 entries in Desktop.",
        error: null,
        timestamp: 1777516200500,
        durationMs: 12,
        truncated: false,
      },
    ]);

    render(<Console />);

    await waitFor(() => {
      expect(mockElectronAPI.storeGet).toHaveBeenCalledWith(
        "voice-session:messages",
      );
    });

    expect(await screen.findAllByText("帮我查询桌面上有哪些文件")).toHaveLength(
      2,
    );
    expect(screen.getByText("桌面共有十四个项目。")).toBeInTheDocument();
    expect(screen.getByText("list_files")).toBeInTheDocument();
    expect(
      screen.getByText("Listed 14 entries in Desktop."),
    ).toBeInTheDocument();
  });
});
