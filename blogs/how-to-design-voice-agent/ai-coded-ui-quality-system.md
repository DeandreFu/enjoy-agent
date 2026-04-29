# AI-Coded UI Quality System

Date: 2026-04-28

## Problem

VoiceAgent does not currently have a dedicated product designer. UI is expected to be implemented by AI Coding Agents, which creates a predictable risk: prompts can describe a good interface, but generated UI can still look generic, crowded, inconsistent, or visually unfinished.

The solution is not more adjectives in prompts. The solution is a quality system that converts design intent into constraints, reusable components, screenshots, and release gates.

## Goal

Make UI quality implementable and verifiable by AI Coding Agents.

The system must answer:

- What should the UI optimize for?
- Which components can be used?
- Which layouts are forbidden?
- Which states must exist?
- How do we verify screenshots before shipping?
- How do we prevent a landing-page design system from leaking into a desktop work tool?

## Design Position

VoiceAgent's Electron app is a work surface, not a marketing site.

The UI should be:

- Minimal.
- State-driven.
- Dense enough for work.
- Calm under failure.
- Clear about execution and confirmation.
- Free of decorative chrome.

The key phrase is:

> State is content.

## Design System Governance

The existing master design system lives at `design-system/voiceagent/MASTER.md`. It is useful as a base, but it contains App Store style landing-page guidance that should not control the desktop voice work surface.

Action:

- Keep `MASTER.md` as global branding context.
- Add page-level design specs for desktop work surfaces under `design-system/voiceagent/pages/` when implementing UI changes.
- Treat page-level specs as overrides.
- For Electron work UI, prefer dark, compact, operational layouts.

## Component Policy

For `apps/desktop-app/**`, follow the existing instruction file:

- Use Tailwind CSS v4 utilities.
- Use shadcn-ui components first.
- Use Lucide icons for controls.
- Do not hand-roll buttons, dialogs, dropdowns, inputs, labels, separators, sheets, skeletons, tooltips, avatars, or scroll areas when shadcn equivalents exist.
- Custom components are allowed for domain-specific surfaces such as `VoiceOrb`, waveform visualizers, transcript panels, and tool progress views.

## UI State Matrix

Every voice UI implementation must define a state matrix before code changes.

| State        | Required user signal              | Required control       | Forbidden behavior              |
| ------------ | --------------------------------- | ---------------------- | ------------------------------- |
| Idle         | connected/disconnected            | start session          | large empty marketing panel     |
| Listening    | visible mic/listening state       | stop                   | hidden transcript feedback      |
| Holding      | waiting for possible continuation | stop                   | tool execution                  |
| Transcribing | transcript preview/final text     | correct if needed      | silent wait                     |
| Clarifying   | confirm/correct prompt            | confirm/correct/cancel | proceeding automatically        |
| Thinking     | thinking indicator                | stop                   | blank UI                        |
| Executing    | tool name/progress                | cancel when safe       | hiding tool name                |
| Confirming   | action summary                    | approve/reject         | non-blocking destructive action |
| Speaking     | speaking indicator                | interrupt/stop         | ignoring user interruption      |
| Error        | reason and recovery choice        | retry/cancel           | silent failure                  |

## Layout Rules For Electron Voice Surface

### Use

- Compact panels.
- Stable dimensions.
- Scroll areas for long content.
- Ellipsis for long tool names.
- Separate voice summary from detailed output.
- Strong focus states.
- Visible confirmation dialogs for risky actions.

### Avoid

- Hero sections.
- Nested cards.
- Decorative gradients as primary structure.
- Oversized headings inside tool panels.
- Dense raw logs in the main voice surface.
- Text that explains how to use the app instead of showing state.
- UI that shifts size on hover.

## AI Coding Agent Prompt Contract

Before asking an AI Coding Agent to implement UI, include:

1. Target user and workflow.
2. Exact states to support.
3. Component list to reuse.
4. Files to inspect first.
5. Screenshot viewport requirements.
6. Text overflow requirements.
7. Failure and empty states.
8. Tests to add before implementation.

Example:

```text
Implement the compact voice session panel for Electron.
Read design-system/voiceagent/MASTER.md and desktop instructions first.
Use shadcn Button, Dialog, Tooltip, ScrollArea.
Support states: idle, listening, holding, transcribing, clarifying, thinking, executing, confirming, speaking, error.
No nested cards. No marketing copy. No hero section.
Add tests before implementation. Verify screenshots at 375, 768, 1024, 1440.
```

## Verification Pipeline

### 1. Static Review

Check:

- No browser-unsafe APIs in Electron main or React Native.
- Renderer uses `window.electronAPI` only.
- No direct `ipcRenderer` exposure.
- No inline styles except dynamic values where necessary.
- No untested exported components.
- No unvalidated external data.

### 2. Unit Tests

For each exported UI component or hook:

- Render baseline state.
- Render error state.
- Render longest expected labels.
- Assert control callbacks fire.
- Assert risky action confirmation is visible when required.

### 3. Screenshot Tests

Use Playwright to capture:

- Idle.
- Listening.
- Transcribing with long Chinese text.
- Executing with long tool name.
- Confirming destructive action.
- Speaking with interrupt control.
- Error with retry/cancel.

Viewports:

- 375px.
- 768px.
- 1024px.
- 1440px.

Check manually or with pixel/layout assertions:

- No overlap.
- No horizontal scroll.
- Text fits or truncates intentionally.
- Controls remain clickable.
- Contrast is readable.
- Focus state is visible.

### 4. Motion And Accessibility

- Respect `prefers-reduced-motion`.
- Do not use motion as the only state signal.
- Buttons need accessible labels.
- Icon-only controls need tooltips.
- Confirmation dialogs must focus the primary decision area.

## UI Review Checklist

Before merge, answer yes to all:

- Does the UI show the current voice state within one glance?
- Can the user stop or interrupt from active states?
- Is risky execution visibly blocked until approval?
- Does the spoken response avoid reading long lists?
- Is detailed output available visually?
- Are errors actionable?
- Does the UI still look good with long Chinese text?
- Does it work without relying on decorative color alone?
- Are there tests for state changes?
- Are there screenshots for the important states?

## Design Debt Register

Track every known UI weakness with this template:

```text
Area:
Problem:
User impact:
Screenshot:
Likely cause:
Fix direction:
Verification:
Priority:
```

## First UI Quality Gate

The first UI-related OpenSpec change should require:

1. A page-level design spec for the Electron voice surface.
2. A state matrix.
3. Component tests.
4. Screenshot checks for the state matrix.
5. Review against this document.

## Practical Standard

A UI generated by AI is acceptable only when it survives realistic state data. It is not enough for the default happy path to look good.

For VoiceAgent, UI quality means the product remains calm and legible while listening, correcting, executing, failing, and asking for permission.
