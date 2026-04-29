import type {
  ToolAuditEntry,
  ToolConfirmationRequest,
} from "@voiceagent/voice-protocol";

export type ToolRiskLevel = ToolAuditEntry["riskLevel"];
export type ToolConsentRequirement = "none" | "confirm";
export type ToolAuditMode = ToolAuditEntry["auditMode"];

export type DesktopToolPolicy = {
  toolName: string;
  riskLevel: ToolRiskLevel;
  consent: ToolConsentRequirement;
  outputBudget: {
    speechChars: number;
    fullResultChars: number;
  };
  auditMode: ToolAuditMode;
  confirmationReason: string;
};

export const DESKTOP_TOOL_POLICIES = {
  read_file: {
    toolName: "read_file",
    riskLevel: "medium",
    consent: "none",
    outputBudget: { speechChars: 240, fullResultChars: 8_000 },
    auditMode: "summary",
    confirmationReason: "Reads a workspace file and returns bounded content.",
  },
  list_files: {
    toolName: "list_files",
    riskLevel: "low",
    consent: "none",
    outputBudget: { speechChars: 180, fullResultChars: 4_000 },
    auditMode: "summary",
    confirmationReason: "Lists file names in a workspace directory.",
  },
  search_workspace: {
    toolName: "search_workspace",
    riskLevel: "medium",
    consent: "none",
    outputBudget: { speechChars: 240, fullResultChars: 8_000 },
    auditMode: "summary",
    confirmationReason: "Searches text inside workspace files.",
  },
  run_llm_on_file: {
    toolName: "run_llm_on_file",
    riskLevel: "high",
    consent: "confirm",
    outputBudget: { speechChars: 240, fullResultChars: 6_000 },
    auditMode: "summary",
    confirmationReason:
      "This can send local file context into an LLM analysis workflow.",
  },
  write_file: {
    toolName: "write_file",
    riskLevel: "high",
    consent: "confirm",
    outputBudget: { speechChars: 160, fullResultChars: 2_000 },
    auditMode: "metadata",
    confirmationReason: "Writes content to a workspace file.",
  },
  delete_file: {
    toolName: "delete_file",
    riskLevel: "high",
    consent: "confirm",
    outputBudget: { speechChars: 160, fullResultChars: 2_000 },
    auditMode: "metadata",
    confirmationReason: "Deletes a workspace file.",
  },
  create_directory: {
    toolName: "create_directory",
    riskLevel: "high",
    consent: "confirm",
    outputBudget: { speechChars: 160, fullResultChars: 2_000 },
    auditMode: "metadata",
    confirmationReason: "Creates a directory in the workspace.",
  },
  run_command: {
    toolName: "run_command",
    riskLevel: "high",
    consent: "confirm",
    outputBudget: { speechChars: 200, fullResultChars: 4_000 },
    auditMode: "summary",
    confirmationReason:
      "Runs a local command and may read or modify machine state.",
  },
} satisfies Record<string, DesktopToolPolicy>;

export function getDesktopToolPolicy(toolName: string): DesktopToolPolicy {
  const policies: Record<string, DesktopToolPolicy> = DESKTOP_TOOL_POLICIES;
  const policy = policies[toolName];
  if (!policy) {
    throw new Error(`No desktop tool policy registered for ${toolName}`);
  }
  return policy;
}

export function listDesktopToolPolicies(): DesktopToolPolicy[] {
  return Object.values(DESKTOP_TOOL_POLICIES);
}

export function createConfirmationRequest(input: {
  id: string;
  policy: DesktopToolPolicy;
  paramsPreview: string;
  createdAt: number;
  expiresAt: number;
}): ToolConfirmationRequest {
  return {
    id: input.id,
    toolName: input.policy.toolName,
    riskLevel: input.policy.riskLevel,
    reason: input.policy.confirmationReason,
    paramsPreview: input.paramsPreview,
    createdAt: input.createdAt,
    expiresAt: input.expiresAt,
  };
}
