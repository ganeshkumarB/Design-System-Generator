# Design System Generator

A local-first web app for product designers and front-end developers. It generates a complete design system (colour scales, typography, spacing, radius, elevation, semantic tokens, components, light and dark themes, guidelines), lets you refine every value, checks it for accessibility and consistency, and exports it as code. There is no backend, no account and no AI service: generation is rule based and repeatable, and everything is stored in your browser.

## Run locally

Requires Node 20.19 or newer (or 22.12 or newer on the 22 line), as Vite 8 does.

```bash
npm install
npm run dev        # http://localhost:5180
```

Other commands:

```bash
npm test           # unit tests (vitest)
npm run lint       # oxlint
npx tsc -b         # type check
npm run build      # type check, then production bundle in dist/
npm run preview    # serve dist/ locally to check the production build
```

## Build and deploy

`npm run build` writes a fully static site to `dist/`. Any static host works (Netlify, Vercel, GitHub Pages, Cloudflare Pages, S3 with CloudFront, nginx).

- **No rewrite rules are needed.** Routing uses the URL hash (`/#/tokens`), so the host only ever serves `index.html` and the files in `assets/`.
- **Serving from a sub-path** (for example `https://example.com/tools/dsg/`, or a GitHub Pages project site): build with `npx vite build --base=/tools/dsg/`.
- **Caching:** files in `assets/` have content hashes in their names and can be cached for a long time; `index.html` should not be cached.
- **Fonts** load from Google Fonts at runtime. For an offline or restricted network, self-host the fonts and change the `<link>` in `index.html`; the app works without them using system fallbacks.
- **Data stays in the visitor's browser.** Deploying a new version does not touch saved work. Storage is per origin, so moving to another domain starts empty; use Settings, Data, Download backup on the old origin and Import backup on the new one.
- **Website analysis** fetches the target page from the browser and is therefore limited by that site's CORS policy. See Known limitations.

### Figma plugin

The companion plugin that turns exported token JSON into Figma variables lives in `figma-plugin/`:

```bash
cd figma-plugin
npm run build      # emits dist/code.js and dist/ui.html
```

Then in Figma desktop: Plugins, Development, Import plugin from manifest, and choose `figma-plugin/manifest.json`. The plugin compiles, but it has not been run inside Figma yet (see the feature matrix).

## What is in the app

| Area | What it does |
|---|---|
| **Home** | Project dashboard with search, sort, filters, grid and list views, favourites, archive, totals, recent activity and quick actions. Template gallery with ten configured templates. Activity timeline. |
| **Design system** | Generate from a prompt, brand colours, a reference or from scratch. Studios for colours, typography, spacing and layout, components, a component playground, themes and guidelines. |
| **Reference Analyzer** | Measures colours, type, spacing, layout and components from screenshots (pixel analysis) or from a website's HTML and CSS where the site permits it, and generates a system from the result. |
| **Component Generator** | Discovery gallery of 51 rendered component styles to start from, then a visual builder for custom components and compositions with variants, sizes, states, responsive rules, validation and React, CSS and HTML export. |
| **Figma Workflow** | Token export for Figma (W3C, Tokens Studio), token import with review, variable and component mapping, sync comparison, change history and a developer handoff document. |
| **Codebase Intelligence** | Reads a React and TypeScript product codebase (ZIP upload, public GitHub repository, or a local scanner for private code) and lists its components with source, props, variants, usage counts, modules and dependencies. Reports duplicates and unused components as candidates, compares scans, exports JSON, CSV and Markdown, and matches product components to design system equivalents for you to accept or dismiss one by one. |
| **Governance** | Checks a scanned product codebase against the active design system and a set of rules you configure. Component health, design drift graded confirmed or possible with the file and the approved value, token usage (product tokens, undefined references, hard-coded values with a suggested token), value consolidation (how many colours, font sizes, weights and families the product uses, the same value written several ways, near-duplicates grouped by visual distance, and the token each group could become, exported as a plan), impact analysis before a change, versions you can compare and restore, duplicate candidates with evidence that you map to one shared component, a comparison of two scans, and reports in JSON, CSV and Markdown. It never edits source code and never merges anything. |
| **Design Copilot** | A rule-based assistant over this project. Ask about the design system or the scanned codebase and get answers that cite the scan and source paths; describe a component or a token change and get a proposal with a preview, the changed tokens and their dependencies, affected components and contrast impact, which you edit, accept or reject. Recommendations come from the audits, governance and Component Intelligence with their reasoning. No language model is used; every reply shows how the prompt was read. |
| **Quality** | Accessibility workspace covering the design system, generated components and the scanned codebase against WCAG 2.2 AA, with passes, warnings, failures, suggested fixes and a manual review checklist; and a design audit with scores, findings and fixes that can be applied and undone. |
| **Developer** | Token explorer, CSS variables, token JSON, Tailwind theme, React component sources and Markdown documentation. |
| **Code Studio** | Generates code, tokens and docs from component definitions with deterministic templates: React with TypeScript or JavaScript, or static HTML, styled with CSS, CSS Modules or Tailwind v4. A live preview at desktop, tablet and mobile widths with variant, size, state and theme pickers, beside a sandboxed preview of the exported files themselves. Checks for syntax, imports, undefined tokens, dependencies, unsupported output and accessibility; a diff against your last export; and ZIP downloads of one component or the whole system (tokens in five formats, theme helpers, components, docs and a package.json). It only downloads; it never writes to a connected repository. |
| **Manage** | Systems with version history and import, project settings, and Settings (defaults, export preferences, backup, restore and storage). |

Search across projects, pages, tokens, components, variants, component styles, codebase components, product modules, source files and documentation with Ctrl or Command and K. Results can be filtered by category and style, starred as favourites (Alt and F), and the most recently used come first.

Features by milestone, with what was and was not verified, are in [docs/FEATURE-MATRIX.md](docs/FEATURE-MATRIX.md).

## How it works

- **Engine** (`src/engine/`) is pure TypeScript. `generator.ts` turns a `GeneratorInput` into a `DesignSystem`. Colour scales are built in OKLCH (`color.ts`). `themes.ts` maps about 50 semantic tokens onto the scales for light and dark and picks shades that meet the requested WCAG contrast. `exporters.ts` emits CSS variables, design-token JSON, Tailwind themes and Markdown.
- **Store** (`src/store/designSystemStore.tsx`) holds every project in one reducer, autosaves to `localStorage` with a 600 ms debounce, keeps version snapshots, and reports save failures instead of losing them silently.
- **Workspace layer** (`src/workspace/`) holds what is not a design system: guarded storage with schema versioning, preferences, the activity log, backup and restore, and project list helpers.
- **Previews** are token driven. Anything showing a generated system is wrapped in `<DsPreview>`, which scopes its tokens as `--ds-*` custom properties; `src/styles/preview.css` reads only those variables, so edits, themes and exports stay in step.
- **Templates** (`src/templates/`) are configuration data run through the same generator, so they cannot drift from it. Tests require every template to pass the contrast audit in both themes.
- **Honesty rules** the app follows: prompt handling is keyword matching and says so; screenshot analysis is pixel measurement with stated confidence; nothing is sent to a server; the activity timeline is written only by the actions themselves.

## Codebase scanning

- **Static analysis only.** Source is parsed to a syntax tree with `@babel/parser` and never executed, imported or evaluated. `node_modules`, build output, generated files, minified files and assets are skipped before reading.
- **Three ways in.** A ZIP read in the browser, a public GitHub repository fetched from GitHub's API in a Web Worker, or the local scanner (`npm run scan-agent:build`, then `node dsg-scan.mjs . -o dsg-scan.json` in the project) whose JSON you import.
- **Private repositories use the local scanner.** The app has no backend, so it never asks for or stores GitHub credentials.
- **One engine** (`src/codebase/engine/`) runs in the worker and in the scanner. It analyses each file once per content hash, so a second scan only re-parses changed files, then links imports, usages, modules, duplicates and unused components.
- **Product components are summarised from source, not rendered,** because rendering them would mean running your code.
- **Supported:** React function, arrow, class, `forwardRef` and `memo` components in `.tsx .ts .jsx .js`; props from types, interfaces and destructuring; variants from union types, `cva` and object maps; `tsconfig` path aliases, workspace packages, barrels, lazy imports and route configs. Vue, Svelte, Astro and Angular files are listed as not analysed. Details and known imprecision are in [docs/FEATURE-MATRIX.md](docs/FEATURE-MATRIX.md) and `scanner-agent/README.md`.

## Data and privacy

Everything is kept in this browser's `localStorage` under keys starting with `dsg.`, plus three IndexedDB databases: `dsg-analyzer` for reference analyses and their thumbnails, `dsg-codebase` for codebase scans (the last 12), and `dsg-governance` for governance versions (the last 30). Governance rules, duplicate mappings, deprecation marks, value consolidation choices (`dsg.governance.consolidation.v1`, per scanned source) and the governance change history are small and live in `localStorage`. Copilot conversations and their proposals are kept in `localStorage` too (`dsg.copilot.conversations.v1`, the last 30 conversations), so backups include them. Code Studio keeps its settings, panel widths and the files of your last 40 exports (for the diff) in `localStorage` under `dsg.codestudio.`. Nothing leaves the device except font requests to Google Fonts and, when you ask for it, the fetch of a website you want to analyse or of a public GitHub repository you want to scan.

- **Backup:** Settings, Data, Download backup writes one JSON file with projects, versions, custom components, templates, settings and activity. Reference analyses, codebase scans and governance versions are not included; export versions from Governance, Versions.
- **Restore:** Import backup validates the file, shows what it contains, and either adds missing projects or replaces everything. A replace that fails part-way puts the previous data back.
- **Upgrades:** stored data carries a schema version. When the app upgrades it, a copy of the projects is kept first and listed under Settings, Data.
- **Storage limits:** browsers usually allow about 5 MB per site for `localStorage`. When a save fails the app says so, keeps your work in memory, and offers a retry.

## Known limitations

- **Website analysis** depends on the target site allowing cross-origin requests. Most sites do not, and the success path has not been exercised against a live site. Screenshot analysis is the reliable route.
- **Screenshot analysis** is approximate: text sizes and column counts can be misread, and only PNG input has been verified.
- **Figma:** the plugin has never been run inside Figma, variable-mapping edits are not read by the plugin, and sync is a two-way comparison of files rather than a live connection.
- **Generated code** (React components, CSS, HTML, Tailwind) is checked structurally and by tests on its text, not compiled or rendered in a consuming project.
- **The app's own interface** is light only. The "default theme" setting chooses the theme new systems open in.
- **Accessibility of the app itself** follows WCAG 2.2 AA in design and markup (roles, labels, focus management, contrast), but has not been tested with a screen reader or a full keyboard walkthrough.
- **Small screens:** every page fits a 375 px viewport without horizontal page scrolling, but the builders and wide tables are designed for desktop and scroll inside their panels on phones. Touch input has not been tested on a device.
- **No collaboration or sync between devices.** Moving work means exporting and importing a backup.

- **Codebase Intelligence** reads React and TypeScript only. Usage counts are static: components created inside factories, aliases defined only in bundler config, and props types from packages are missed or marked partial. Unused and duplicate lists are candidates with a confidence level, not verdicts. Public GitHub scans are subject to GitHub's anonymous rate limit.
- **Governance** works from a saved scan, so it is as current as the last scan. There is no webhook or schedule; comparing scans is something you start. Scans made before this release lack the facts it needs (no token definitions); the pages say so and ask for a rescan. Tailwind config files and runtime CSS-in-JS themes are not read, so values from them are graded possible or not seen. Stylesheet findings point to the file, not the line. Approve and apply changes only a design system token value, in this app, after saving a version. Value consolidation is a plan only: groups are suggestions from colour distance (OKLab) and size difference, and a scan made before style values were recorded has colours but no font sizes, weights or families.
- **Design Copilot** is keyword rules, not a language model: wording outside its phrase lists is reported as not understood rather than guessed. It changes only the design system in this app and the components saved in the Component Generator, always through a proposal; it never edits imported code. Contrast fix suggestions come from the accessibility audit and often recolour a background, so the proposal flags those and lets you leave them out. A model can be connected through a `ModelAdapter`, but none is bundled.
- **Code Studio** output comes from templates and is parsed to check it, never run. Tailwind output is refused for 7 of the 75 catalogue components (tabs, pagination, floating labels and gradient styles) because Tailwind would apply their rules in a different order than the stylesheet; the studio says why and offers plain CSS. HTML output is static, with no script, so tabs and menus do not switch or open. The system export includes saved components only. ZIPs are stored, not compressed. The Tailwind compiler (about 290 KB) loads only when Tailwind is chosen and relies on Tailwind's `__unstable__loadDesignSystem`, which may change between Tailwind releases. The exported packages have not been built in a real Vite, Next.js or Tailwind project.
- **Accessibility workspace** runs static checks. Passing them is not WCAG conformance; keyboard behaviour, focus order and screen reader output need the manual checklist.

## Technical debt

- Version snapshots store a full copy of the system in `localStorage`; moving them to IndexedDB would remove the main pressure on the 5 MB limit.
- The main JavaScript chunk is about 526 kB (158 kB gzipped). The icon library and the shell account for most of it; further splitting is possible.
- UI behaviour is verified by hand in a browser. There are no component or end-to-end tests; the 882 unit tests cover the engines, exporters, stores and data layer.
- Lint reports about 50 warnings, mostly fast-refresh export hints and state set inside effects.
- Exported CSS variable names are written literally in many places, which is why a custom variable prefix is not offered.

## Recommended next steps

1. Run the Figma plugin in Figma, fix what that reveals, and teach it to read the variable-mapping plan.
2. Add end-to-end tests for the critical flows: generate, edit a token, export, back up and restore.
3. Compile the generated React and CSS in a throwaway project as part of the test run.
4. Move version history to IndexedDB.
5. Test with a screen reader and on real phones and tablets, and fix what is found.
6. Offer a small local proxy for website analysis so it does not depend on CORS.

## Stack

React 19, TypeScript, Vite, Tailwind CSS v4, lucide-react. No other runtime dependencies. Tests use vitest; lint uses oxlint.
