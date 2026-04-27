## Context

The Electron desktop app (`apps/desktop-app`) is built with Vite + React 18, `vite-plugin-electron`, and currently has no CSS framework (raw inline `style={}` in components), no component library, no test runner, and no automated release pipeline. The existing renderer code is minimal (3 pages, 2 components, all with inline styles or bare HTML).

The backend services (LiveKit agent, API gateway, Supabase) are already operational. The next phase is UI development — which must produce a polished, AI-Native voice agent experience. UI UX Pro Max Skill has already been installed into the project and has generated `design-system/MASTER.md` for the AI/Chatbot Platform product category.

Constraints from `copilot-instructions.md`:

- Electron security: `nodeIntegration: false`, `contextIsolation: true` always
- `livekit-client` in renderer only
- Supabase client in renderer only
- strict TypeScript, no `any`

## Goals / Non-Goals

**Goals:**

- Add Tailwind CSS v4 to the Vite pipeline so the renderer uses utility classes
- Add shadcn-ui with a reuse-first policy (always prefer existing shadcn components over hand-rolled ones)
- Add Vitest for unit testing renderer code (components, hooks, utils) with jsdom environment
- Add Playwright + `@playwright/test` for E2E tests against the running Electron app
- Configure electron-builder with production-ready settings (real appId, update server URL, per-platform targets)
- Add `standard-version` for CHANGELOG.md generation from conventional commits
- Add GitHub Actions workflow: push to `main` runs unit tests; version tag push triggers build + E2E + GitHub Release publish
- Create `.github/instructions/desktop.instructions.md` scoped to `apps/desktop-app/**` so AI tools have accurate context (stack, design system, shadcn policy, test patterns)

**Non-Goals:**

- Implementing any feature UI screens (voice session, incoming call redesign) — that is `desktop-voice-ui` change
- Mobile app tooling — separate concern
- Auto-update server hosting — the update URL will be a placeholder for now

## Decisions

### D1: Tailwind CSS v4 (not v3)

**Decision:** Use `@tailwindcss/vite` (v4) with `@import "tailwindcss"` in `index.css`.

**Rationale:** v4 has native Vite integration via plugin (no PostCSS config needed), uses CSS variables natively (`--color-primary`, etc.), and matches shadcn-ui's current CSS variable design token approach.

**Alternative considered:** Tailwind v3 with `tailwind.config.js` + PostCSS — more stable but requires extra config files and will be deprecated soon.

### D2: shadcn-ui via CLI with reuse-first enforcement

**Decision:** Initialize shadcn-ui with `npx shadcn@latest init`, using `new-york` style, `zinc` base color. Add components as needed via `npx shadcn@latest add <component>`. Document the policy in copilot instructions: "Always use an existing shadcn component. Never hand-roll a component that shadcn provides."

**Rationale:** shadcn-ui gives us Radix UI accessibility primitives + Tailwind + copy-owned code (no external runtime dependency on shadcn). The CLI approach means each added component becomes local source in `src/components/ui/` — compatible with Electron's bundled distribution.

**Alternative considered:** Radix UI directly — more control but loses the polished Tailwind styling and requires rebuilding every component from scratch.

### D3: Vitest (not Jest) for unit tests

**Decision:** Use Vitest with jsdom environment for renderer unit tests. Co-locate tests at `src/__tests__/`.

**Rationale:** Vitest shares the same Vite config/pipeline as the renderer. No separate Babel transform needed. `vi.mock()` is idiomatic (per copilot-instructions). Electron's main process IPC is mocked via `vi.mock('electron')`.

**Alternative considered:** Jest — different transform pipeline, complex ESM support issues with Vite, not recommended for Vite projects.

### D4: Playwright for E2E (not Spectron/WebDriverIO)

**Decision:** Use `@playwright/test` with `electron` launcher for E2E tests. Tests run against the **dev server** (not packaged app) in CI, against the packaged `.AppImage` in local pre-release smoke tests.

**Rationale:** Playwright has first-class Electron support since v1.9, active maintenance, and integrates naturally with GitHub Actions.

**Alternative considered:** Spectron (deprecated), WebDriverIO — heavier setup, Spectron no longer maintained for Electron 33.

### D5: `standard-version` for changelogs

**Decision:** Use `standard-version` with `conventional-changelog-conventionalcommits` preset to generate `CHANGELOG.md` and bump `version` in `package.json`.

**Rationale:** Project already uses Conventional Commits (per copilot-instructions). `standard-version` automates the version bump + changelog in a single `pnpm run release` command.

**Alternative considered:** `semantic-release` — more powerful but heavier setup and requires NPM publish config not applicable here.

### D6: GitHub Actions workflow structure

**Decision:** Two workflows:

1. `desktop-ci.yml` — triggers on `push` to `main` and PRs targeting `main`; runs `pnpm install → lint → test:unit`
2. `desktop-release.yml` — triggers on `push` of `v*` tags; runs `test:unit → build:linux + build:mac + build:win → GitHub Release` with artifacts attached

**Rationale:** Separating CI from release keeps the CI loop fast (<3 min) while the release pipeline runs full cross-platform builds only when a version tag is pushed.

### D7: AI context file scoped to desktop

**Decision:** Create `.github/instructions/desktop.instructions.md` with YAML frontmatter `applyTo: "apps/desktop-app/**"`.

Content includes:

- Stack: Electron 33, React 18, Tailwind v4, shadcn-ui (new-york), Vitest, Playwright
- shadcn reuse policy: always check `src/components/ui/` first
- Reference to `design-system/MASTER.md` for colors, fonts, spacing
- Test patterns: test files in `src/__tests__/`, `describe` + `it`, `vi.mock`
- IPC security: never expose ipcRenderer directly, always use `window.electronAPI`

**Rationale:** Copilot and other AI tools auto-apply instructions matching the glob pattern. This ensures AI-generated code in the desktop app automatically follows the established conventions without manual re-instruction.

## Risks / Trade-offs

| Risk                                                                 | Mitigation                                                                                                                                   |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Tailwind v4 is newer with fewer community examples                   | Lock to specific v4 minor version; shadcn-ui's own v4 support is well-documented                                                             |
| shadcn-ui components may not cover all voice UI needs                | Policy is "reuse first, compose second, custom-build last" — custom components allowed for domain-specific UX (VoiceOrb, WaveformVisualizer) |
| Playwright E2E tests in CI need a display (Linux headless)           | Use `xvfb-run` in GitHub Actions or `--headed=false` flag; Playwright handles headless Electron natively                                     |
| `standard-version` requires maintainer discipline on commit messages | Enforced via `commitlint` (added to husky pre-commit); lint errors block the commit                                                          |
| Cross-platform builds (macOS on Linux CI)                            | Use `electron-builder`'s `--linux` flag only in CI; macOS builds run on `macos-latest` GitHub runner                                         |

## Migration Plan

1. Install Tailwind + shadcn-ui deps, run `shadcn init` → **no existing UI breaks** (existing inline-style components still render; Tailwind classes are additive)
2. Add Vitest config + empty test scaffold → green baseline (0 tests run, 0 failures)
3. Add Playwright config + smoke test (app opens, title visible)
4. Update `package.json` scripts: new commands alongside existing `dev`/`build`
5. Add electron-builder production config → existing `build` script still works
6. Add GitHub Actions workflows (no current CI to migrate)
7. Create `.github/instructions/desktop.instructions.md` → immediate AI context improvement

**Rollback:** All changes are additive. Removing Tailwind means deleting the plugin from `vite.config.ts` and the `@import "tailwindcss"` line — no structural changes to existing code.

## Open Questions

- Auto-update server URL: placeholder `https://releases.voiceagent.app` — real URL to be set before first production release
- Code signing certificates: required for macOS notarization and Windows Authenticode — out of scope for this change, handled separately
