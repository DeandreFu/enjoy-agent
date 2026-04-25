import { useState, useEffect } from "react";

type ToolExecution = {
  id: number;
  tool_name: string;
  params: string;
  result: string | null;
  error: string | null;
  executed_at: number;
};

export function ToolCallLog(): JSX.Element {
  const [executions, setExecutions] = useState<ToolExecution[]>([]);

  useEffect(() => {
    const load = (): void => {
      void window.electronAPI.getToolHistory(20).then((rows) => {
        setExecutions(rows as ToolExecution[]);
      });
    };
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  if (executions.length === 0) {
    return (
      <div style={{ color: "#9ca3af", fontSize: 13, padding: 16 }}>
        No tool executions yet.
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "monospace", fontSize: 12 }}>
      {executions.map((ex) => (
        <div
          key={ex.id}
          style={{
            borderBottom: "1px solid #e5e7eb",
            padding: "6px 12px",
            backgroundColor: ex.error ? "#fef2f2" : "#f9fafb",
          }}
        >
          <div
            style={{
              fontWeight: "bold",
              color: ex.error ? "#dc2626" : "#1f2937",
            }}
          >
            {ex.tool_name}
          </div>
          <div style={{ color: "#6b7280", marginTop: 2 }}>
            {new Date(ex.executed_at).toLocaleTimeString()}
          </div>
          {ex.error && (
            <div style={{ color: "#dc2626", marginTop: 2 }}>
              Error: {ex.error}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
