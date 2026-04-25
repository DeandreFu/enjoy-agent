export type DesktopTool =
  | "desktop_read_file"
  | "desktop_list_files"
  | "desktop_search_workspace"
  | "desktop_run_llm_on_file";

export type DesktopToolManifest = {
  name: DesktopTool;
  description: string;
  requiresConfirmation: boolean;
};

export type ToolResult<T = unknown> = {
  success: boolean;
  data?: T;
  error?: string;
};
