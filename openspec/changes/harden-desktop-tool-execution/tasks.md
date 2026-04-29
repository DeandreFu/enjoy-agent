## 1. Policy Model

- [x] 1.1 Add a typed desktop tool policy model covering risk level, consent requirement, output budget, and audit mode
- [x] 1.2 Register policies for every existing desktop tool
- [x] 1.3 Add tests that reject tools without policy entries

## 2. Execution Guardrails

- [x] 2.1 Wrap the Electron main tool executor with policy evaluation before execution
- [x] 2.2 Implement bounded result shaping with `speech`, `fullResult`, and truncation metadata
- [x] 2.3 Add secret redaction for speech, UI, and audit payloads
- [x] 2.4 Add unit tests for allowed, denied, failed, bounded, and redacted results

## 3. Confirmation Flow

- [x] 3.1 Add zod protocol schemas for pending tool confirmation requests and responses
- [x] 3.2 Expose confirmation APIs through `window.electronAPI` without exposing `ipcRenderer`
- [x] 3.3 Add VoiceSession confirmation UI using shadcn `Dialog`, `Button`, `Badge`, and `Tooltip`
- [x] 3.4 Add tests for approve, deny, and timeout paths

## 4. Audit Trail

- [x] 4.1 Persist local tool audit records through Electron main storage
- [x] 4.2 Display recent tool audit entries in the voice session runtime panel
- [x] 4.3 Add tests proving audit records are written for success, denial, and failure

## 5. Final Validation

- [x] 5.1 Run `pnpm --filter @voiceagent/voice-protocol test`
- [x] 5.2 Run `pnpm --filter @voiceagent/agent test && pnpm --filter @voiceagent/desktop test:unit`
- [x] 5.3 Run `pnpm --filter @voiceagent/desktop test:e2e`
- [x] 5.4 Commit all changes with `fix(desktop): harden tool execution`
