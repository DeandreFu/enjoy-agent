import { describe, expect, it } from "vitest";
import {
  createConfirmationRequest,
  getDesktopToolPolicy,
  listDesktopToolPolicies,
} from "../tool.policy.js";

const EXECUTOR_TOOL_NAMES = [
  "read_file",
  "list_files",
  "search_workspace",
  "run_llm_on_file",
  "write_file",
  "delete_file",
  "create_directory",
  "run_command",
];

describe("desktop tool policies", () => {
  it("registers a policy for every existing desktop tool", () => {
    const policies = listDesktopToolPolicies();

    expect(policies.map((policy) => policy.toolName).sort()).toEqual(
      [...EXECUTOR_TOOL_NAMES].sort(),
    );
  });

  it("rejects tools without policy entries", () => {
    expect(() => getDesktopToolPolicy("unknown_tool")).toThrow(
      "No desktop tool policy registered for unknown_tool",
    );
  });

  it("builds confirmation requests from policy metadata", () => {
    const policy = getDesktopToolPolicy("run_llm_on_file");

    expect(
      createConfirmationRequest({
        id: "confirm-1",
        policy,
        paramsPreview: '{"path":"README.md"}',
        createdAt: 1777359234000,
        expiresAt: 1777359264000,
      }),
    ).toMatchObject({
      id: "confirm-1",
      toolName: "run_llm_on_file",
      riskLevel: "high",
      paramsPreview: '{"path":"README.md"}',
    });
  });
});
