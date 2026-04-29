# tailwind-shadcn-setup Specification

## Purpose

TBD - created by archiving change desktop-dev-environment. Update Purpose after archive.

## Requirements

### Requirement: Tailwind CSS v4 integrated in Vite pipeline

The renderer build SHALL use `@tailwindcss/vite` plugin so Tailwind utility classes are available in all `.tsx` and `.css` files processed by Vite.

#### Scenario: Tailwind class renders correctly

- **WHEN** a React component uses a Tailwind class such as `className="bg-primary text-white"`
- **THEN** the compiled CSS contains the corresponding utility rule and the browser renders the correct styles

#### Scenario: CSS custom properties for design tokens

- **WHEN** the `design-system/MASTER.md` color tokens are mapped to CSS variables in `index.css`
- **THEN** `--color-primary`, `--color-background`, `--color-foreground` and other theme tokens are available globally

### Requirement: shadcn-ui initialized with new-york style

The project SHALL initialize shadcn-ui via `npx shadcn@latest init` with style `new-york`, base color `zinc`, and CSS variables enabled.

#### Scenario: shadcn components installed into src/components/ui/

- **WHEN** a developer runs `npx shadcn@latest add button`
- **THEN** `src/components/ui/button.tsx` is created as owned local source and imports compile without error

#### Scenario: Reuse-first policy enforced in AI context

- **WHEN** an AI coding tool generates UI code in `apps/desktop-app/**`
- **THEN** the `.github/instructions/desktop.instructions.md` context instructs it to check `src/components/ui/` before creating custom components

### Requirement: shadcn-ui components installed for core UI needs

The project SHALL pre-install the shadcn-ui components needed by subsequent UI changes: `button`, `badge`, `card`, `dialog`, `dropdown-menu`, `input`, `label`, `separator`, `sheet`, `skeleton`, `tooltip`, `avatar`.

#### Scenario: Pre-installed components importable

- **WHEN** a file contains `import { Button } from "@/components/ui/button"`
- **THEN** TypeScript compiles without errors and the component renders in the Vite dev server
