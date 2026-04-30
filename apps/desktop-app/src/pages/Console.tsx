import { useEffect, useState, type JSX } from "react";
import { z } from "zod";
import type { ToolAuditEntry } from "@voiceagent/voice-protocol";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";

const CONVERSATION_STORAGE_KEY = "voice-session:messages";

const ConsoleMessageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  createdAt: z.number(),
});
const ConsoleMessagesSchema = z.array(ConsoleMessageSchema);
type ConsoleMessage = z.infer<typeof ConsoleMessageSchema>;

function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(timestamp));
}

function roleLabel(role: ConsoleMessage["role"]): string {
  return role === "user" ? "用户" : "助手";
}

export function Console(): JSX.Element {
  const [messages, setMessages] = useState<ConsoleMessage[]>([]);
  const [toolEntries, setToolEntries] = useState<ToolAuditEntry[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadConsoleData(): Promise<void> {
      try {
        const [storedMessages, history] = await Promise.all([
          window.electronAPI.storeGet(CONVERSATION_STORAGE_KEY),
          window.electronAPI.getToolHistory(50),
        ]);
        if (cancelled) return;

        if (storedMessages) {
          const parsed: unknown = JSON.parse(storedMessages);
          const validated = ConsoleMessagesSchema.safeParse(parsed);
          if (validated.success) {
            setMessages(
              [...validated.data].sort(
                (left, right) => left.createdAt - right.createdAt,
              ),
            );
          } else {
            setLoadError("历史消息格式无法读取。");
          }
        }
        setToolEntries(history);
      } catch {
        if (!cancelled) setLoadError("控制台数据加载失败。");
      }
    }

    void loadConsoleData();
    return () => {
      cancelled = true;
    };
  }, []);

  const latestUserMessages = messages.filter(
    (message) => message.role === "user",
  );

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto flex h-screen max-w-6xl flex-col px-6 py-5">
        <header className="flex items-center justify-between gap-4 border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-lg font-semibold">VoiceAgent Console</h1>
            <p className="mt-1 text-sm text-zinc-400">
              历史、转写复核、恢复状态与工具审计
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => window.close()}>
            关闭
          </Button>
        </header>

        {loadError && (
          <div className="mt-4 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {loadError}
          </div>
        )}

        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_340px] gap-5 py-5">
          <section className="min-h-0 rounded-md border border-zinc-800 bg-zinc-900/70">
            <div className="flex items-center justify-between px-4 py-3">
              <h2 className="text-sm font-medium">会话时间线</h2>
              <Badge variant="secondary">{messages.length} 条</Badge>
            </div>
            <Separator />
            <ScrollArea className="h-[calc(100vh-180px)] px-4 py-3">
              {messages.length === 0 ? (
                <p className="text-sm text-zinc-500">暂无历史消息。</p>
              ) : (
                <ol className="space-y-3">
                  {messages.map((message) => (
                    <li
                      key={message.id}
                      className="rounded-md border border-zinc-800 bg-zinc-950/60 px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-3 text-xs text-zinc-500">
                        <span>{roleLabel(message.role)}</span>
                        <time>{formatTime(message.createdAt)}</time>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-zinc-100">
                        {message.content}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </ScrollArea>
          </section>

          <aside className="flex min-h-0 flex-col gap-5">
            <section className="rounded-md border border-zinc-800 bg-zinc-900/70">
              <div className="px-4 py-3">
                <h2 className="text-sm font-medium">转写复核</h2>
              </div>
              <Separator />
              <div className="space-y-2 px-4 py-3">
                {latestUserMessages.slice(-4).map((message) => (
                  <details
                    key={message.id}
                    className="rounded-md border border-zinc-800 bg-zinc-950/60 px-3 py-2 text-sm"
                  >
                    <summary className="cursor-pointer text-zinc-300">
                      {formatTime(message.createdAt)}
                    </summary>
                    <p className="mt-2 leading-6 text-zinc-100">
                      {message.content}
                    </p>
                  </details>
                ))}
                {latestUserMessages.length === 0 && (
                  <p className="text-sm text-zinc-500">暂无可复核转写。</p>
                )}
              </div>
            </section>

            <section className="min-h-0 flex-1 rounded-md border border-zinc-800 bg-zinc-900/70">
              <div className="flex items-center justify-between px-4 py-3">
                <h2 className="text-sm font-medium">工具审计</h2>
                <Badge variant="outline">{toolEntries.length}</Badge>
              </div>
              <Separator />
              <ScrollArea className="h-[calc(100vh-440px)] px-4 py-3">
                {toolEntries.length === 0 ? (
                  <p className="text-sm text-zinc-500">暂无工具调用。</p>
                ) : (
                  <ol className="space-y-2">
                    {toolEntries.map((entry) => (
                      <li
                        key={entry.id}
                        className="rounded-md border border-zinc-800 bg-zinc-950/60 px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-zinc-100">
                            {entry.toolName}
                          </span>
                          <Badge variant="secondary">{entry.decision}</Badge>
                        </div>
                        <p className="mt-2 text-xs leading-5 text-zinc-400">
                          {entry.summary}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </ScrollArea>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
