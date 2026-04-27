import type { JSX } from "react";
import { AlertTriangle, RefreshCw, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

type EnvVar = {
  name: string;
  description: string;
  example: string;
  missing: boolean;
};

const ENV_FILE_PATH = "apps/desktop-app/.env";

function isPlaceholder(value: string): boolean {
  return (
    value.includes("your.domain.com") ||
    value.includes("your-supabase-internal-ip") ||
    value === "placeholder"
  );
}

const ENV_VARS: EnvVar[] = [
  {
    name: "VITE_SUPABASE_URL",
    description: "Supabase 实例地址",
    example: "https://supabase.example.com",
    missing:
      !import.meta.env["VITE_SUPABASE_URL"] ||
      isPlaceholder(import.meta.env["VITE_SUPABASE_URL"] as string),
  },
  {
    name: "VITE_SUPABASE_ANON_KEY",
    description: "Supabase 匿名 Key（Supabase Studio → Settings → API）",
    example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    missing: !(import.meta.env["VITE_SUPABASE_ANON_KEY"] as string | undefined),
  },
  {
    name: "VITE_API_BASE_URL",
    description: "API Gateway 地址",
    example: "https://api.example.com",
    missing:
      !import.meta.env["VITE_API_BASE_URL"] ||
      isPlaceholder(import.meta.env["VITE_API_BASE_URL"] as string),
  },
  {
    name: "VITE_LIVEKIT_URL",
    description: "LiveKit 服务器 WebSocket 地址",
    example: "wss://livekit.example.com",
    missing:
      !import.meta.env["VITE_LIVEKIT_URL"] ||
      isPlaceholder(import.meta.env["VITE_LIVEKIT_URL"] as string),
  },
];

export function ConfigGuide(): JSX.Element {
  const missingVars = ENV_VARS.filter((v) => v.missing);

  return (
    <div className="h-screen bg-background text-foreground flex items-center justify-center p-6">
      <div className="w-full max-w-2xl space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
            <Settings className="h-6 w-6 text-amber-400" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-foreground">
              VoiceAgent 需要配置
            </h1>
            <p className="text-sm text-muted-foreground">
              检测到 {missingVars.length} 个环境变量未配置，应用无法正常启动
            </p>
          </div>
        </div>

        <Separator />

        {/* Instructions */}
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            请编辑以下文件并填入正确的值，然后重启应用：
          </p>
          <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-zinc-800/60 border border-zinc-700/50 font-mono text-sm text-indigo-300">
            {ENV_FILE_PATH}
          </div>
        </div>

        {/* Env vars status list */}
        <div className="space-y-3">
          {ENV_VARS.map((v) => (
            <div
              key={v.name}
              className={`rounded-lg border px-4 py-3 space-y-1 ${
                v.missing
                  ? "border-amber-500/30 bg-amber-500/5"
                  : "border-zinc-700/40 bg-zinc-800/30 opacity-60"
              }`}
            >
              <div className="flex items-center gap-2">
                <code className="text-sm font-mono font-semibold text-foreground">
                  {v.name}
                </code>
                {v.missing ? (
                  <Badge
                    variant="destructive"
                    className="text-xs gap-1 px-1.5"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    未设置
                  </Badge>
                ) : (
                  <Badge className="text-xs bg-green-600/20 text-green-400 border border-green-600/30 hover:bg-green-600/20">
                    ✓ 已配置
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{v.description}</p>
              <code className="block text-xs text-zinc-500 font-mono truncate">
                例：{v.example}
              </code>
            </div>
          ))}
        </div>

        <Separator />

        {/* Reload */}
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            配置完成后重启 Electron，或点击重新加载渲染进程
          </p>
          <Button
            variant="outline"
            size="sm"
            className="gap-2 shrink-0"
            onClick={() => window.location.reload()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重新加载
          </Button>
        </div>
      </div>
    </div>
  );
}
