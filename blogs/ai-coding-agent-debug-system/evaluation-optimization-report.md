# AI Debug Harness Evaluation and Optimization Report

Date: 2026-04-28

## Executive Summary

Yes, we now have enough context and usage experience to evaluate the AI coding-agent debug system, but the conclusion is deliberately narrow: the system has been validated as a high-ROI diagnostic accelerator for the desktop voice path, not yet as a fully autonomous end-to-end repair loop for every voice failure.

The strongest evidence is the recent desktop voice bug sequence: file queries succeeded, text appeared in the UI, but no spoken reply was heard. The debug workflow isolated the problem to the TTS path, not tool execution, LiveKit dispatch, or renderer state. Logs showed Fish Speech repeatedly generating long audio chunks for list-shaped responses and the agent ending with `TTS stream stalled after producing audio`. That evidence led to a targeted fix: convert `desktop_list_files` results into a short speech-ready sentence at the tool boundary, and quiet unrelated audit-log noise from missing `better-sqlite3` bindings.

The debug system's current ROI is positive because it avoided broad, speculative debugging across Electron, LiveKit, agent dispatch, and TTS. Its main optimization opportunity is cost control: `pnpm debug:doctor` is valuable, but mandatory full preflight on every iteration can waste tokens and attention when a recent green doctor already proves infrastructure health. The next version should add tiered preflight, freshness caching, compact output, and scenario-specific repro commands.

## Evaluation Questions

### 1. Do we have enough context to evaluate the system?

Yes.

We have three useful evidence layers:

| Evidence layer                                         | What it proves                                                                                                            | Current confidence                                    |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Archived OpenSpec change `2026-04-28-ai-debug-harness` | The intended architecture, workflow, and success criteria were explicit before adoption.                                  | High                                                  |
| Earlier harness validation runs                        | The core harness can run doctor/E2E/cookbook matching and produce green verification for the PT=111 and permission class. | High for harness mechanics                            |
| Recent desktop voice bug fix                           | The harness workflow and skill guidance were useful during a real, high-value production-shaped bug.                      | High for diagnostic value, medium for full automation |

The important nuance: the latest bug was not solved purely by `pnpm debug:e2e`. It depended on a manual utterance and a real desktop file listing. We used the debug system's strongest components: doctor preflight, structured log reading discipline, service log correlation, cookbook-style diagnosis, and final test/typecheck/build verification. That is enough to evaluate ROI and usability, but it also exposes where the system is incomplete.

### 2. Should we produce an evaluation and optimization report?

Yes.

This report is that evaluation. It treats the system as a product with operating costs, not just a set of scripts. The key question is not "does it work?" but "does it reduce total debugging cost enough to justify its repeated overhead?"

## Case Study: Text Reply Without Voice After Desktop File Query

### Symptom

The user asked the desktop agent to list files on the desktop. The UI displayed a correct text reply:

```text
桌面上共有 14 個文件或文件夾，以下是其中一些名稱：
1. 20230802-194701.jpg
2. apikey.md
3. Archive.zip
4. Docker（文件夾）
5. llamafile.jpg
```

But no voice answer was heard.

### Diagnosis Path

The debug workflow narrowed the failure in stages:

| Stage            | Signal                                                                            | Interpretation                                                                        |
| ---------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Doctor preflight | `pnpm debug:doctor` passed 12/12.                                                 | Docker, LiveKit, GPU, env files, ports, Supabase, and local LiveKit URL were healthy. |
| Agent logs       | `desktop_list_files` executed with `directory: "Desktop"`.                        | Tool routing and desktop bridge were working.                                         |
| UI state         | Text reply appeared.                                                              | LLM response and voice event forwarding were working.                                 |
| Fish Speech logs | The reply was split into multiple segments and each generated large token counts. | TTS was overloaded by list formatting and digit-heavy filenames.                      |
| Agent logs       | `TTS stream stalled after producing audio, forcing close`.                        | The audio pipeline produced some data, then stalled before useful playback.           |
| Desktop terminal | `Failed to log tool execution` from `better-sqlite3` binding lookup.              | Unrelated but noisy audit-log degradation, not the voice failure.                     |

The most valuable part of the system here was not a single automated assertion. It was the enforced order of diagnosis: first prove preconditions, then identify which subsystem actually emitted the failure signal.

### Fix

The fix changed the system boundary where verbosity enters the speech path:

- `apps/desktop-app/electron/main/tool.executor.ts` returns bounded file-list metadata instead of raw full listings.
- `services/agent/src/tools/desktop.ts` converts list results into a short speech-ready Chinese sentence, filtering digit-heavy or long filenames.
- `services/agent/src/__tests__/desktop-tools.test.ts` covers the speech-ready summary.
- `apps/desktop-app/electron/main/tool.executor.ts` now treats missing `better-sqlite3` bindings as optional audit logging unavailability, producing a concise warning instead of a long stack trace.
- `apps/desktop-app/electron/main/__tests__/tool.executor.test.ts` covers continued tool execution when audit logging is unavailable.

### Verification

Observed verification after the fix:

| Command or check                                                                               | Result                                                  |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `pnpm debug:doctor`                                                                            | Passed, 12/12 checks.                                   |
| `pnpm --filter @voiceagent/agent test`                                                         | Passed, 28 tests.                                       |
| `pnpm --filter @voiceagent/desktop test:unit -- electron/main/__tests__/tool.executor.test.ts` | Passed.                                                 |
| `pnpm typecheck`                                                                               | Passed, 8/8 tasks.                                      |
| `TURBO_UI=false pnpm test`                                                                     | Passed, 6/6 tasks.                                      |
| `pnpm --filter @voiceagent/desktop build`                                                      | Passed.                                                 |
| `docker compose up -d --build agent`                                                           | Passed; worker re-registered as `voiceagent-assistant`. |

Manual retest is still the final product signal for this exact bug because it depends on audible playback in the user's desktop session.

## ROI Analysis

### Qualitative ROI

The debug system paid off in four concrete ways:

1. **Prevented false attribution**: without doctor, the no-voice symptom could have been blamed on LiveKit, GPU, missing model service, token dispatch, desktop bridge, or renderer audio attach. A green doctor removed a large chunk of the search space.
2. **Forced subsystem separation**: tool result, UI text, TTS synthesis, and audio playback were treated as separate checkpoints.
3. **Made logs actionable**: `TTS stream stalled after producing audio` plus Fish Speech token-generation logs pointed to content shape, not connectivity.
4. **Exposed a secondary defect**: `better-sqlite3` audit logging was not the root cause, but the workflow caught it as noise that would keep confusing future debugging sessions.

### Quantitative ROI Model

We can quantify ROI with a simple model:

```text
ROI = (manual debugging time avoided + regression time avoided + future reuse value)
      - (preflight time + log-reading time + implementation/maintenance cost)
```

For this case, exact human-time accounting was not instrumented, so the numbers below are conservative estimates based on observed iteration shape:

| Cost or saving                  |                                                  Estimate | Confidence |
| ------------------------------- | --------------------------------------------------------: | ---------- |
| `debug:doctor` overhead per run |                  Low: 12 checks, short structured output. | High       |
| Focused agent/desktop tests     | Sub-second to a few seconds per package in observed runs. | High       |
| Full `pnpm typecheck`           |                 About 1-2 seconds in observed cached run. | High       |
| Full `TURBO_UI=false pnpm test` |                 About 1-2 seconds in observed cached run. | High       |
| Agent container rebuild         |                      About 50-55 seconds in observed run. | High       |
| Manual subsystem search avoided |              Likely tens of minutes for this voice stack. | Medium     |
| Future recurrence saving        |              High if captured as cookbook/repro scenario. | Medium     |

The largest cost was not `debug:doctor`; it was rebuilding/restarting runtime containers and manual audible validation. The largest saving was avoiding speculative changes across LiveKit, Electron audio, and agent dispatch.

### Token ROI

From an AI coding-agent perspective, tokens are a real cost. `debug:doctor` produces around a dozen compact JSON lines. That cost is acceptable when:

- the symptom is in the voice path,
- the environment may have changed,
- Docker/LiveKit/GPU/ports are plausible root causes,
- or the agent is about to run a long repro.

It becomes wasteful when:

- doctor passed recently in the same session,
- no infra files or containers changed,
- the user is asking a design/documentation question,
- or the current failure is already localized to a pure unit-level regression.

So the answer is not "stop running doctor." It is "make doctor freshness-aware and output-summary-first."

## What Worked Well

### Doctor as Search-Space Reducer

The doctor command is the right first move for ambiguous voice failures. In this case it quickly established that the machine, GPU, ports, LiveKit, gateway, Supabase, and local desktop LiveKit URL were not the immediate blocker.

### Skill-Enforced Discipline

The skill's loop made the agent pause before editing and gather runtime evidence first. That is exactly the behavior we wanted when debugging cross-process voice failures.

### Structured Case-Making

Even without a fresh `.debug/runs/<runId>/report.json`, the workflow preserved the habit of building a chain of evidence: preflight → service logs → focused tests → full validation → runtime restart.

### Cookbook Thinking

The diagnosis naturally produced a reusable pattern:

```text
Symptom: UI text reply exists, no audible speech.
Signals: TTS split into many chunks, high generated-token count, agent TTS stream stalled.
Likely cause: response content is not speech-shaped; list/digit-heavy output overloads TTS.
Fix: summarize at tool boundary; keep spoken reply to one short sentence.
```

That should become a cookbook entry or a scenario-specific repro.

## Gaps and Limitations

### Full E2E Did Not Cover This Bug

The archived harness was built around a canonical happy-path voice-chat scenario. This bug required:

- a real desktop file query,
- a realistic list of local filenames,
- an LLM tool call,
- Fish Speech synthesis of the tool result,
- and audible playback validation.

The existing `debug:e2e` path is not yet scenario-rich enough to catch "tool result too verbose for TTS" automatically.

### Doctor Is Too Binary

The skill currently says doctor is mandatory before every voice diagnosis. That is safe, but blunt. The practical workflow needs levels:

| Level          | Purpose                                         | Example checks                                               |
| -------------- | ----------------------------------------------- | ------------------------------------------------------------ |
| `doctor:quick` | Cheap freshness check inside an active session. | last green timestamp, containers up, agent worker registered |
| `doctor:voice` | Voice-path preflight.                           | LiveKit, GPU, STT/TTS service reachability, ports            |
| `doctor:full`  | Cold-start or confusing failure.                | all checks, env, Supabase, codecs, desktop URL               |

### Logs Are Still Split Between Harness and Ad-Hoc Docker Reads

In this case, the decisive evidence came from `docker compose logs` rather than a fresh `.debug/logs/<runId>/fish-speech-api.ndjson`. The harness currently covers agent, gateway, renderer, main, LiveKit, doctor, and Chromium, but the local model services are not first-class sources in the NDJSON schema.

### No Built-In ROI Metrics

The system records pass/fail and run IDs, but not enough to answer ROI questions automatically. It should record:

- preflight duration,
- reproduction duration,
- first failing source,
- number of unmatched errors,
- number of cookbook matches,
- number of iterations until green,
- and whether the final fix added a new cookbook entry.

## Optimization Recommendations

### P0: Add Freshness-Aware Doctor

Add a small state file under `.debug/state/doctor-latest.json`:

```json
{
  "checkedAt": "2026-04-28T10:15:05.579Z",
  "passed": 12,
  "failed": 0,
  "fingerprint": {
    "dockerComposeHash": "...",
    "livekitYamlHash": "...",
    "envLocalHash": "...",
    "agentContainerId": "..."
  }
}
```

Then the skill can use this rule:

```text
If doctor passed within the last 10 minutes and no fingerprint changed,
read the summary instead of re-running full doctor.
```

Expected benefit: lower token use and fewer repeated terminal logs while preserving safety.

### P0: Add Compact Doctor Output

Keep NDJSON for machines, but add a default human/agent summary mode:

```text
doctor: 12/12 ok (runId 01K..., 412 ms)
```

Only print per-check details when a check fails or when `--verbose` is passed.

Expected benefit: much better token ROI. The agent usually needs the first failed check, not every passing check.

### P1: Promote Fish Speech and Whisper to First-Class Sources

Extend the schema and collector to include:

- `fish-speech-api.ndjson`
- `whisper-api.ndjson`

Normalize events like:

```text
fish.tts.encoded_text
fish.tts.generated_tokens
fish.tts.request.completed
whisper.stt.transcription.completed
```

Expected benefit: the next TTS/STT bug can be diagnosed without ad-hoc `docker compose logs | grep`.

### P1: Add a Desktop Tool Voice Scenario

Add a repro scenario for this exact bug class:

```sh
pnpm debug:repro -- desktop-list-files-voice
```

Scenario requirements:

- seed a fake desktop directory with representative filenames,
- ask the agent to list desktop files,
- assert the assistant message is under a configured length,
- assert Fish Speech receives one short sentence,
- assert no `TTS stream stalled` log appears.

Expected benefit: turns today's manual validation into a repeatable regression test.

### P1: Add Cookbook Entry for TTS Overload

Proposed entry:

```yaml
id: tts-stalled-after-list-response
symptom_jq: '(.event // "") == "agent.console.warn" and ((.payload.text // "") | test("TTS stream stalled after producing audio"))'
sources:
  - agent
  - fish-speech-api
likely_cause: "The assistant response is list-shaped, digit-heavy, or too long for the local TTS service."
fix_pattern: "Summarize tool output before it reaches spoken response generation; cap names and avoid numbered lists."
verified_in_run: null
```

Expected benefit: preserves the current learning for the next agent session.

### P2: Track ROI Metrics Per Run

Extend `report.json` with:

```json
{
  "timings": {
    "doctorMs": 412,
    "reproMs": 18320,
    "scanMs": 80
  },
  "diagnostics": {
    "firstErrorSource": "agent",
    "matchedCookbookIds": ["tts-stalled-after-list-response"],
    "unmatchedErrorCount": 0
  },
  "agentWork": {
    "iterationsToGreen": 2,
    "addedCookbookEntry": true
  }
}
```

Expected benefit: makes ROI measurable instead of anecdotal.

### P2: Relax Skill Wording From Mandatory Full Loop to Adaptive Loop

Current skill behavior is intentionally strict:

```text
Always run pnpm debug:doctor before voice path diagnosis.
```

Recommended wording:

```text
Before voice path diagnosis, obtain a fresh doctor signal. Prefer a cached green doctor summary if it is recent and infra fingerprints have not changed; otherwise run pnpm debug:doctor. Run debug:e2e when the bug is covered by an existing scenario, or debug:repro -- <scenario> when a narrower scenario exists. For manual-only cases, capture the same evidence chain and add a repro scenario afterward.
```

Expected benefit: keeps safety while reducing unnecessary work.

## Proposed Next Iteration Plan

1. Add doctor freshness cache and compact output.
2. Add model-service log sources for Fish Speech and Whisper.
3. Add `desktop-list-files-voice` repro scenario.
4. Add the TTS-overload cookbook entry.
5. Update `ai-debug-harness/SKILL.md` to use adaptive preflight language.
6. Add ROI fields to `report.json`.

## Final Assessment

The debug system has crossed the threshold from "promising infrastructure" to "validated engineering tool." It was useful in a real bug that spanned desktop IPC, LiveKit data messages, LLM tool calling, Fish Speech, and agent playout. The system's best current ROI comes from reducing uncertainty, not from fully replacing human validation.

The next improvement should focus on making the workflow cheaper and more scenario-aware. The highest leverage changes are not more logs in general; they are better summaries, freshness-aware preflight, and a repro scenario for the exact class of TTS/content-shape failures we just fixed.
