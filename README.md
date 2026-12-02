# Design System Generator

A local-first web app for product designers and front-end developers: generate, customise, visualise and export a complete design system (colour foundations, typography, spacing, radius, elevation, semantic tokens, components, light/dark themes, guidelines) without any paid API or backend.

## Run

```bash
npm install
npm run dev        # http://localhost:5180
npm run build      # type-check + production bundle in dist/
```

## How it works

- **Engine** (`src/engine/`) is pure TypeScript. `generator.ts` turns a `GeneratorInput` (primary colour, category, style, typography, density, accessibility target) into a `DesignSystem`. Colour ramps are built in OKLCH (`color.ts`) so steps are perceptually even and the brand colour survives untouched at its nearest shade. `themes.ts` maps ~50 semantic tokens (`text.primary`, `interactive.primary`, `feedback.error-bg`, …) onto the ramps for light and dark, choosing shades that meet the requested WCAG contrast. `exporters.ts` emits CSS variables, W3C design-tokens JSON, a Tailwind config and Markdown docs.
- **Store** (`src/store/`) keeps every system in React state and autosaves to `localStorage`. The app always opens with an example system.
- **Previews**: anything that shows the *generated* system is wrapped in `<DsPreview>`, which scopes the tokens as `--ds-*` CSS custom properties. Component styles in `src/styles/preview.css` read only those variables, so edits and theme swaps propagate everywhere, including exports.
- **Honesty**: prompt "detection" is keyword matching and is labelled as such. Screenshot and logo colours come from real pixel quantisation in the browser. Website URLs cannot be fetched from a static app, so the user enters what they see.

## Stack

React 19, TypeScript, Vite, Tailwind CSS v4, lucide-react. No other runtime dependencies.
