# ci-cd-pipeline Specification

## Purpose

TBD - created by archiving change desktop-dev-environment. Update Purpose after archive.

## Requirements

### Requirement: CI workflow runs on every push to main

`.github/workflows/desktop-ci.yml` SHALL trigger on `push` to `main` and `pull_request` targeting `main`. It SHALL run:

1. `pnpm install --frozen-lockfile`
2. `pnpm --filter @voiceagent/desktop lint`
3. `pnpm --filter @voiceagent/desktop test:unit`

#### Scenario: Failing unit test blocks merge

- **WHEN** a PR is opened with a failing test
- **THEN** the CI job reports failure and the GitHub branch protection rule prevents merging

#### Scenario: CI completes in under 3 minutes

- **WHEN** the CI workflow runs on `ubuntu-latest`
- **THEN** the entire job (install + lint + test) finishes within 3 minutes using pnpm cache

### Requirement: Release workflow publishes on version tag

`.github/workflows/desktop-release.yml` SHALL trigger on `push` of tags matching `v*`. It SHALL:

1. Run unit tests
2. Build for Linux (AppImage) on `ubuntu-latest`
3. Build for macOS (dmg) on `macos-latest`
4. Build for Windows (nsis) on `windows-latest`
5. Create a GitHub Release and upload all three artifacts

#### Scenario: Version tag triggers release

- **WHEN** a developer pushes tag `v1.0.0`
- **THEN** three parallel build jobs complete and a GitHub Release `v1.0.0` is created with `.AppImage`, `.dmg`, and `.exe` assets attached

#### Scenario: Build secrets available

- **WHEN** the release workflow runs
- **THEN** it reads `GH_TOKEN` from GitHub Actions secrets to authenticate the GitHub Release API

### Requirement: pnpm cache configured in CI

The CI workflow SHALL configure pnpm store caching via `actions/cache` keyed on the `pnpm-lock.yaml` hash.

#### Scenario: Cache hit speeds up subsequent runs

- **WHEN** the same `pnpm-lock.yaml` was used in a previous run
- **THEN** `pnpm install` resolves from cache and the install step completes in under 20 seconds
