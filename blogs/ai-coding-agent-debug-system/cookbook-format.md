# Cookbook Format

The cookbook is a single Markdown file at
[`docs/debug/cookbook.md`](../../docs/debug/cookbook.md). Each entry is a
YAML frontmatter block followed by free-form prose. The harness loads,
parses, and matches entries against NDJSON runs via
[`scripts/debug/cookbook.ts`](../../scripts/debug/cookbook.ts).

## Frontmatter schema

```yaml
---
id: kebab-case-unique-id
symptom_jq: 'a jq filter expression that returns truthy on a matching line'
sources:
  - renderer        # one of main|renderer|agent|api-gateway|livekit|whisper-api|fish-speech-api|doctor|harness|chromium
likely_cause: One-sentence diagnosis
fix_pattern: Concrete fix; cite files and pinned versions
verified_in_run: null              # or a ULID once a run reproduces+resolves
expected: false                    # optional; if true, scan-errors WHITELISTS matches
---

Body prose: any background, links, or code snippets.
```

### Field rules

| Field             | Required | Notes                                                        |
| ----------------- | -------- | ------------------------------------------------------------ |
| `id`              | yes      | Stable kebab-case identifier; treated as primary key.        |
| `symptom_jq`      | yes      | Single-quoted jq expression used as `select(<expr>)`.        |
| `sources`         | yes      | List of NDJSON file basenames to apply `symptom_jq` against. |
| `likely_cause`    | yes      | One sentence. Read by humans and AI agents.                  |
| `fix_pattern`     | yes      | Action items. Cite files, env vars, package versions.        |
| `verified_in_run` | yes      | `null` until a run produces+resolves; then a ULID string.    |
| `expected`        | no       | If `true`, matching error lines do not fail the run.         |

## Matching algorithm

`matchAgainstRun(runId)` in `cookbook.ts`:

1. Load and parse `docs/debug/cookbook.md`.
2. For each entry, for each listed `source`, run
   `jq -c 'select(<symptom_jq>)' .debug/logs/<runId>/<source>.ndjson`.
3. If any line is returned, record the match: `{ ...entry, matchedSources }`.
4. Return all matched entries.

The orchestrator emits the matched ids in the final
`harness.run.summary` line as `matchedCookbookIds: string[]`.

## The auto-append rule

When the AI coding agent fixes a new bug it has not seen before, it MUST:

1. Identify the first `level: "error"` line that pinpointed the cause.
2. Express that line as a `jq` filter as tight as possible (event name +
   payload substring is usually enough).
3. Call `appendNewEntry({ id, symptom_jq, sources, likely_cause,
   fix_pattern, verified_in_run: <runId-of-the-run-that-reproduced> })`.

This keeps the cookbook a living artefact that improves the matcher's hit
rate over time.

## Worked example

Symptom: an Electron renderer logs `BUNDLE PT=111 collision` and audio
publish silently fails. The corresponding cookbook entry:

```yaml
---
id: bundle-pt111-collision
symptom_jq: '(.event // "") == "renderer.console.error" and ((.payload.text // "") | test("BUNDLE PT=?111"))'
sources:
  - renderer
likely_cause: Two LiveKit clients (or multiple bundle policies) racing inside the renderer; PT=111 is opus.
fix_pattern: Ensure exactly one `livekit-client` instance is bundled. Pin via packageManager and disable the duplicate room.connect path. Confirm with `pnpm why livekit-client` showing one version.
verified_in_run: null
---
```

Matching invocation (under the hood):

```sh
jq -c 'select(
  (.event // "") == "renderer.console.error"
  and ((.payload.text // "") | test("BUNDLE PT=?111"))
)' .debug/logs/<runId>/renderer.ndjson
```

If that prints one or more lines, the harness reports
`matchedCookbookIds: ["bundle-pt111-collision"]`.

## When `expected: true`

Some runs intentionally exercise an error path (e.g. a unit test that asserts
auth rejection). Setting `expected: true` makes `scan-errors.ts` whitelist
the line so it does not fail the harness. Use sparingly — every entry with
`expected: true` is technical debt against your detection signal.
