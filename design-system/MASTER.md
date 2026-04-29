# Design System Master File

> Source of truth for AI-assisted desktop UI work. This file mirrors the generated VoiceAgent design system in `design-system/voiceagent/MASTER.md` so scoped coding instructions can reference a stable root path.

**Project:** VoiceAgent
**Category:** AI/Chatbot Platform

## Color Palette

| Role       | Hex       | CSS Variable         |
| ---------- | --------- | -------------------- |
| Primary    | `#7C3AED` | `--color-primary`    |
| Secondary  | `#A78BFA` | `--color-secondary`  |
| CTA/Accent | `#06B6D4` | `--color-cta`        |
| Background | `#FAF5FF` | `--color-background` |
| Text       | `#1E1B4B` | `--color-text`       |

## Typography

- Heading font: Inter
- Body font: Inter
- Mood: modern, clear, voice-first, and calm under latency

## UI Style

- AI-native surfaces with minimal chrome and clear status feedback
- Prefer compact, scannable operational layouts over marketing-style hero sections
- Use shadcn-ui primitives from `apps/desktop-app/src/components/ui/` before creating custom UI
- Custom components are reserved for domain-specific voice controls such as `VoiceOrb` and waveform visualizers

## Key Effects

- Typing indicators with three-dot pulse
- Streaming text reveal for incremental agent output
- Voice activity pulse animation for listening/speaking states
- Smooth but short transitions that respect `prefers-reduced-motion`

## Anti-Patterns

- Heavy chrome around primary voice surfaces
- Slow or ambiguous response feedback
- Emoji used as icons where Lucide icons exist
- One-off hand-rolled buttons, inputs, dialogs, or badges when shadcn equivalents are installed
