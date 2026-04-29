---
name: desktop-install-cdp-smoke
description: "Use when: the installed VoiceAgent Electron app does not open after clicking, a Linux .deb/AppImage needs post-install validation, or an AI coding agent must inspect an installed Electron renderer through Chrome DevTools Protocol. Runs install, launch, CDP page checks, and startup log scanning."
---

# Desktop Install CDP Smoke

Use this skill for installed desktop builds, especially when the user says the
app icon does nothing, the `.deb` installed successfully but no window appears,
or a release artifact needs machine-verifiable smoke validation.

## What This Catches

- Main-process startup exceptions before `BrowserWindow` is created.
- Missing runtime dependencies inside `app.asar`.
- Broken `.desktop` launcher `Exec` entries.
- Renderer pages that never appear in Chrome DevTools Protocol.
- Stale conclusions from old Electron logs.

## Required Loop

1. Confirm the installed package and launcher:

   ```sh
   dpkg-query -W -f='${Package} ${Version} ${Architecture}\n' voiceagent
   sed -n '1,120p' /usr/share/applications/voiceagent.desktop
   ```

2. Stop stale instances before a diagnostic launch:

   ```sh
   pkill -f '/opt/VoiceAgent/voiceagent' || true
   ```

3. Run the automated installed-app smoke:

   ```sh
   pnpm debug:desktop-install-smoke
   ```

   To install a freshly built package first:

   ```sh
   set -a; source .env.local; set +a
   pnpm debug:desktop-install-smoke -- \
     --install-deb ./apps/desktop-app/release/0.1.0/VoiceAgent-Linux-0.1.0.deb
   ```

4. If the script fails, report only the actionable first failure:
   - Missing package: add the dependency or bundle it into `dist-electron/main.js`.
   - No CDP endpoint: inspect main-process stderr and `~/.config/@voiceagent/desktop/logs/main.log`.
   - No page target: inspect `BrowserWindow` creation and renderer load path.
   - Wrong title: inspect renderer routing/build output.

5. After fixing, re-run:

   ```sh
   pnpm --filter @voiceagent/desktop build:local
   set -a; source .env.local; set +a
   pnpm debug:desktop-install-smoke -- \
     --install-deb ./apps/desktop-app/release/0.1.0/VoiceAgent-Linux-0.1.0.deb
   ```

## Safety Rules

- Do not print `.env.local` secret values. Use variable names only.
- Installing the locally built app may be automated when the user has allowed it.
- Ask before destructive system changes, package removal, or changing unrelated services.
- Scan only logs written during the current launch; historical Electron logs may contain old fixed failures.
- Real microphone/speaker experience still needs developer involvement unless fake media is explicitly used.

## Success Criteria

The script must print JSON with `status: "passed"`, a CDP page title of
`VoiceAgent`, a packaged `file:///opt/VoiceAgent/.../index.html` URL, and no
main-process startup exception in current-launch logs.
