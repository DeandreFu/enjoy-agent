import { useEffect, useState, type JSX } from "react";

type ToastPayload = {
  title: string;
  detail?: string;
};

export function Toast(): JSX.Element {
  const [payload, setPayload] = useState<ToastPayload | null>(null);

  useEffect(() => {
    let cancelled = false;
    void window.toastAPI.getPayload().then((nextPayload) => {
      if (!cancelled) setPayload(nextPayload);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void window.toastAPI.dismiss({ openConsole: false });
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  const handleClick = (): void => {
    void window.toastAPI.dismiss({ openConsole: true });
  };

  return (
    <button
      type="button"
      aria-label="打开控制台"
      onClick={handleClick}
      className="flex h-screen w-screen items-center gap-3 overflow-hidden rounded-md border border-zinc-700/70 bg-zinc-950/95 px-4 text-left text-zinc-100 shadow-2xl outline-none transition-colors hover:bg-zinc-900"
    >
      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--orb-task)] shadow-[0_0_18px_color-mix(in_oklab,var(--orb-task)_70%,transparent)]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {payload?.title ?? "任务完成"}
        </span>
        {payload?.detail && (
          <span className="mt-0.5 block truncate text-xs text-zinc-400">
            {payload.detail}
          </span>
        )}
      </span>
    </button>
  );
}
