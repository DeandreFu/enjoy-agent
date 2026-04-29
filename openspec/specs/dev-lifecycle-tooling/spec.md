# dev-lifecycle-tooling Specification

## Purpose

TBD - created by archiving change desktop-dev-environment. Update Purpose after archive.

## Requirements

### Requirement: Complete npm scripts for the full dev lifecycle

`apps/desktop-app/package.json` SHALL define the following scripts covering every stage of the lifecycle:

| Script               | Purpose                                                     |
| -------------------- | ----------------------------------------------------------- |
| `dev`                | Start Electron in development mode with HMR                 |
| `test:unit`          | Run Vitest unit tests                                       |
| `test:unit:watch`    | Run Vitest in watch mode                                    |
| `test:unit:coverage` | Run Vitest with V8 coverage                                 |
| `test:e2e`           | Run Playwright E2E against dev server                       |
| `lint`               | ESLint check                                                |
| `build`              | tsc + Vite renderer build + electron-builder                |
| `build:linux`        | Build AppImage for Linux                                    |
| `build:mac`          | Build dmg for macOS                                         |
| `build:win`          | Build NSIS for Windows                                      |
| `build:local`        | Build for current platform only (for local testing)         |
| `preview`            | Launch packaged app from `release/` for local smoke test    |
| `release`            | Run `standard-version` to bump version + generate CHANGELOG |
| `release:dry`        | Dry-run release (no commit, no tag)                         |

#### Scenario: Developer runs full pre-release check locally

- **WHEN** a developer runs `pnpm build:local && pnpm preview`
- **THEN** the packaged app launches from `release/<version>/` without errors

### Requirement: electron-builder configured for production

`electron-builder.json5` SHALL be updated with:

- `appId: "app.voiceagent.desktop"`
- `productName: "VoiceAgent"`
- `publish` configured with `github` provider pointing to the GitHub releases API
- Linux target: `AppImage` (x64)
- macOS target: `dmg` (x64, arm64)
- Windows target: `nsis` (x64)

#### Scenario: electron-builder produces distributable

- **WHEN** `pnpm build:linux` runs on an Ubuntu machine
- **THEN** a `.AppImage` file is created under `release/<version>/`

### Requirement: CHANGELOG.md automated via standard-version

`standard-version` SHALL be configured at the workspace root `apps/desktop-app/.versionrc.json` to:

- Use `conventional-changelog-conventionalcommits` preset
- Write changelog to `CHANGELOG.md`
- Bump `version` in `package.json`
- Create a git commit and tag on `pnpm release`

#### Scenario: Release bumps version and generates changelog entry

- **WHEN** `pnpm release` is run with at least one `feat:` commit since last tag
- **THEN** `package.json` version is incremented (minor bump), `CHANGELOG.md` gains a new `## [x.y.z]` section listing the feat, and a git tag `vx.y.z` is created
