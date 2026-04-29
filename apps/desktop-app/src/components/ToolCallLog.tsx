import { useState, useEffect } from "react";
import type { ToolAuditEntry } from "@voiceagent/voice-protocol";

export function ToolCallLog(): JSX.Element {
  const [executions, setExecutions] = useState<ToolAuditEntry[]>([]);

  useEffect(() => {
    const load = (): void => {
      void window.electronAPI.getToolHistory(20).then((rows) => {
        setExecutions(rows);
      });
    };
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  if (executions.length === 0) {
    return (
      <div className="p-4 text-sm text-muted-foreground">
        No tool executions yet.
      </div>
    );
  }

  return (
    <div className="font-mono text-xs">
      {executions.map((ex) => (
        <div
          key={ex.id ?? `${ex.toolName}-${ex.timestamp}`}
          className="border-b border-border px-3 py-2"
        >
          <div
            className={
              ex.error
                ? "font-bold text-destructive"
                : "font-bold text-foreground"
            }
          >
            {ex.toolName} · {ex.decision}
          </div>
          <div className="mt-0.5 text-muted-foreground">
            {new Date(ex.timestamp).toLocaleTimeString()}
          </div>
          {ex.error && (
            <div className="mt-0.5 text-destructive">Error: {ex.error}</div>
          )}
        </div>
      ))}
    </div>
  );
}
