## 1. Design System

- [ ] 1.1 Run `uipro init --ai copilot` to install ui-ux-pro-max skill for Copilot (already done, verify `.github/prompts/ui-ux-pro-max/` exists)
- [ ] 1.2 Generate `design-system/MASTER.md` via `python3 .github/prompts/ui-ux-pro-max/scripts/search.py "voice AI chatbot assistant app" --design-system -p "VoiceAgent" --persist` and commit the file
- [ ] 1.3 Create `.github/instructions/desktop.instructions.md` with `applyTo: "apps/desktop-app/**"` containing the tech stack, shadcn reuse policy, design system reference, IPC security policy, and test patterns

## 2. Tailwind CSS v4

- [ ] 2.1 Add `@tailwindcss/vite` and `tailwindcss` to `apps/desktop-app` devDependencies
- [ ] 2.2 Add `@tailwindcss/vite` plugin to `apps/desktop-app/vite.config.ts`
- [ ] 2.3 Replace the content of `apps/desktop-app/src/index.css` with `@import "tailwindcss";` plus CSS variable definitions for design-system color tokens
- [ ] 2.4 Verify HMR works: run `pnpm --filter @voiceagent/desktop dev` and confirm Tailwind classes render

## 3. shadcn-ui Setup

- [ ] 3.1 Run `npx shadcn@latest init` inside `apps/desktop-app/` — style: `new-york`, base color: `zinc`, CSS variables: yes, `src/components/ui/` as component dir
- [ ] 3.2 Configure `components.json` path alias `@` → `./src`
- [ ] 3.3 Install core components: `npx shadcn@latest add button badge card dialog dropdown-menu input label separator sheet skeleton tooltip avatar`
- [ ] 3.4 Verify all installed components compile: run `pnpm --filter @voiceagent/desktop build` (renderer only, skip electron-builder) and confirm zero TypeScript errors

## 4. Vitest Unit Testing

- [ ] 4.1 Add `vitest`, `@vitest/coverage-v8`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom` to devDependencies
- [ ] 4.2 Create `apps/desktop-app/vitest.config.ts` with jsdom environment, path aliases, and `src/__tests__/**/*.test.{ts,tsx}` include pattern
- [ ] 4.3 Add `setupTests.ts` with `@testing-library/jest-dom` matchers import
- [ ] 4.4 Add `vi.mock('electron', ...)` helper in test setup that mocks `ipcRenderer` and `contextBridge`
- [ ] 4.5 Write baseline test `src/__tests__/hooks/useBridgeIncoming.test.ts` covering the hook's state transitions
- [ ] 4.6 Write baseline test `src/__tests__/pages/Dashboard.test.tsx` verifying the component renders
- [ ] 4.7 Add scripts to `package.json`: `"test:unit"`, `"test:unit:watch"`, `"test:unit:coverage"`
- [ ] 4.8 Run `pnpm --filter @voiceagent/desktop test:unit` — all tests pass, zero failures

## 5. Playwright E2E Testing

- [ ] 5.1 Add `@playwright/test` and `electron` (playwright electron) to devDependencies
- [ ] 5.2 Create `apps/desktop-app/playwright.config.ts` pointing to `src/e2e/` test directory
- [ ] 5.3 Write smoke test `src/e2e/smoke.spec.ts` that launches the Electron app and asserts the window title contains "VoiceAgent"
- [ ] 5.4 Add script `"test:e2e"` to `package.json`
- [ ] 5.5 Verify locally: `pnpm --filter @voiceagent/desktop test:e2e` passes

## 6. Dev Lifecycle Tooling

- [ ] 6.1 Add `standard-version` and `conventional-changelog-conventionalcommits` to devDependencies
- [ ] 6.2 Create `apps/desktop-app/.versionrc.json` with preset `conventionalcommits`, changelog path, and tag prefix `desktop-v`
- [ ] 6.3 Update `electron-builder.json5`: set `appId: "app.voiceagent.desktop"`, `productName: "VoiceAgent"`, add `publish` with `github` provider, confirm Linux/macOS/Win targets
- [ ] 6.4 Add all lifecycle scripts to `package.json`: `build:linux`, `build:mac`, `build:win`, `build:local`, `preview`, `release`, `release:dry`
- [ ] 6.5 Verify `pnpm --filter @voiceagent/desktop build:local` produces a distributable in `release/<version>/`

## 7. GitHub Actions CI/CD

- [ ] 7.1 Create `.github/workflows/desktop-ci.yml` — triggers on push to `main` and PRs; runs install → lint → `test:unit` on `ubuntu-latest`
- [ ] 7.2 Configure pnpm store caching in `desktop-ci.yml` keyed on `pnpm-lock.yaml` hash
- [ ] 7.3 Create `.github/workflows/desktop-release.yml` — triggers on `v*` tags; runs unit tests, then parallel builds on ubuntu/macos/windows runners, then creates GitHub Release with artifacts
- [ ] 7.4 Add `GH_TOKEN` secret documentation to `README.md` (required for release workflow)
- [ ] 7.5 Validate workflow YAML syntax with `actionlint` or push to a test branch to confirm Actions parses correctly

## 8. Final Validation

- [ ] 8.1 Run full local check: `pnpm --filter @voiceagent/desktop lint && pnpm --filter @voiceagent/desktop test:unit && pnpm --filter @voiceagent/desktop test:e2e`
- [ ] 8.2 Confirm AI context: open a file in `apps/desktop-app/src/` in VS Code and verify Copilot references `desktop.instructions.md` in its context
- [ ] 8.3 Confirm `design-system/MASTER.md` is committed and readable
- [ ] 8.4 Run `pnpm --filter @voiceagent/desktop release:dry` and confirm version bump + changelog preview are correct
- [ ] 8.5 Commit all changes with `chore(desktop): setup Tailwind CSS, shadcn-ui, vitest, and CI/CD pipeline`
