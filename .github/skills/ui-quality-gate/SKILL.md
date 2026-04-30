---
name: ui-quality-gate
description: "Use when: UI looks ugly, a shipped screen does not match the intended product paradigm, screenshots need design review, frontend work needs visual acceptance criteria, or an AI coding agent must prevent logic-correct but UX-wrong results. Especially relevant for desktop floating island, voice surfaces, dashboards, panels, cards, and Electron window UI."
license: MIT
metadata:
  author: voiceagent
  version: "1.0"
---

# UI Quality Gate

Use this workflow whenever a UI implementation is being designed, reviewed, or corrected. The goal is to prevent the common AI-coding failure mode where tests pass, components compile, but the product feels visually wrong.

This skill is not a replacement for the design system. It is a visual acceptance workflow layered on top of implementation and tests.

---

## Core Rule

Before declaring UI work done, verify that the implementation matches the intended **product paradigm**, not just the written component requirements.

Examples:

- A floating island MUST feel like an ambient desktop control, not a mini dashboard.
- A dashboard MUST feel like a dense operational tool, not a marketing landing page.
- A settings surface MUST prioritize clarity and recovery, not decorative composition.
- A voice surface MUST make state visible through the UI element itself, not through verbose explanatory cards.

If the paradigm is wrong, stop polishing details and redesign the composition.

---

## Workflow

### 1. Identify The Surface Type

Classify the UI before editing code:

| Surface         | Primary Job                                       | Must Avoid                                                           |
| --------------- | ------------------------------------------------- | -------------------------------------------------------------------- |
| Floating island | Ambient status + immediate intervention           | Top nav, account menu, large cards, setup prose, full-page layout    |
| Voice panel     | Live state, transcript glimpse, interrupt/control | Chat-bubble chronology, dense history, settings chrome               |
| Console window  | History, audit, settings, troubleshooting         | Always-on-top behavior, LiveKit duplication, oversized hero sections |
| Dashboard       | Scan status and act quickly                       | Marketing page layout, decorative card stacks, vague CTA copy        |
| Auth/config     | Get user unstuck                                  | Brand theater, hidden errors, low-contrast helper text               |

Write down the selected surface type in the implementation notes or OpenSpec design before building.

### 2. Define A Composition Contract

For each UI surface, define the visible structure in plain terms before writing JSX:

- Window or viewport size
- Primary visual element
- Allowed components
- Forbidden components
- Density target
- Drag/click affordances for Electron windows
- Empty/error/loading states
- The exact screenshots that will be captured for review

For the desktop floating island, the default contract is:

- Collapsed: one state-sized orb (idle 12px, listening 20px, thinking/error 16px, speaking 16-32px equivalent motion) centered in a 48px click target.
- Expanded: one 320px compact island panel, not a page card.
- Header/body/footer are allowed only if the panel remains compact.
- No global nav, no account menu, no dashboard connection card, no explanatory paragraph.
- Drag: the orb or panel background should be draggable; buttons must remain clickable.
- State meaning lives in orb color, size, opacity, and motion.

### 3. Implement Against The Contract

During code changes:

- Reuse existing shadcn-ui components when they fit.
- Keep custom UI only for domain-specific elements such as `VoiceOrb` or waveform/state visualization.
- Do not add new layout primitives if existing page patterns already solve the problem.
- Do not use a card when the surface is supposed to be ambient, frameless, or island-like.
- Keep explanatory copy out of compact control surfaces.
- Use icons for icon-sized controls and short labels for destructive or high-risk actions.

### 4. Capture Visual Evidence

Do not depend on full-desktop screenshots as the primary signal. Desktop screenshots are fragile in AI-agent environments because transparent Electron windows, compositor differences, multiple monitors, scaling, and always-on-top z-order can all produce misleading images.

Use this evidence ladder, from most stable to least stable:

1. **DOM contract checks**: assert the correct surface is rendered and forbidden surfaces are absent (`Dashboard`, account nav, full cards inside the island).
2. **Component/renderer screenshots**: use Playwright against the renderer page or component story at fixed viewport sizes. This is stable for layout, text density, clipping, and state composition.
3. **Electron window capture**: prefer `BrowserWindow.webContents.capturePage()` or Playwright Electron page screenshot for the app window only, not the whole desktop.
4. **Pixel probes**: inspect canvas/image dimensions and sample non-transparent/non-background pixels for blank-window detection.
5. **Trace/video on failure**: retain Playwright trace/video when interaction or animation behavior matters.
6. **Manual user screenshot**: use only as final human review evidence or when compositor/window-manager behavior is the subject under test.

Run the app and capture visual evidence for the required states. Prefer renderer/window-scoped capture over desktop-scoped capture.

Minimum screenshot set for floating island work:

- `floating-island-collapsed.png`
- `floating-island-expanded-idle.png`
- `floating-island-listening.png`
- `floating-island-tool-confirm.png`
- `floating-island-disconnected.png`

Do not rely only on unit tests for visual UI changes, but also do not trust desktop screenshots alone.

### 5. Run The Design Critic Pass

Review the screenshots against this checklist:

- Does the first glance match the intended surface type?
- Is the primary visual element semantically sized while the click target remains at least 48px?
- Is there unnecessary chrome such as nav, account menus, page cards, or helper prose?
- Is the text density appropriate for the surface size?
- Are interaction affordances obvious: click, drag, interrupt, approve, deny?
- Does anything overlap, clip, jitter, or look cramped at the target size?
- Are state colors meaningful and distinguishable?
- Does the UI still work if there is no transcript, no connection, or a pending tool approval?
- Would a user describe this as the intended product metaphor without being told?

If any answer is no, revise the composition before marking the task complete.

### 6. Validate Function And Visuals

The minimum completion bar for UI changes is:

- Type check passes.
- Lint passes.
- Relevant unit tests pass.
- Screenshot review passes.
- DOM contract checks pass for forbidden/required UI surfaces.
- Drag/click regions are manually or E2E verified for Electron surfaces.
- Any deviations from the design system are documented in the relevant design/OpenSpec file.

---

## Floating Island Anti-Regression Rules

Apply these rules specifically to `apps/desktop-app/src/pages/FloatingIsland.tsx` and related Electron window code:

- The floating island MUST NOT render `Dashboard`, account navigation, or a full connection card inside the orb window.
- The collapsed orb SHOULD follow state-driven sizing from the authoritative UI spec, with a 48px click target.
- The expanded panel SHOULD stay around 320px wide and compact enough to feel like an island.
- The main panel background or header SHOULD be draggable; all buttons MUST be `no-drag`.
- Tool confirmation MUST remain inline in the panel, never a centered dialog.
- Long history, settings, auth, and account controls belong in a console/settings window, not the island.

---

## Recommended Output

When this skill is used, report:

1. Surface type selected
2. Composition contract
3. Screenshot states reviewed
4. Visual issues found
5. Code/design changes made
6. Validation results

Keep the report concise and grounded in actual screenshots or file references.
