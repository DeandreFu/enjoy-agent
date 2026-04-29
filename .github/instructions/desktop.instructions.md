---
applyTo: "apps/desktop-app/**"
---

# Desktop App — AI Coding Instructions

## Tech Stack

- **Runtime**: Electron 33 (main process) + React 18 + Vite (renderer process)
- **Language**: TypeScript strict (no `any`, no `as unknown as X`)
- **CSS**: Tailwind CSS v4 (`@tailwindcss/vite` plugin) — utility classes only
- **Component Library**: shadcn-ui (`new-york` style, `zinc` base, CSS variables)
- **State**: Zustand + React `useState` for local UI state
- **Data Fetching**: `@tanstack/react-query` for async server state
- **Validation**: `zod` only — no manual type guards on external data
- **Unit Tests**: Vitest + jsdom (`src/__tests__/**/*.test.{ts,tsx}`)
- **E2E Tests**: Playwright (`src/e2e/**/*.spec.ts`)
- **Packaging**: electron-builder (`pnpm build:local` for local, `pnpm release` for tagged release)

## Design System

**Reference**: `design-system/MASTER.md` (Source of Truth; mirrors `design-system/voiceagent/MASTER.md`)
**Per-page overrides**: `design-system/voiceagent/pages/[page-name].md` (if exists, takes priority)

When building any UI, read `design-system/voiceagent/MASTER.md` first and apply:

- **Colors**: Primary `#7C3AED`, Secondary `#A78BFA`, CTA/Accent `#06B6D4`, Background `#FAF5FF`, Text `#1E1B4B`
- **Typography**: Inter for all text (heading + body)
- **Style**: AI-Native UI — minimal chrome, streaming/pulse animations, smooth reveals
- **Key Effects**: Typing indicators (3-dot pulse), streaming text animations, pulse animations
- **Anti-patterns**: No heavy chrome, no slow response feedback, no emojis as icons (use Lucide SVG)

Map design tokens to shadcn CSS variables in `index.css`:

```css
--primary: 263 70% 50%; /* #7C3AED */
--secondary: 258 82% 74%; /* #A78BFA */
--accent: 189 94% 43%; /* #06B6D4 */
--background: 270 100% 98%; /* #FAF5FF */
--foreground: 244 68% 20%; /* #1E1B4B */
```

## shadcn-ui Reuse Policy — CRITICAL

**ALWAYS** check `src/components/ui/` before writing any UI component.
If a shadcn-ui component exists that covers the need, use it — do NOT hand-roll it.

Pre-installed components: `Button`, `Badge`, `Card`, `CardHeader`, `CardContent`, `CardFooter`,
`Dialog`, `DropdownMenu`, `Input`, `Label`, `Separator`, `Sheet`, `Skeleton`, `Tooltip`, `Avatar`, `ScrollArea`

**Only build custom components for domain-specific UI with no shadcn equivalent:**

- `VoiceOrb` — animated SVG pulse ring for voice activity
- `WaveformVisualizer` — audio waveform bars

```tsx
// ✅ CORRECT — use shadcn
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

// ❌ WRONG — never hand-roll what shadcn provides
<button className="bg-blue-500 px-4 py-2">Click</button>;
```

## Electron IPC Security Policy — CRITICAL

**NEVER** expose `ipcRenderer` directly to the renderer. All main↔renderer communication
goes exclusively through `window.electronAPI` (the contextBridge surface).

```ts
// ✅ CORRECT — use window.electronAPI
await window.electronAPI.getDeviceId();
window.electronAPI.storeSet("authToken", token);

// ❌ WRONG — never in renderer code
import { ipcRenderer } from "electron";
```

Adding new IPC channels:

1. Add handler in `electron/main/ipc.ts`
2. Expose typed wrapper in `electron/preload.ts` via `contextBridge.exposeInMainWorld`
3. Declare type in `src/electron-api.d.ts`

## File Layout

```
apps/desktop-app/
├── electron/
│   ├── main.ts                 # Entry point (main process)
│   ├── main/
│   │   ├── ipc.ts              # All IPC handlers
│   │   ├── livekit.manager.ts  # LiveKit (server SDK, main only)
│   │   └── bridge.handler.ts   # Bridge call routing
│   └── preload.ts              # contextBridge surface
├── src/
│   ├── main.tsx                # Renderer entry
│   ├── App.tsx                 # Page state machine
│   ├── lib/
│   │   └── supabase.ts         # Supabase singleton (renderer only)
│   ├── hooks/                  # Custom React hooks
│   ├── pages/                  # Page-level components
│   ├── components/
│   │   ├── ui/                 # shadcn-ui components (auto-generated, do not edit)
│   │   └── VoiceOrb.tsx        # Custom domain component
│   └── __tests__/              # Vitest unit tests (mirror src/ structure)
│       ├── hooks/
│       └── pages/
├── src/e2e/                    # Playwright E2E tests
├── vitest.config.ts
├── playwright.config.ts
└── electron-builder.json5
```

## Testing Patterns

```ts
// Unit test template (src/__tests__/hooks/useMyHook.test.ts)
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useMyHook } from "../../hooks/useMyHook";

vi.mock("electron", () => ({
  ipcRenderer: { invoke: vi.fn(), on: vi.fn(), send: vi.fn() },
}));

describe("useMyHook", () => {
  it("should ...", async () => {
    const { result } = renderHook(() => useMyHook());
    // assert...
  });
});
```

Every exported function/hook/component **must** have at least one test.
Write the test file **before** implementing the module.

## Key Constraints Summary

| Concern                 | Rule                                                                             |
| ----------------------- | -------------------------------------------------------------------------------- |
| `nodeIntegration`       | Always `false`                                                                   |
| `contextIsolation`      | Always `true`                                                                    |
| `livekit-client`        | Renderer only                                                                    |
| `livekit-server-sdk`    | Main process only                                                                |
| `@supabase/supabase-js` | Renderer only, never in main                                                     |
| Page navigation         | `useState<Page>` in App.tsx — no React Router                                    |
| CSS                     | Tailwind v4 utility classes only, no inline `style={}` except for dynamic values |
| TypeScript              | `strict: true`, no `any`, no `as unknown as X`                                   |
| External data           | Validate with `zod` schemas only                                                 |
| Imports                 | No barrel `index.ts` re-exports — direct named imports only                      |
