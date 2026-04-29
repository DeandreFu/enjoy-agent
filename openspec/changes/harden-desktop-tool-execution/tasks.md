## 1. Policy Model

- [ ] 1.1 Add a typed desktop tool policy model covering risk level, consent requirement, output budget, and audit mode
- [ ] 1.2 Register policies for every existing desktop tool
- [ ] 1.3 Add tests that reject tools without policy entries

## 2. Execution Guardrails

- [ ] 2.1 Wrap the Electron main tool executor with policy evaluation before execution
- [ ] 2.2 Implement bounded result shaping with `speech`, `fullResult`, and truncation metadata
- [ ] 2.3 Add secret redaction for speech, UI, and audit payloads
- [ ] 2.4 Add unit tests for allowed, denied, failed, bounded, and redacted results

## 3. Confirmation Flow

- [ ] 3.1 Add zod protocol schemas for pending tool confirmation requests and responses
- [ ] 3.2 Expose confirmation APIs through `window.electronAPI` without exposing `ipcRenderer`
- [ ] 3.3 Add VoiceSession confirmation UI using shadcn `Dialog`, `Button`, `Badge`, and `Tooltip`
- [ ] 3.4 Add tests for approve, deny, and timeout paths

## 4. Audit Trail

- [ ] 4.1 Persist local tool audit records through Electron main storage
- [ ] 4.2 Display recent tool audit entries in the voice session runtime panel
- [ ] 4.3 Add tests proving audit records are written for success, denial, and failure

## 5. Final Validation

- [ ] 5.1 Run `pnpm --filter @voiceagent/voice-protocol test`
- [ ] 5.2 Run `pnpm --filter @voiceagent/agent test && pnpm --filter @voiceagent/desktop test:unit`
- [ ] 5.3 Run `pnpm --filter @voiceagent/desktop test:e2e`
- [ ] 5.4 Commit all changes with `fix(desktop): harden tool execution`
