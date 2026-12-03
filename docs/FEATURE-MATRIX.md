# Feature verification matrix

What exists, how far each feature goes, and how it was checked. A feature is not counted as done because its screen exists.

- **Milestones 1 to 7** were audited independently and read-only against commit `583f1f0`, from the code rather than from the build notes. That audit is reproduced below unchanged except where Milestone 8 altered a finding (listed under "Changes since the audit").
- **Milestone 8** rows were written by the session that built it, from checks it actually ran.

## Summary

| Milestone | Implemented | Partial | Not implemented | Rows |
|---|---|---|---|---|
| M1 Core generator | 23 | 2 | 0 | 25 |
| M2 Component Studio and Theme Builder | 35 | 6 | 1 | 42 |
| M3 Developer handoff | 38 | 8 | 0 | 46 |
| M4 Design intelligence | 40 | 12 | 0 | 52 |
| M5 Reference analyzer | 34 | 15 | 2 | 51 |
| M6 Component generator | 40 | 7 | 0 | 47 |
| M7 Figma workflow | 34 | 14 | 1 | 49 |
| M8 Productization and workspace | 83 | 11 | 1 | 95 |
| Product expansion: component intelligence and discovery | 58 | 6 | 2 | 66 |

## How things were checked

- **auto**: a vitest test exercises the logic. 783 tests in 35 files pass (`npm test`).
- **browser**: the behaviour was driven in the running app (Chromium, dev server) and its result read from the page or from storage. Clicks were mostly dispatched by script, so pointer and touch feel were not judged.
- **typecheck only**: compiles under `tsc -b`, never executed.
- **Never verified for any milestone:** real clipboard contents, native file-picker uploads, the contents of downloaded files on disk, screen readers, a full keyboard-only walkthrough, real phones or tablets, browsers other than Chromium, and the Figma runtime.

## Changes since the audit

- **Figma plugin builds.** `npm run build` in `figma-plugin/` emits `dist/code.js` and `dist/ui.html`. It has still never run in Figma.
- **Generator fix.** Link text could fall below 4.5:1 on the tinted selection fill for some brand colours (found by the template tests). `generateTheme` now picks the link shade against the tint. Existing saved systems are not changed; the design audit reports the pair if they have it.
- **Component renderer fix.** A CSS custom property was passed to React in camel case and dropped with a console error; it is now passed as written.
- **Generate page.** Pressing Enter in a text field no longer creates a system.
- **Responsive.** Tabs, segmented controls, page headers, card headers and several page layouts were changed so no page scrolls sideways at 375, 768 or 1024 px (41 routes swept at each width).
- **Systems.** Archived projects are marked and offer Restore instead of Open. `updatedAt` is no longer changed by favourite, archive or status.
- **Guidelines.** Sections can be deep linked (`#/guidelines?s=<id>`); the contents list uses the same active style as the rest of the app.
- **Token counts** on Home, Systems and the export pages use one rule.

## Product expansion · Component intelligence and discovery

Written by the session that built it, from checks it ran on 2026-12-03. "browser" rows were driven in Chromium against the dev server with three real scans: this repository through the local scanner (417 files, 383 components), a 64-file ZIP of part of it, and the public repository `alan2207/bulletproof-react` through GitHub (443 files, 297 components, three apps).

| Feature | Status | Evidence (path:symbol) | Tested | Limitations |
|---|---|---|---|---|
| **1. Product Codebase Analyzer** | | | | |
| ZIP upload | Implemented | codebase/zip.ts · scan.worker.ts:fromZip | auto: zip.test.ts · browser (64-file archive) | Read in the browser; ZIP64 and encrypted archives are rejected; 12,000 files or 80 MB of source at most; the file was injected by script, the native picker was not driven |
| Public GitHub repository | Implemented | codebase/github.ts · scan.worker.ts:fromGithub | browser (443 files) | Anonymous API, so GitHub's rate limit applies (hit once during testing; the message gives the reset time); 3,000 source files at most |
| Private repository through read-only authorization | Not implemented | — | — | By design: the app has no backend to hold a token, so it never asks for credentials. Private code goes through the local scanner |
| Local scanning agent | Implemented | scanner-agent/dsg-scan.ts · `npm run scan-agent:build` | built and run on this repository (0.37 s cold, 0.04 s with cache) · browser (import of its JSON) | Command line only; no watch mode; symlinks are not followed |
| Default exclusions (node_modules, build output, generated, assets) | Implemented | engine/excludes.ts:shouldReadPath | auto: engine.test.ts | — |
| Source is never executed | Implemented | engine/react/analyzer.ts (parse only) | auto: engine.test.ts (a file that would throw on import is analysed safely) | — |
| Component definitions (function, arrow, class, forwardRef, memo) | Implemented | engine/react/analyzer.ts | auto · spot-checked against source | Components declared inside another function and lowercase default exports are not detected |
| Exports, JSX usage, import resolution | Implemented | engine/link.ts · engine/resolve.ts | auto · nine usage counts on this repository compared with grep (eight equal, one differs by a `<Button` inside a template string, correctly not counted) | Aliases defined only in Vite or webpack config are not read; `@/` and `~/` resolve by convention with a warning |
| Lazy imports, route configs, HOC wrappers counted as usages | Implemented | engine/link.ts | auto | — |
| Module and route relationships | Implemented | engine/modules.ts | auto · browser | Folder heuristics; Next.js file routes only when Next is declared |
| Props and variants | Implemented | engine/react/props.ts | auto · read against source for Button, IconButton, SettingRow and the scanned repository's cva Button | Props types from packages, generics and mapped types give "partial" with a note (74 of 297 on the GitHub scan) |
| CSS and token references | Partial | engine/react/tokens.ts · engine/css.ts | auto | Tailwind class detection is a pattern heuristic capped at 60 per component; CSS-in-JS is not read |
| Unused components | Implemented | engine/link.ts (confidence low, medium, high, with a reason) | auto · browser | Candidates, not verdicts. Fixed during QA: pages re-exported by a Next.js route file were reported as unused with high confidence |
| Duplicate and similar components | Implemented | engine/duplicates.ts | auto · browser | Same name, same structure, or 80% overlap; very common shapes are capped with a warning |
| Inventory fields (name, file, type, export, usages, modules, dependencies, variants, props, tokens, status) | Implemented | pages/Codebase/InventoryPage.tsx · ComponentDetail.tsx | browser | — |
| Module mapping with clickable source references | Implemented | pages/Codebase/ModulesPage.tsx · codebaseUi.tsx:SourceRef | browser | Source links open GitHub only for GitHub scans; otherwise the path is copyable |
| Component gallery view | Implemented | InventoryPage.tsx (Table and Gallery) | browser (table); gallery view by script only | Source-based summary cards, never a rendered preview |
| Inventory table with search, filters, sort, paging | Implemented | InventoryPage.tsx | browser | — |
| Module usage map (list, matrix, find by component) | Implemented | ModulesPage.tsx | browser (list); matrix not inspected visually | — |
| Dependency visualization | Implemented | DependenciesPage.tsx | browser | SVG graph; keyboard and screen reader use of the nodes not verified |
| Duplicate report and unused report | Implemented | ReportsPage.tsx | browser | — |
| Export JSON, CSV, Markdown | Implemented | engine/report.ts | auto: report.test.ts · browser (contents read back: 383 components in each) | Files on disk not inspected |
| Incremental re-analysis | Implemented | engine/scan.ts (content-hash cache) · codebase/store.ts | auto · browser (64 of 64 and 443 of 443 files reused on a second scan) | Cache is per source and kept in IndexedDB |
| Compare scans | Implemented | engine/report.ts:diffScans · ComparePage.tsx | auto · browser | Warns when the two scans come from different sources |
| Unsupported languages reported | Implemented | engine/analyzers.ts · UNSUPPORTED_EXTENSIONS | auto | Vue, Svelte, Astro and Angular are listed, not analysed |
| Large projects | Partial | engine/__tests__/scale.test.ts | auto (1,542 generated files) · scanner on a generated 3,002-file project (0.87 s) | No real large product codebase was scanned; in-browser scans block nothing but hold the whole source in memory |
| **2. Component Discovery Gallery** | | | | |
| Gallery before the editor, 51 styles | Implemented | pages/ComponentGenerator/ComponentGalleryPage.tsx · component-generator/gallery/ | auto: gallery.test.ts (282 tests) · browser | — |
| Buttons (13), Navigation (7), Cards (8), Inputs (6), Other (17) | Implemented | gallery/{buttons,navigation,cards,inputs,other}.ts | auto · browser (all five categories) | One table style and one modal style |
| Actual rendered preview | Implemented | ComponentRenderer via galleryPreview | browser | Modals show their trigger; tooltips are held open; wide tables are cut off in the card |
| Style name, description, variants | Implemented | ComponentGalleryPage.tsx | browser | — |
| Light and dark preview | Implemented | ComponentGalleryPage.tsx | browser | — |
| Select and customize | Implemented | `#/cg-builder?gallery=<id>&variant=<name>` · useBuilder.ts | browser | — |
| Gallery, select, customize, preview, save | Implemented | ComponentBuilderPage.tsx (flow stepper) | browser (Gradient button: label edited, variant saved, component saved, CSS read back) | — |
| **3. Component Customization** | | | | |
| Colours, typography, width and height, padding, radius, borders, shadows | Implemented | builder/StyleFields.tsx (existing, token fields) | browser (label and variant); other fields not re-driven | — |
| Gradients | Implemented | builder/GradientField.tsx · tokenResolver.ts:gradientToCss | auto · browser (exported CSS uses `var(--…)` stops) | Linear and radial |
| Icons | Implemented | builder/PropertyEditor.tsx | auto | Icon set is the existing one |
| Hover, focus, active, disabled states | Implemented | render/stateStyles.ts · VariantEditor.tsx | auto · exported CSS has `:hover` and `:focus-visible` | Real pointer hover was not judged by eye |
| Everything tied to tokens | Implemented | TokenField.tsx · componentValidator.ts | auto | Inner looks of tabs, pagination, table and menu are fixed helper CSS, not editable per item |
| Valid React, TypeScript and CSS output | Partial | engine/codeGenerator.ts | auto (text of the output) | Not compiled in a consuming project, as before |
| Save custom styles as reusable variants | Implemented | VariantEditor.tsx (Save as variant, Save as preset) · store/stylePresetStore.ts | browser (variant); preset by auto only | Presets are per browser |
| **4. Accessibility Workspace** | | | | |
| Colour contrast | Implemented | accessibility/designSystem.ts · components.ts | auto · browser | Component contrast is measured at desktop width and default size |
| Keyboard navigation | Partial | accessibility/components.ts · engine/react/a11y.ts | auto | Static signs only (click handlers on non-interactive elements, positive tabindex); real key behaviour is on the manual checklist |
| Focus visibility | Implemented | ds-focus-ring-*, cmp-focus-* rules | auto · browser | CSS-in-JS in scanned code is not checked |
| Accessible names, form labels, image alt text | Implemented | cmp-control-name, cmp-form-label, cmp-image-alt and scanner rules | auto · browser | Silent when props are spread |
| Dialog semantics, heading hierarchy, interactive semantics, error messaging | Implemented | accessibility/components.ts · engine/react/a11y.ts | auto | Heading order reads source order, so exclusive branches can trigger it (warning only) |
| WCAG 2.2 AA mapping | Implemented | accessibility/wcag.ts | auto | — |
| Passed, warnings, failures, affected components, explanations, suggested corrections | Implemented | pages/Accessibility/{OverviewTab,FindingsView,FindingRow}.tsx | browser | Codebase findings list problems only; passes are not counted there |
| Manual review for what cannot be decided | Implemented | accessibility/manual.ts · ManualTab.tsx (22 items) | auto · browser (status saved, survives reload) | Scanner "manual" findings have no reviewer status |
| Navigate to affected components | Implemented | deep links to tokens, themes, builder, inventory and GitHub | browser (in), auto (out) | — |
| Review and apply fixes | Partial | FindingRow.tsx (before and after values, Apply) | auto | Apply was not clicked in a browser because it changes real project data |
| Export report (Markdown, CSV) | Implemented | accessibility/report.ts | auto · browser (menu) | — |
| **5. Global Component Search** | | | | |
| Generated components, component templates, codebase components, variants, tokens, modules, file paths | Implemented | search/searchIndex.ts | auto: searchIndex.test.ts · browser | Codebase results come from the scan in view only |
| Instant search | Implemented | search/CommandPalette.tsx | browser (about 6,000 items with a scan loaded) | Not measured on a very large scan |
| Category filters and style filters | Implemented | CommandPalette.tsx:FilterRow | auto · browser | Style filter applies to component styles |
| Recently used | Implemented | search/pins.ts | auto · browser (written on open) | The recents list itself was not read back visually |
| Favourites | Implemented | search/pins.ts · Alt+F or the preview button | auto · browser | Per browser |
| Keyboard shortcut | Implemented | Ctrl or Command and K (existing), arrows, Enter, Alt+F | browser | Filter chips are reached with Tab |
| Result previews | Implemented | CommandPalette.tsx:PreviewPane | browser | Rendered for the app's own components and styles; source facts for codebase components; hidden below 768 px |
| Direct navigation | Implemented | item hrefs | auto · browser | — |
| **6. Unified Component Intelligence** | | | | |
| Compare product components with design system components and gallery styles | Implemented | codebase/intelligence.ts · candidates.ts · pages/Codebase/IntelligencePage.tsx | auto: intelligence.test.ts · browser | Matching is by name, variants and rendered HTML; it cannot see behaviour |
| Existing component beside suggested equivalent | Implemented | IntelligencePage.tsx | browser | — |
| Similarity indicators | Implemented | intelligence.ts:compare | auto · browser | A strong match needs a shared name word or matching variants, not the role alone |
| Token differences | Partial | intelligence.ts:tokenDifferences | auto · browser | Hard-coded hex colours and CSS variables only; utility classes are named as not compared |
| Visual differences | Not implemented | — | — | Product components are never rendered, so there is nothing to compare visually; the page says so |
| Consolidation opportunities | Implemented | intelligence.ts (same-role groups) | auto · browser (count); list not inspected in detail | — |
| Review and accept individually, nothing replaced automatically | Implemented | IntelligencePage.tsx (Accept, Dismiss, Undo) · `dsg.codebase.reviews.v1` | browser | Decisions are a record and a Markdown plan; no code is changed |

## Milestone 8 · Productization and advanced workspace

| Feature | Status | Evidence (path:symbol) | Tested | Limitations |
|---|---|---|---|---|
| **1. Workspace dashboard** | | | | |
| Welcome section | Implemented | pages/Home/HomePage.tsx | browser | Greets by profile name; no time-of-day or usage insight |
| Recently opened projects | Implemented | HomePage.tsx (`recent`), store `set-active` stamps `meta.lastOpenedAt` | browser | Shown only when there are more open projects than the recents row holds, to avoid repeating the full list. Projects saved before M8 have no opened date until opened once |
| All projects | Implemented | HomePage.tsx · ProjectViews.tsx | browser | — |
| Total projects, tokens, components | Implemented | workspace/projects.ts:tokenCount · componentCatalog | browser | Component total is the built-in catalog plus custom components; the catalog is the same for every project |
| Available templates | Implemented | HomePage.tsx · templates/systemTemplates.ts | browser | Home lists the first five; the gallery has all |
| Recent activities | Implemented | HomePage.tsx · workspace/activity.ts | browser | Last six events |
| Quick action: Create new | Implemented | `#/generate?mode=scratch` · GeneratePage.tsx (`startMode`) | browser | — |
| Quick action: Generate from prompt | Implemented | `#/generate?mode=prompt` | browser | Keyword matching, as in M1 |
| Quick action: Import existing | Implemented | `#/systems?import=1` · SystemsPage.tsx | browser (dialog opens) | The file picker itself was not driven |
| Quick action: Analyze screenshot | Implemented | navigates to `analyze-image` | browser (navigation) | Analysis itself not re-run in M8 |
| Quick action: Browse templates | Implemented | navigates to `templates` | browser | — |
| Project card: name, brand preview, primary colour | Implemented | ProjectViews.tsx:ProjectCard (DsPreview of the system's own tokens) | browser | — |
| Project card: token count, component count, theme info | Implemented | ProjectViews.tsx · workspace/projects.ts | browser | Component count is the catalog size |
| Project card: last modified, status | Implemented | projects.ts:projectStatus | auto: workspace.test.ts · browser | Status is set by the user (Draft, In review, Published) or Archived; nothing derives it |
| Grid view and list view | Implemented | ProjectCard · ProjectTable · prefs `workspace.view` | browser | List view scrolls sideways inside its card on phones |
| Search, sorting, filtering | Implemented | projects.ts:filterProjects, sortProjects | auto: workspace.test.ts · browser | Filters: all, favourites, archived, status |
| **2. First-time onboarding** | | | | |
| Eight steps (welcome, what it does, method, category, style, colour, generate, workspace) | Implemented | components/onboarding/Onboarding.tsx | browser (template path in the dev app; brand path with all eight steps on a production build) | Prompt and scratch paths share the code but were not walked end to end |
| Skip, continue, back | Implemented | Onboarding.tsx (`skip`, `next`, `back`) | browser | Escape is treated as skip |
| Restart onboarding | Implemented | workspace/onboardingControl.ts · Settings, General | browser | — |
| Completion saved locally, not shown repeatedly | Implemented | prefs `onboarding` · storage.ts:FIRST_RUN | browser (reload after completing; genuine first run on a production build served from a separate origin with empty storage) | — |
| Focus moves to each step's heading | Implemented | Onboarding.tsx (`headingRef`) | browser | Not checked with a screen reader |
| **3. Template gallery** | | | | |
| Ten templates with real configuration (palette, type, density, radius, elevation, grid, component tokens, light and dark) | Implemented | templates/systemTemplates.ts | auto: systemTemplates.test.ts (63 tests: complete system, references resolve, contrast pairs pass in both themes, zero critical audit findings, valid CSS and JSON) | Semantic overrides are supported by the format but no shipped template uses them; themes come from the generator |
| Preview template | Implemented | pages/Templates/TemplatesPage.tsx (dialog with live preview, palette, facts) | browser | — |
| Search templates | Implemented | TemplatesPage.tsx (`visible`) | browser | — |
| Filter by category | Implemented | templateCategories | browser | Uses the product categories that have a template, plus My templates |
| Duplicate template | Implemented | templates/userTemplates.ts · TemplatesPage.tsx:duplicate | browser (duplicate, then delete) | Saved in this browser only |
| Customize template | Implemented | TemplatesPage.tsx (name, brand colour, density) | browser (panel opens, preview updates) · auto (customised build) | Three options, not every value; everything else is editable after creation |
| Create system from template | Implemented | buildTemplateSystem · store.addSystem | auto · browser | — |
| **4. Project management** | | | | |
| Create project | Implemented | Generate, templates, onboarding, blank, import | browser | — |
| Rename | Implemented | Home dialog · Project settings · store.renameSystem | browser (Project settings) | Home rename dialog not driven |
| Duplicate | Implemented | store `duplicate` | typecheck only in M8 (existing M1 behaviour, new metadata handling) | The copy drops favourite and archive state |
| Archive and restore | Implemented | store `archive`, `unarchiveSystem` | browser | The last open project cannot be archived |
| Delete with confirmation | Implemented | ConfirmDialog on Home and Project settings | browser (Home) | Removes saved versions too; not undoable |
| Search, sort | Implemented | see Dashboard | auto · browser | — |
| Favorite | Implemented | store.setFavorite | browser | Favourites lead every sort order |
| Project settings page and metadata (name, description, category, brand identity, created, modified, version) | Implemented | pages/Project/ProjectSettingsPage.tsx | browser (name, version validation, status) | Brand colour, style, typography and density are shown read only and changed by regenerating; category is metadata and does not regenerate |
| **5. Settings workspace** | | | | |
| General: app preferences (profile, reduced motion) | Implemented | pages/Settings/GeneralSection.tsx · index.css `[data-motion]` | typecheck only | Motion setting not observed in the browser |
| General: default workspace (landing page) | Implemented | useHashRoute.ts:landingRoute | browser (Home default) | Other landing choices not driven |
| General: default theme | Partial | workspace/defaults.ts | auto: workspace.test.ts | Sets the theme new systems open in. The app's own interface is light only |
| General: interface density | Implemented | index.css `[data-density]` (`--spacing`) | browser (row height 36 to 32 px) | Scales spacing utilities, not font sizes |
| Design system: token naming convention | Partial | engine/exportConfig.ts:applyKeyCase | auto: workspace.test.ts (aliases still resolve) · browser (JSON page) | Applies to the developer JSON exports only. CSS variables and Figma token files stay kebab-case |
| Design system: default typography | Implemented | defaults.ts:defaultInput | auto: workspace.test.ts | Used when a system is started from Home, onboarding or "reset to defaults"; the Generate form otherwise starts from the active system |
| Design system: default spacing scale | Partial | defaults.ts (density) | auto: workspace.test.ts | The spacing scale itself is fixed; the setting is the default density, which drives control sizes and layout |
| Design system: default radius scale | Implemented | defaults.ts:applyDefaults | auto: workspace.test.ts | Overrides the style's radius for generated and regenerated systems; templates keep theirs |
| Design system: component naming | Partial | codeGenerator.ts:componentFileBase | auto: workspace.test.ts (file names and index imports agree) | File naming of React components from the Component Generator only |
| Export: default export format | Implemented | TopBar.tsx · workspace/exportProject.ts | browser (default leads the Export menu and downloads the bundle) | — |
| Export: CSS naming convention | Partial | exporters.ts (typography utility class prefix) | auto: workspace.test.ts | A prefix for the utility classes. A custom-property prefix is not offered because variable names are literal throughout the exporters |
| Export: JSON format | Implemented | JsonPage.tsx · exportConfig (format, indentation) | auto · browser (naming on the JSON page) | — |
| Export: export preferences | Implemented | utilities by default, file-name prefix, record exports | auto (prefix, file names) | "Record exports" switch not driven in the browser |
| Workspace: grid or list view | Implemented | prefs `workspace.view` | browser | — |
| Workspace: default project view | Implemented | prefs `workspace.openView` | browser (Overview default) | Other choices not driven |
| Workspace: recently opened | Implemented | prefs `showRecent`, `recentCount` | typecheck only | — |
| Data: export all projects | Implemented | workspace/backup.ts:createBackup | auto · browser (created and parsed from live data without downloading) | The download itself was not triggered; analyses in IndexedDB are not included |
| Data: import backup | Implemented | backup.ts:parseBackup, restoreBackup · RestoreDialog.tsx | auto (validation, replace, rollback on failure) | The dialog and both restore modes were never driven in the browser |
| Data: clear local data | Implemented | backup.ts:clearLocalData · ClearDataDialog.tsx | typecheck only | Deliberately not run against existing data |
| Data: storage information | Implemented | storage.ts:storageUsage · StorageCard.tsx | auto · browser | Sizes are character counts times two; the 5 MB reference is typical, not measured |
| Preferences persisted locally | Implemented | workspace/prefs.ts | auto · browser | Invalid stored values fall back to defaults |
| **6. Global search** | | | | |
| Search systems and projects | Implemented | search/searchIndex.ts | auto: searchIndex.test.ts (15) · browser | Systems and projects are the same thing in this app |
| Search tokens | Implemented | searchIndex.ts (active system) | auto · browser | Active project only |
| Search components | Implemented | built-in catalog and custom components | auto · browser (built-in) | — |
| Search templates | Implemented | searchIndex.ts | auto · browser | — |
| Search documentation | Implemented | guideline sections | auto · browser | Section titles only, not body text |
| Keyboard shortcut | Implemented | AppShell.tsx (Ctrl or Command with K) | browser (Ctrl+K) | Command key not pressed on a Mac |
| Navigate to the actual location | Implemented | useHashRoute.ts:go · deep links for tokens, components, templates, guideline sections, settings | browser (each kind followed, including token to token on the same page) | — |
| Combobox keyboard and screen-reader semantics | Implemented | search/CommandPalette.tsx | browser (arrows, Enter, Escape, active descendant, live count) | Not checked with a screen reader |
| **7. Activity timeline** | | | | |
| Project creation, rename, duplicate, delete, archive | Implemented | store API wrappers call `logActivity` | browser | — |
| Token updates | Implemented | store/changeTracking.ts:timelineEntries | auto · browser (three edits folded into one entry) | Counts changes, not distinct tokens |
| Theme changes | Implemented | timelineEntries (`path@theme`) | auto | Not driven in the browser. Switching the preview theme is not recorded |
| Component creation and modification | Implemented | componentLibraryStore.ts | browser (create) | Update and delete entries not driven |
| Imports | Implemented | store.importSystem · timelineEntries (import, sync) | auto (classification) | No import was run in the browser in M8 |
| Exports | Implemented | utils/download.ts | browser (bundle of five files, downloads stubbed) | Copy to clipboard is not recorded |
| Audit results | Implemented | useAudit.ts | browser | — |
| Version snapshots and restoration | Implemented | store.saveVersion, restoreVersion · ActivityPage.tsx | browser (save, restore from the timeline) | Restore is offered while the snapshot still exists |
| No fake activity records | Implemented | events are appended only by the acting code; nothing is seeded | auto · browser (empty until used) | History before M8 is not reconstructed |
| **8. Design quality** | | | | |
| Product-wide UX and visual audit with refinements | Partial | see "Changes since the audit" | browser | Targeted fixes found during the sweep and by use, not a formal heuristic evaluation of all 41 routes |
| **9. Responsive** | | | | |
| Responsive sidebar and adaptive navigation | Implemented | AppShell.tsx (drawer below 768 px) · Sidebar.tsx (collapsible groups, icon rail) | browser | — |
| Tables, component playground, dialogs, overflow, type scaling | Partial | Tabs, SegmentedControl, Card, PageHeader and page fixes | browser (no sideways page scroll on 41 routes at 375, 768, 1024 px) | Wide tables and the builders scroll inside their panels and are cramped on phones. Type does not scale. Real devices and touch untested |
| **10. Performance** | | | | |
| Lazy loading | Implemented | App.tsx (every page), AppShell.tsx (search, onboarding) | build (main chunk 526 kB, 158 kB gzip) | — |
| localStorage usage and IndexedDB for large assets | Partial | activity writes debounced; analyses already in IndexedDB | auto (activity) | Version snapshots are still full copies in localStorage |
| Re-renders, memory leaks, unused dependencies | Not implemented | — | — | Not profiled or measured. Runtime dependencies are four packages, all used |
| **11. Data reliability** | | | | |
| Schema versioning | Implemented | workspace/storage.ts:ensureSchema | auto · browser (existing data stamped, copy kept) | — |
| Data migration | Implemented | generator.ts:migrateSystem · ensureSchema | auto (earlier milestones) · browser (two pre-M8 systems loaded unchanged) | The M8 upgrade only adds optional fields |
| Import validation | Implemented | systemIO.ts:parseSystemJson · backup.ts:parseBackup | auto | — |
| Backup creation and restoration | Implemented | workspace/backup.ts | auto · browser (creation only) | See Data rows |
| Error recovery | Implemented | store `load` (damaged project skipped, raw data set aside) · restore rollback | auto (set-aside, rollback) · browser (one damaged project among three) | — |
| Storage quota handling | Implemented | store `persist` · storage.ts:storageHealth · AppShell banner | auto (write failures) · browser (simulated quota error: banner, "Not saved", stored data untouched, retry succeeds) | Shrinks stored history to make room before giving up |
| **12. Error handling** | | | | |
| User-friendly errors and retry | Implemented | components/common/ErrorBoundary.tsx · storage banner | browser (app-level boundary seen after a hot-reload fault; storage retry) | The page-level boundary was not triggered in the browser |
| Error boundaries | Implemented | App.tsx (app and per page) | browser (app level) | — |
| Import, export and storage failure handling | Partial | parse errors shown inline; storage failures surfaced; clipboard failure toast | auto (import, storage) | A failed download cannot be detected by a web page |
| **13. Product identity** | | | | |
| Logo and icon | Implemented | components/layout/BrandMark.tsx · public/favicon.svg | browser | — |
| Empty states, loading indicators, notifications, navigation | Implemented | EmptyState, Suspense spinner, toasts, Sidebar | browser | — |
| Onboarding illustrations | Partial | Onboarding.tsx | browser | Uses the mark and icons; no illustrations were drawn, by choice |
| Documentation | Implemented | README.md · this file | — | — |
| **14 to 16. Audit, testing, deliverables** | | | | |
| Feature verification matrix | Implemented | this file | — | M1 to M7 audited independently; M8 by its builder |
| TypeScript, tests, lint, production build | Implemented | `npx tsc -b` clean · 337 tests pass · oxlint 0 errors · `vite build` succeeds · production build served with `vite preview`: 41 routes render with no console errors | run at the end of M8 | Lint has 50 warnings |
| Screenshot analysis, Figma plugin, component generation regression | Partial | route sweep (pages render) · plugin compiles | browser (render only) | Screenshot analysis and the builders were not re-run end to end in M8; their unit tests pass |

## Milestone 1 · Core generator

| Feature | Status | Evidence (path:symbol) | Tested | Limitations |
|---|---|---|---|---|
| **Generation modes** | | | | |
| Generate from prompt | Implemented | engine/promptHints.ts:extractPromptHints, applyHints · pages/Generate/GeneratePage.tsx:generate | auto: none · browser: no (this conversation) | Keyword matching only; no language understanding. Labelled as such in the UI |
| Generate from brand | Implemented | pages/Generate/ColorFields.tsx · ImageDrop.tsx · engine/generator.ts:generateDesignSystem | auto: none · browser: no | Logo colours come from a 96px 4-bit histogram |
| Generate from URL | Partial | pages/Generate/ModeBlocks.tsx (URL block) | auto: none · browser: no | URL is a reference label only. The page states the app cannot fetch or analyse a website. Real fetch attempt lives in M5 |
| Generate from screenshot | Partial | utils/imageColors.ts:extractDominantColors · pages/Generate/ImageDrop.tsx | auto: none · browser: no | Seeds dominant colours only; no typography, spacing or layout from the image |
| Generate from scratch | Implemented | pages/Generate/GeneratePage.tsx (mode `scratch`) · engine/generator.ts:createBlankSystem | auto: none · browser: no | — |
| Live preview while configuring | Implemented | pages/Generate/LivePreview.tsx · GeneratePage.tsx (useMemo over generateDesignSystem) | auto: none · browser: no | Regenerates the whole system per keystroke; no debounce seen |
| Update existing system from the form | Implemented | engine/generator.ts:regenerateSystem · store:replaceSystem | auto: none · browser: no | Manual edits to regenerated parts can be replaced |
| **Foundations** | | | | |
| Colour ramps 50–950 | Implemented | engine/color.ts:generateScale, generateNeutralScale | auto: indirect (intelligence/__tests__/auditEngine.test.ts runs rules on the example system) · browser: route sweep only | No direct unit test of the ramp generator |
| Colour editing (add, edit, delete family) | Implemented | components/color/familyActions.ts:updateFamily, deleteFamily, countReferences | auto: none · browser: yes (edit primary.800, persist, reset) | Only one shade edit was exercised |
| Typography scale and fonts | Implemented | engine/typography.ts:generateTypography, rescaleTypography, FONT_LIBRARY | auto: indirect (analyzer/__tests__/generateFromAnalysis.test.ts) · browser: route sweep only | Fonts are names from a fixed library; no font loading check |
| Spacing scale | Implemented | engine/tokens.ts:generateSpacing, DENSITY_SCALE | auto: indirect (auditEngine.test.ts) · browser: route sweep only | — |
| Radius scale | Implemented | engine/tokens.ts:generateRadius | auto: indirect · browser: route sweep only | — |
| Elevation (shadows) | Implemented | engine/tokens.ts:generateShadows | auto: indirect · browser: route sweep only | — |
| Semantic tokens | Implemented | engine/themes.ts:SEMANTIC_TOKEN_DEFS, generateTheme · engine/resolve.ts | auto: engine/__tests__/tokenModel.test.ts · browser: yes (theme edits) | — |
| Components (M1 previews) | Implemented | components/ui-library/* (superseded by M2 registry) | auto: none · browser: route sweep | See M2 for depth |
| Light and dark themes | Implemented | engine/themes.ts:generateTheme | auto: engine/__tests__/exporters.test.ts (both themes in CSS) · browser: yes | Dark theme contrast needed a later fix in themes.ts |
| Guidelines | Implemented | engine/guidelines.ts:generateGuidelines | auto: none · browser: route sweep | Template text filled from token values |
| **Export** | | | | |
| CSS export | Implemented | engine/exporters.ts:exportCss | auto: exporters.test.ts · browser: yes (Valid badge seen) | See M3 §2 |
| JSON export | Implemented | engine/exporters.ts:tokensJson, appTokensJson | auto: exporters.test.ts · browser: yes | See M3 §3 |
| Tailwind export | Implemented | engine/exporters.ts:exportTailwindV4, exportTailwindV3 | auto: exporters.test.ts (shape only) · browser: yes (page opened) | Never run through a Tailwind build |
| Markdown export | Implemented | engine/exporters.ts:exportMarkdown | auto: none direct · browser: yes (docs page) | — |
| **Architecture** | | | | |
| Deterministic generation, no fake AI | Implemented | engine/generator.ts · utils/id.ts (only `Math.random` use, as a fallback for ids) | auto: none for the generator (CG codegen has a determinism test) · browser: no | System ids and timestamps differ per run; token values do not. No test asserts generator determinism |
| Centralised state | Implemented | store/designSystemStore.tsx:useDesignSystem, updateActive, replaceSystem | auto: none · browser: yes | Later modules add their own stores (components, analyses, audit, figma) |
| localStorage persistence | Implemented | store/designSystemStore.tsx (`dsg.systems.v1`, `dsg.activeId.v1`, `dsg.versions.v1`) | auto: none · browser: yes (reload persistence) | No quota or corruption handling was verified |
| 12 original routes | Implemented | hooks/useHashRoute.ts · App.tsx (37 lazy routes now) | auto: none · browser: yes (13-route sweep, console clean) | Sweep checks render, not behaviour |

## Milestone 2 · Component Studio and Theme Builder

| Feature | Status | Evidence (path:symbol) | Tested | Limitations |
|---|---|---|---|---|
| **§1 Component library** | | | | |
| Buttons: Primary, Secondary, Tertiary, Ghost, Destructive, Icon | Implemented | components/ui-library/registry (primary, secondary, tertiary, ghost, destructive, icon-button) | auto: none · browser: yes | — |
| Button sizes S/M/L | Implemented | registry `sizes` on buttons | auto: indirect (auditEngine.test.ts size rules) · browser: yes | — |
| Button states Default/Hover/Active/Focus/Disabled/Loading | Implemented | registry:BUTTON_STATES · styles/preview.css | auto: indirect (component.missing-states rule) · browser: yes | States are forced by class in the showcase, not by real pointer or keyboard input |
| Form: Text input, Search, Textarea, Select | Implemented | registry (text-input, search-input, textarea, select) | auto: none · browser: yes | INPUT_STATES has no active or loading state |
| Form: Checkbox, Radio, Toggle | Implemented | registry (checkbox, radio, toggle) | auto: none · browser: yes | CHECK_STATES = default, hover, focus, disabled. Toggle has sm/md only |
| Form: Date input | Implemented | registry (date-input) | auto: none · browser: yes (render) | Native date field styled; no custom picker |
| Navigation: Tabs, Breadcrumbs, Pagination, Sidebar nav, Dropdown menus | Implemented | registry (tabs, breadcrumb, pagination, sidebar-navigation, dropdown-menu) | auto: none · browser: yes (dropdown render) | Static previews; menu is not operable in the studio |
| Data display: Cards, Badges, Avatars, Tables, Tooltips | Implemented | registry (card, badge, avatar, table, tooltip) | auto: none · browser: route sweep | Badge, avatar, table, tooltip have `states: []` (no state matrix) |
| Data display: Progress | Partial | registry (progress-bar under feedback) | auto: none · browser: route sweep | Filed under Feedback, not Data display. No states |
| Feedback: Alerts, Toasts, Dialogs, Modals, Skeletons | Implemented | registry (alert, toast, dialog, modal, skeleton) | auto: none · browser: route sweep | All have `states: []`. Dialog and modal are static pictures in the studio |
| State coverage across all components | Partial | registry state arrays | auto: none · browser: partial | Only buttons carry all six states. 10 of 30 components have no states |
| **§2 Per-component studio** | | | | |
| Live preview | Implemented | pages/Components/PlaygroundCard.tsx · components/common/DsPreview | auto: none · browser: yes | — |
| Variant, size, state selection | Implemented | pages/Components/OptionControls.tsx · ShowcaseCards.tsx | auto: none · browser: yes | Only where the registry defines them |
| Token references | Implemented | pages/Components/TokenUsageCard.tsx · ui-library/usage.ts:componentUsageMap | auto: none · browser: yes | Declared in the registry by hand; not derived from the CSS |
| Copy CSS | Implemented | ui-library/css.ts:componentCss · pages/Components/CodePanel.tsx | auto: none · browser: yes (CSS tab content, "Copied" label) | Cuts rules out of preview.css by selector; clipboard contents not verified |
| Copy component code | Partial | ui-library/react.ts:toReactComponent · markup.ts:toMarkup | auto: none · browser: tab seen | Static JSX and HTML snippets, not a reusable component with props. Never compiled |
| Reset to defaults | Implemented | pages/Components/ComponentsPage.tsx | auto: none · browser: yes | Resets studio options, not tokens |
| Detail panel | Implemented | pages/Components/ComponentsPage.tsx · ComponentRail.tsx | auto: none · browser: yes | — |
| Token change updates dependents | Implemented | DsPreview `--ds-*` variables · styles/preview.css | auto: tokenModel.test.ts (component tokens as CSS vars) · browser: yes | — |
| No independent hardcoded styles | Implemented | styles/preview.css · intelligence rule component.hardcoded-color | auto: auditEngine.test.ts · browser: n/a | Rule only inspects preview.css |
| **§3 Playground** | | | | |
| Change props, variants, sizes | Implemented | pages/Playground/PlaygroundPage.tsx · usePlaygroundState.ts | auto: none · browser: yes | — |
| Modify colours | Partial | pages/Playground/ColorTokensPanel.tsx (updateActive) | auto: none · browser: yes | Edits the real active theme, not a sandbox. Changes leak to the whole system |
| Preview states | Implemented | PlaygroundPage.tsx | auto: none · browser: yes | Forced states only |
| Light/dark switch and compare | Implemented | PlaygroundPage.tsx (compare) | auto: none · browser: yes | — |
| View CSS | Implemented | pages/Components/useComponentCode.ts | auto: none · browser: yes | — |
| Copy React | Partial | ui-library/react.ts | auto: none · browser: label only | Same static snippet as the studio |
| Uses real components | Implemented | registry render functions shared by studio and playground | auto: none · browser: yes | "Real" means the same preview markup, not exported React components |
| **§4 Theme Builder** | | | | |
| Light and dark themes | Implemented | pages/Themes/ThemesPage.tsx | auto: none · browser: yes | — |
| Create custom theme | Implemented | ThemesPage.tsx:createTheme · ThemeDialogs.tsx | auto: none · browser: no (duplicate was exercised, create not recorded) | — |
| Duplicate theme | Implemented | ThemesPage.tsx:duplicateTheme | auto: none · browser: yes | — |
| Edit theme tokens | Implemented | pages/Themes/SemanticEditor.tsx | auto: none · browser: yes | — |
| Delete theme | Implemented | ThemesPage.tsx:deleteTheme | auto: none · browser: yes | — |
| 14 named semantic tokens | Partial | pages/Themes/ThemeEssentials.tsx | auto: none · browser: yes | The 14 are labels over the existing larger token contract, not 14 dedicated tokens |
| **§5 Live theme preview** | | | | |
| Buttons, inputs, cards, navigation, tables, alerts, dialogs | Implemented | pages/Themes/ThemePreview.tsx | auto: none · browser: yes | One static composition with role="img"; not interactive |
| Immediate update | Implemented | DsPreview variables | auto: none · browser: yes | — |
| Contrast in both themes | Implemented | components/tokens/contrast.ts:auditTheme, AUDIT_PAIRS · pages/Themes/ContrastAudit.tsx | auto: exporters.test.ts (a11y engine, not this file) · browser: yes | 11 fixed pairs. Decorative pairs have no floor by decision |
| **§6 Integration** | | | | |
| No duplicate tokens, shared semantic refs | Implemented | engine/tokenModel.ts:buildTokenIndex | auto: tokenModel.test.ts · browser: n/a | — |
| No hardcoded brand colours | Implemented | styles/preview.css | auto: auditEngine.test.ts (hardcoded-color rule) · browser: n/a | App chrome itself uses Tailwind colours, outside the rule |
| Persistent config, localStorage sync | Implemented | usePlaygroundState.ts (`dsg.playground.v1`) · store | auto: none · browser: yes (reload) | — |
| Preserve existing systems | Implemented | engine/generator.ts:migrateSystem | auto: tokenModel.test.ts (migration tests) · browser: yes | — |
| **§7 Visual direction** | | | | |
| Dark navy sidebar | Not implemented | components/layout/Sidebar.tsx (`bg-surface/70`, light) | n/a | Deliberately not adopted; light frosted sidebar kept by recorded decision |
| Purple accent | Implemented | Sidebar.tsx, accent tokens in app theme | auto: none · browser: yes | — |

## Milestone 3 · Developer handoff and documentation

| Feature | Status | Evidence (path:symbol) | Tested | Limitations |
|---|---|---|---|---|
| **§1 Token Explorer** | | | | |
| Tiers primitive, semantic, component | Implemented | engine/tokenModel.ts:buildTokenIndex | auto: tokenModel.test.ts · browser: yes | Adds a fourth tier, custom |
| 10 categories (Colors … Z-index) | Implemented | tokenModel.ts:TOKEN_CATEGORIES (13 incl. Layout, Components, Custom) | auto: tokenModel.test.ts · browser: yes | — |
| Search and filter by category | Implemented | pages/Tokens/TokensPage.tsx · TokenTable.tsx | auto: none · browser: yes | — |
| Edit values | Implemented | engine/tokenEdits.ts:setTokenValue (16 source kinds), validateTokenValue | auto: indirect (figma sync and history tests call it) · browser: yes | No dedicated tokenEdits test |
| Rename tokens | Partial | pages/Tokens/TokenInspector.tsx (rename only when `tier === 'custom'`) · tokenEdits.ts:updateCustomToken | auto: none · browser: no | Generated tokens cannot be renamed. Spec did not limit rename to custom tokens |
| Add custom token | Implemented | tokenEdits.ts:addCustomToken · pages/Tokens/AddTokenDialog.tsx | auto: none · browser: yes | — |
| Delete custom token | Implemented | tokenEdits.ts:deleteCustomToken | auto: none · browser: yes | — |
| Copy values | Implemented | components/common/CopyButton.tsx | auto: none · browser: label only | Clipboard contents not verified |
| Show relationships | Implemented | tokenModel.ts (references, referencedBy) · TokenInspector.tsx | auto: tokenModel.test.ts · browser: yes | — |
| Reset to generated | Implemented | tokenEdits.ts:generatedSystem, generatedValueFor | auto: none · browser: yes (reset after edit) | — |
| **§2 CSS export** | | | | |
| Light and dark theme blocks | Implemented | engine/exporters.ts:exportCss | auto: exporters.test.ts · browser: yes | — |
| Scales, semantic, typography, spacing, radius, shadow tokens | Implemented | exporters.ts:exportCss (categories) | auto: exporters.test.ts · browser: yes | — |
| Component tokens | Implemented | exporters.ts:exportComponentCss | auto: exporters.test.ts, tokenModel.test.ts · browser: yes | — |
| Code preview with syntax highlighting | Implemented | utils/highlight.tsx · CopyButton.tsx:CodeBlock | auto: none · browser: yes | Regex highlighter, six languages; switched off above 4000 lines |
| Copy all, download | Implemented | CopyButton.tsx:CopyButton, DownloadButton | auto: none · browser: label and toast only | File on disk and clipboard never inspected |
| Individual category export | Implemented | exportCss(ds, {categories}) · pages/Export/CssPage.tsx | auto: exporters.test.ts · browser: yes (chips) | — |
| Valid, organised output | Partial | exporters.ts:validateCss | auto: exporters.test.ts · browser: yes ("Valid" badge) | Structural check (braces, declarations), not a CSS parser. "Valid" overstates it |
| **§3 JSON export** | | | | |
| Fields: name, value, type, description, category, references | Implemented | exporters.ts:appTokensJson | auto: exporters.test.ts · browser: yes | — |
| App format and W3C format | Implemented | exporters.ts:tokensJson, appTokensJson | auto: exporters.test.ts · browser: yes | W3C draft format; not checked against an external validator |
| Validate before export | Implemented | exporters.ts:validateTokensJson | auto: exporters.test.ts · browser: yes ("Valid · 230 tokens") | Own validator only |
| **§4 Tailwind export** | | | | |
| Colors, fonts, sizes, spacing, radius, shadows, breakpoints | Implemented | exporters.ts:exportTailwindV4, exportTailwindV3 | auto: exporters.test.ts (shape) · browser: page opened | — |
| Real Tailwind version syntax | Partial | exportTailwindV4 (`@theme inline`) · exportTailwindV3 (config object) | auto: shape assertions only · browser: no | Never compiled by Tailwind v3 or v4 |
| **§5 Component code export** | | | | |
| Buttons, Inputs, Cards, Badges, Alerts, Navigation, Dialogs | Implemented | engine/componentSource.ts:COMPONENT_SOURCE_FILES (7 components + cx, index, README) | auto: exporters.test.ts (non-empty, ds- classes) · browser: page opened | — |
| Token usage, variants, accessible states, TypeScript | Partial | componentSource.ts (static template strings) | auto: string checks only · browser: no | Never type-checked, compiled or rendered. Accessibility of the output is unverified |
| Dedicated preview panel | Implemented | pages/Export/CodePage.tsx | auto: none · browser: yes | — |
| **§6 Documentation** | | | | |
| 12 sections (Introduction … Developer implementation) | Implemented | engine/guidelines.ts (12 section ids) | auto: none · browser: yes | — |
| Edit sections | Implemented | pages/Guidelines/GuidelineSectionCard.tsx | auto: none · browser: no (not recorded) | — |
| Preview, copy Markdown, download Markdown | Implemented | pages/Export/DocsPage.tsx · GuidelinesPage.tsx | auto: none · browser: page opened | — |
| Updates when the system changes | Partial | guidelines.ts:effectiveGuidelines | auto: none · browser: no | An edited section is frozen until reset; it no longer follows token changes |
| **§7 Accessibility auditor** | | | | |
| WCAG contrast for text | Implemented | engine/a11y.ts:auditAccessibility (kind text) | auto: exporters.test.ts · browser: yes | — |
| Large text checks | Implemented | a11y.ts (kind large-text) | auto: indirect · browser: yes | One check |
| Light and dark audits | Implemented | a11y.ts per theme · pages/Accessibility/AccessibilityPage.tsx | auto: exporters.test.ts · browser: yes | — |
| Semantic colour warnings | Implemented | a11y.ts (kind semantic) | auto: indirect · browser: yes | — |
| Missing focus-state warnings | Partial | a11y.ts (kind focus, 2 checks) | auto: none direct · browser: page opened | Checks focus-ring token contrast; cannot detect a component that lacks a focus style |
| Disabled-state checks | Partial | a11y.ts (kind disabled, 1 check) | auto: none direct · browser: page opened | Informational only; no floor |
| Pass / warning / fail and suggestions | Implemented | a11y.ts · AccessibilityPage.tsx (apply suggestion) | auto: exporters.test.ts (working suggestion) · browser: page opened | Apply-suggestion click not recorded in browser QA |
| No compliance claim | Implemented | a11y.ts:a11yReportMarkdown copy | auto: none · browser: yes | — |
| **§8 System management** | | | | |
| Create, rename, duplicate, delete | Implemented | pages/Systems/SystemsPage.tsx · store | auto: none · browser: partial (route, versions) | Rename, duplicate, delete of systems not individually recorded |
| Save, export JSON | Implemented | engine/systemIO.ts:exportSystemJson | auto: exporters.test.ts (round trip) · browser: no | — |
| Import JSON | Implemented | systemIO.ts:parseSystemJson · SystemsPage.tsx (file input + paste) | auto: exporters.test.ts · browser: no | File-picker import never exercised |
| Version history, timestamped snapshots | Implemented | store (saveVersion, `dsg.versions.v1`) | auto: none · browser: yes | — |
| Rollback | Implemented | store:restoreVersion (auto "Before rollback" version) | auto: none · browser: yes | — |
| **§9 Handoff dashboard** | | | | |
| Total tokens, components, themes, last updated | Implemented | pages/Handoff/HandoffPage.tsx | auto: none · browser: yes | — |
| Accessibility summary | Implemented | HandoffPage.tsx · a11y.ts | auto: none · browser: yes | — |
| Export options | Implemented | HandoffPage.tsx · exporters.ts:EXPORTS, BUNDLE | auto: none · browser: yes | "Bundle" is several downloads, not a zip |
| Health overview | Partial | pages/Intelligence/HealthSummaryCard.tsx | auto: none · browser: yes | Shows the last stored audit; empty until an audit has been run |

## Milestone 4 · Design system intelligence

| Feature | Status | Evidence (path:symbol) | Tested | Limitations |
|---|---|---|---|---|
| **§1 Dashboard** | | | | |
| Sidebar section "Design Intelligence" | Partial | components/layout/navigation (one item under "Quality") | auto: none · browser: yes | One nav item, not a section |
| Scores: overall, token consistency, colour accessibility, typography, components, reusability, coverage | Implemented | intelligence/engine/healthScore.ts:computeScores | auto: auditEngine.test.ts · browser: yes | Weights are author-chosen, not validated |
| Issue counts, critical, warnings, opportunities | Implemented | pages/Intelligence/views/OverviewView.tsx | auto: auditEngine.test.ts · browser: yes | — |
| Last audit timestamp | Implemented | pages/Intelligence/useAudit.ts (`dsg.audit.v1`) | auto: none · browser: yes | — |
| Charts | Partial | pages/Intelligence/ScoreVisuals.tsx:ScoreRing, ScoreBar | auto: none · browser: yes | Rings and bars only; no trend over time |
| **§2A Colour checks** | | | | |
| Duplicate colours | Implemented | rules/colorRules.ts `color.duplicate-shade` | auto: auditEngine.test.ts · browser: n/a | — |
| Near-duplicate colours | Partial | `color.near-duplicate-shade` | auto: auditEngine.test.ts | Compares within one family only |
| Missing semantic colours | Implemented | `color.missing-semantic-token` | auto: auditEngine.test.ts | — |
| Inconsistent scales | Implemented | `color.scale-not-monotonic` | auto: auditEngine.test.ts | Lightness order only |
| Incorrect semantic mappings | Implemented | `color.semantic-mapping` | auto: auditEngine.test.ts | — |
| Insufficient contrast | Implemented | `color.contrast` · utils/colorContrast.ts | auto: auditEngine.test.ts | — |
| Missing interactive states | Implemented | `color.missing-interactive-state` | auto: auditEngine.test.ts | — |
| Inconsistent brand usage | Partial | `color.brand-unused` | auto: auditEngine.test.ts | Reinterpreted as "brand colour not referenced" |
| **§2B Typography checks** | | | | |
| Missing or poor hierarchy | Partial | rules/typographyRules.ts `type.hierarchy-inversion` | auto: auditEngine.test.ts | One rule for two spec items; detects inversions, not absent levels |
| Inconsistent sizes and scale | Partial | `type.off-scale-size` | auto: auditEngine.test.ts | One rule for two spec items |
| Missing line-height | Implemented | `type.missing-line-height` | auto: auditEngine.test.ts | — |
| Inconsistent weights | Implemented | `type.weight-inconsistency` | auto: auditEngine.test.ts | — |
| Duplicate typography tokens | Implemented | `type.duplicate-style` | auto: auditEngine.test.ts | — |
| **§2C Spacing checks** | | | | |
| Inconsistent spacing | Implemented | rules/spacingRules.ts `spacing.inconsistent-progression` | auto: auditEngine.test.ts | — |
| Duplicate spacing | Implemented | `spacing.duplicate` | auto: auditEngine.test.ts | — |
| Unused spacing | Partial | `spacing.unused` · utils/tokenUsage.ts | auto: auditEngine.test.ts | "Used" means referenced in preview.css or the registry only |
| Arbitrary values | Implemented | `spacing.arbitrary-value` | auto: auditEngine.test.ts | — |
| Missing scale | Implemented | `spacing.missing-scale` | auto: auditEngine.test.ts | — |
| Inconsistent patterns | Partial | `spacing.off-grid` | auto: auditEngine.test.ts | Reinterpreted as off-grid values |
| **§2D Radius and elevation** | | | | |
| Duplicate radius, excessive radius variations | Implemented | `radius.duplicate`, `radius.excessive-variation` | auto: auditEngine.test.ts | — |
| Inconsistent shadows, missing elevation hierarchy | Implemented | `shadow.not-increasing`, `shadow.missing-hierarchy` | auto: auditEngine.test.ts | Shadow strength is a parsed heuristic |
| **§2E Component checks** | | | | |
| Hardcoded colours | Implemented | rules/componentRules.ts `component.hardcoded-color` | auto: auditEngine.test.ts | Sees preview.css only, not generated or user components |
| Missing variants | Implemented | `component.missing-variants` | auto: auditEngine.test.ts | — |
| Missing disabled and focus states | Implemented | `component.missing-states` | auto: auditEngine.test.ts | Breadcrumb exempt from disabled. Reads registry declarations, not real behaviour |
| Inconsistent button sizes, input heights | Implemented | `component.inconsistent-sizes`, `component.inconsistent-input-heights` | auto: auditEngine.test.ts | — |
| Missing accessibility attributes | Partial | `component.focus-ring-undeclared` | auto: auditEngine.test.ts | Reinterpreted. No check of roles, labels or ARIA |
| Not connected to tokens | Implemented | `component.broken-token` | auto: auditEngine.test.ts | — |
| **§2F Semantic token checks** | | | | |
| Unused tokens | Partial | rules/tokenRules.ts `tokens.unused` | auto: auditEngine.test.ts | Same usage proxy as spacing |
| Missing and broken references | Implemented | `tokens.broken-reference` | auto: auditEngine.test.ts | One rule for two spec items |
| Duplicate mappings | Partial | `tokens.duplicate-text-mapping` | auto: auditEngine.test.ts | Text tokens only |
| Naming | Implemented | `tokens.naming`, `tokens.hardcoded-value` | auto: auditEngine.test.ts | — |
| **§3–§4 Issues and recommendations** | | | | |
| Severity and issue fields | Implemented | intelligence/types/audit.types.ts · utils/issue.ts | auto: auditEngine.test.ts · browser: yes | — |
| Rule-based recommendations | Implemented | engine/recommendationEngine.ts | auto: auditEngine.test.ts · browser: yes | — |
| Issues list with filters | Implemented | views/IssuesView.tsx | auto: none · browser: yes | — |
| **§5–§8 Analyzers** | | | | |
| Token consistency table and relationships | Implemented | views/TokensView.tsx · utils/tokenUsage.ts | auto: auditEngine.test.ts (engine) · browser: page opened | Usage column is the proxy above |
| Colour intelligence: ratios, AA, AAA, light, dark, replacements | Implemented | views/ColorView.tsx · engine/colorAuditor.ts | auto: auditEngine.test.ts · browser: page opened | No compliance claim, as required |
| Typography intelligence | Implemented | views/TypographyView.tsx · engine/typographyAuditor.ts (`type.body-readability`) | auto: auditEngine.test.ts · browser: page opened | — |
| Component auditor with navigation | Implemented | views/ComponentsView.tsx (links to studio and playground) | auto: none · browser: page opened | Links not click-tested |
| **§9 Health report** | | | | |
| 11 sections | Implemented | intelligence/report.ts:healthReportMarkdown | auto: report.test.ts · browser: page opened | — |
| Copy, Markdown, JSON, run again | Implemented | views/ReportView.tsx · report.ts:healthReportJson | auto: report.test.ts · browser: label only | — |
| **§10 Quick fix** | | | | |
| Review current vs proposed with explanation | Implemented | engine/applyFix.ts:describeFix, fixPreview | auto: auditEngine.test.ts · browser: yes | — |
| Apply | Implemented | applyFix.ts:applyFix (10 fix kinds) | auto: auditEngine.test.ts · browser: yes (one fix) | Many rules have no automatic fix |
| Ignore, dismiss | Implemented | useAudit.ts (ignore, unignore, dismiss, restoreDismissed) | auto: none · browser: no (not recorded) | — |
| Undo last fix, never silent | Implemented | useAudit.ts:undo | auto: none · browser: yes | Single-level undo |
| **§11–§14 Structure and QA** | | | | |
| Eight pages | Partial | pages/Intelligence/views/* (8 views behind `?v=`) | auto: none · browser: yes | One route with tabs, not eight pages or nav entries |
| Architecture file list | Implemented | intelligence/engine/*, rules/*, types/*, utils/* | n/a | Extra files: applyFix.ts, report.ts, utils/issue.ts. No separate radius rules file |
| QA with inconsistent fixtures | Implemented | intelligence/__tests__/fixtures.ts | auto: auditEngine.test.ts (32 cases) | Fixtures are synthetic |

## Milestone 5 · Website and screenshot analyzer

| Feature | Status | Evidence (path:symbol) | Tested | Limitations |
|---|---|---|---|---|
| **§1 Navigation** | | | | |
| "Reference Analyzer" section with 4 entries | Implemented | components/layout/navigation | auto: none · browser: yes | — |
| **§2 Website analyzer** | | | | |
| URL input and validation | Implemented | analyzer/engine/websiteAnalyzer.ts:validateUrl | auto: analyzer/__tests__/websiteAnalyzer.test.ts · browser: yes | — |
| Analyze, loading, progress | Partial | pages/Analyzer/AnalyzeWebsitePage.tsx | auto: none · browser: yes (failure path) | Busy state only; no staged progress for websites |
| A: inspect HTML and CSS of an accessible site | Partial | websiteAnalyzer.ts:corsFetchAdapter (fetch + DOMParser + linked CSS) | auto: none · browser: no | Success path has never run against any site. Reads declared values in text only |
| A: computed styles | Not implemented | corsFetchAdapter sets `computed: false` | auto: none · browser: no | Only the optional local-service adapter could supply them, and no service ships |
| A: colours, typography, layout properties, patterns | Partial | websiteAnalyzer.ts (colour, font, size, radius, container counts) | auto: none · browser: no | Frequency lists of declarations; no pattern or component detection for websites |
| B: blocked site explanation | Implemented | websiteAnalyzer.ts (CORS message) | auto: none · browser: yes (example.com) | Cannot tell CORS from other network failures except offline |
| B: offer screenshot and manual entry | Implemented | AnalyzeWebsitePage.tsx (buttons, ManualForm) | auto: none · browser: buttons seen, manual form not submitted | — |
| C: adapter interface | Partial | websiteAnalyzer.ts:adapters, localServiceAdapter | auto: none · browser: no | Local-service adapter is an untested stub; response is trusted without validation |
| **§3 Screenshot upload** | | | | |
| PNG, JPG, JPEG, WebP | Partial | analyzer/utils/imageProcessing.ts:ACCEPTED_TYPES, validateImage | auto: none (tests use synthetic rasters) · browser: PNG only | JPG and WebP decoding never exercised |
| Drag and drop | Implemented | analyzer/components/ImageUploader.tsx:onDrop | auto: none · browser: yes (programmatic DataTransfer) | Not a real user drag |
| File picker | Implemented | ImageUploader.tsx (file input, multiple) | auto: none · browser: no | Native picker never exercised |
| Preview, multiple, remove, dimensions | Implemented | ImageUploader.tsx · imageProcessing.ts:dimensionsOf | auto: none · browser: yes | — |
| Validation (type, 15 MB) | Implemented | imageProcessing.ts:validateImage, MAX_BYTES | auto: none · browser: no | — |
| Progress | Implemented | analyzer/analyzeFiles.ts (onProgress) · components/AnalysisProgress.tsx | auto: none · browser: yes | Runs on the main thread with frame yields; no worker |
| Local processing only | Implemented | analyzeFiles.ts (canvas, no network) | auto: n/a · browser: yes | — |
| **§4 Colour extraction** | | | | |
| Sampling, quantization, RGB→HSL | Implemented | engine/colorExtractor.ts:extractPalette · utils/colorConversion.ts | auto: imageAnalyzer.test.ts · browser: yes | 32³ bins, 600k sample target |
| Clustering, duplicate detection, similar grouping | Implemented | engine/colorCluster.ts:clusterColors (OKLab) | auto: imageAnalyzer.test.ts · browser: yes | — |
| Dominant, accent, neutral, background, surface, text candidates | Implemented | colorExtractor.ts:buildPalette (groups, suggestions) | auto: imageAnalyzer.test.ts · browser: yes | Heuristic roles |
| HEX, RGB, HSL, frequency, percentage | Implemented | types:ExtractedColor · components/ColorExtractionPanel.tsx | auto: imageAnalyzer.test.ts · browser: yes | — |
| Select, edit, remove, merge, assign roles | Implemented | ColorExtractionPanel.tsx (setRole, setValue, remove, merge, restore) · analyzer/effective.ts | auto: generateFromAnalysis.test.ts (edits applied) · browser: no | None of these edits were exercised in a browser |
| Generate shades | Partial | ColorExtractionPanel.tsx (ramp preview) | auto: none · browser: no | Preview of the ramp the generator would build; not stored on the analysis |
| Confidence | Implemented | utils/confidenceCalculator.ts · components/ConfidenceBadge.tsx | auto: imageAnalyzer.test.ts · browser: yes | Scores are heuristic, not calibrated |
| Primary is not simply the most frequent colour | Implemented | colorExtractor.ts (accent share × contrast) | auto: imageAnalyzer.test.ts · browser: yes | — |
| **§5 Typography estimation** | | | | |
| Text regions and sizes | Partial | engine/typographyEstimator.ts:estimateTypography | auto: imageAnalyzer.test.ts · browser: yes | Known error: about 11px for 16px synthetic text, about 4px on 800px captures |
| Hierarchy | Implemented | typographyEstimator.ts:buildLevels | auto: imageAnalyzer.test.ts · browser: yes | Inherits the size error |
| Font appearance, weight, line-height | Partial | typographyEstimator.ts (appearance guess) | auto: imageAnalyzer.test.ts · browser: yes | Stroke-shape guess; family cannot be known from pixels |
| Confidence | Implemented | components/TypographyAnalysisPanel.tsx | auto: none · browser: yes | — |
| Computed website fonts take priority | Partial | analyzer/generateFromAnalysis.ts:proposeMapping | auto: generateFromAnalysis.test.ts · browser: no | Uses declared families from a website record. Screenshot and website are separate records, so nothing is merged |
| **§6 Layout analysis** | | | | |
| Container width, margins | Implemented | engine/layoutAnalyzer.ts:analyzeLayout | auto: imageAnalyzer.test.ts · browser: yes | — |
| Vertical spacing and scale | Implemented | layoutAnalyzer.ts:spacingScale | auto: imageAnalyzer.test.ts · browser: yes | — |
| Columns and grid | Partial | layoutAnalyzer.ts (columns, gutter) | auto: imageAnalyzer.test.ts · browser: yes | Recorded miss: 2 columns reported for a 3-column synthetic page |
| Alignment, card dimensions, density | Implemented | types:LayoutAnalysis · components/LayoutAnalysisPanel.tsx | auto: imageAnalyzer.test.ts · browser: yes | — |
| Manual correction | Partial | LayoutAnalysisPanel.tsx (container, columns, gutter, margins) | auto: none · browser: no | Spacing scale, alignment, density and cards cannot be corrected |
| **§7 Component detection** | | | | |
| Buttons, cards, inputs, navbars, sidebars, headers, containers, tables | Partial | engine/componentDetector.ts:detectComponents, findRepeated | auto: imageAnalyzer.test.ts · browser: yes | Rectangle segmentation classified by size and position. Only synthetic images and two low-resolution captures were tried |
| Manual classification | Implemented | components/ComponentDetectionPanel.tsx (kind select) | auto: none · browser: no | — |
| **§8 Style classification** | | | | |
| Nine classes with explanations | Implemented | engine/styleClassifier.ts:classifyStyle | auto: imageAnalyzer.test.ts · browser: yes | Metric thresholds; no ground truth |
| **§9 Results** | | | | |
| Tabs: Overview, Colors, Typography, Spacing & Layout, Components, Insights | Implemented | pages/Analyzer/AnalysisResultsPage.tsx | auto: none · browser: yes | Insights tab is empty for website and manual records |
| **§10 Design system generation** | | | | |
| Map colours, scales, semantic tokens | Implemented | generateFromAnalysis.ts:proposeMapping, buildSystemFromMapping | auto: generateFromAnalysis.test.ts · browser: yes | — |
| Typography, spacing | Partial | generateFromAnalysis.ts (body size, spacing when ≥ 6 steps) | auto: generateFromAnalysis.test.ts · browser: yes | Falls back to the 4px scale when fewer than 6 steps are measured |
| Radius and shadow | Partial | generateFromAnalysis.ts (radius only) | auto: generateFromAnalysis.test.ts | Shadows are never measured; they come from the chosen style |
| Component foundations | Partial | generator defaults via buildSystemFromMapping | auto: none | Detected components do not shape the generated components |
| Comparison, preview, edit mapping | Implemented | pages/Analyzer/GenerateFromAnalysisDialog.tsx | auto: none · browser: yes | — |
| Accept as new system | Implemented | GenerateFromAnalysisDialog.tsx (saveNew, addSystem) | auto: none · browser: yes | — |
| Replace with confirmation, reject | Implemented | GenerateFromAnalysisDialog.tsx (ConfirmDialog, replaceSystem) | auto: none · browser: no | Replace path never exercised. No automatic version is saved before replacing |
| **§11 History** | | | | |
| Record fields, reopen, delete | Implemented | analyzer/store/analysisStore.ts · pages/Analyzer/AnalysisHistoryPage.tsx | auto: none · browser: yes | — |
| No large images in localStorage | Implemented | analysisStore.ts (IndexedDB `dsg-analyzer`, JPEG thumbnails) | auto: none · browser: yes | Behaviour when IndexedDB is unavailable not verified |
| Extracted design systems list | Implemented | pages/Analyzer/ExtractedSystemsPage.tsx | auto: none · browser: yes | — |
| **§14–§15 Privacy, performance, QA** | | | | |
| Revoke object URLs | Implemented | ImageUploader.tsx · imageProcessing.ts | auto: none · browser: no (not inspected) | — |
| Corrupted image handling | Implemented | analyzeFiles.ts (decode error message) | auto: none · browser: no | Never tried with a damaged file |
| QA across real image types and real screenshots | Not implemented | — | auto: synthetic rasters only · browser: synthetic PNG + 2 app captures | No real-world screenshot, JPG or WebP was analysed |

## Milestone 6 · Advanced component generator

| Feature | Status | Evidence (path:symbol) | Tested | Limitations |
|---|---|---|---|---|
| **§1 Navigation** | | | | |
| "Component Generator" section with 5 entries | Implemented | components/layout/navigation | auto: none · browser: yes | — |
| **§2 Builder panels** | | | | |
| Library with 8 categories | Implemented | component-generator/types:GEN_CATEGORIES · builder/ComponentLibrary.tsx | auto: templates.test.ts · browser: yes | 29 templates, unevenly spread; Custom starts empty |
| Canvas: live preview | Implemented | builder/ComponentCanvas.tsx · render/ComponentRenderer.tsx | auto: none (renderer untested) · browser: yes | — |
| Canvas: interactive states | Implemented | ComponentCanvas.tsx (state select) | auto: responsive.test.ts (effectiveStyle) · browser: yes | Forced states |
| Canvas: variants and compare | Implemented | ComponentCanvas.tsx (compare) | auto: none · browser: yes | — |
| Canvas: responsive, light/dark, zoom, background | Implemented | ComponentCanvas.tsx (viewport, themeId, zoom, background) | auto: none · browser: yes (viewport, dark) | Zoom and background not recorded in QA |
| Property editor: name, size, width, height, padding, margin | Implemented | builder/PropertyEditor.tsx · StyleFields.tsx | auto: none · browser: partial (label edit) | — |
| Property editor: background, text colour, border, radius, shadow, typography | Implemented | StyleFields.tsx · TokenField.tsx | auto: tokenResolver.test.ts · browser: no | — |
| Property editor: icon placement, alignment, gap | Implemented | PropertyEditor.tsx · StyleFields.tsx | auto: none · browser: no | — |
| Property editor: disabled, loading | Implemented | ComponentCanvas.tsx state select · VariantEditor.tsx state layers | auto: none · browser: yes | Modelled as states, not boolean properties |
| Token-connected properties | Implemented | utils/tokenResolver.ts · builder/TokenField.tsx | auto: tokenResolver.test.ts · browser: yes | Literals are also accepted |
| **§3 Variants, sizes, states** | | | | |
| Create, rename, duplicate, delete, configure variants | Implemented | builder/VariantEditor.tsx | auto: factory.test.ts · browser: yes (add, rename, delete) | — |
| Variant styling depth | Partial | engine/responsiveEngine.ts:effectiveStyle | auto: responsive.test.ts | Variant and size styles reach the root node only; children cannot differ per variant |
| Sizes XS–XL | Implemented | engine/componentFactory.ts (xs … xl) | auto: factory.test.ts · browser: yes | — |
| Six states | Implemented | types:STATE_NAMES | auto: responsive.test.ts · browser: yes | — |
| **§4 Composition** | | | | |
| Add, remove, reorder children, nesting | Implemented | engine/componentComposer.ts (addChild, removeNode, moveNode, reorderChild) | auto: composer.test.ts · browser: yes | — |
| Spacing and alignment | Implemented | StyleFields.tsx (gap, justify, align) | auto: none · browser: no | — |
| Nested component references | Implemented | componentComposer.ts:makeRefNode, resolveRefs, hasRefCycle | auto: composer.test.ts, codegen.test.ts · browser: no | — |
| Save composition | Implemented | pages/ComponentGenerator/CompositionBuilderPage.tsx · store/componentLibraryStore.ts:upsert | auto: serializer.test.ts · browser: yes | — |
| Profile, Product, Statistic card | Implemented | templates/cardTemplates.ts | auto: templates.test.ts · browser: yes (template load) | — |
| **§5 Responsive** | | | | |
| Desktop, Tablet, Mobile previews | Partial | types:VIEWPORTS · responsiveEngine.ts | auto: responsive.test.ts · browser: yes | Preview merges styles by a width number inside a fixed box; no real media queries in the canvas |
| Widths, flexible layout, wrapping, alignment | Implemented | types:StyleProps (width, maxWidth, flex, wrap, justify, align) | auto: responsive.test.ts · browser: no | — |
| Breakpoint-aware properties | Implemented | types:ResponsiveStyle (base, md, lg) · codeGenerator.ts (`@media`) | auto: codegen.test.ts · browser: no | Two breakpoints only |
| **§6 Interactions** | | | | |
| Click and toggle | Implemented | ComponentRenderer.tsx (toggle-pressed, toggle-checked) | auto: codegen.test.ts (generated code) · browser: no | Canvas needs Alt+click |
| Dropdown, expand/collapse | Implemented | ComponentRenderer.tsx (open-dropdown, expand-collapse) | auto: codegen.test.ts · browser: yes (dropdown in library preview) | — |
| Tab switch | Partial | ComponentRenderer.tsx (switch-tab) | auto: codegen.test.ts · browser: no | Tab panels are placeholders |
| Dialog | Implemented | ComponentRenderer.tsx (showModal) | auto: codegen.test.ts · browser: no | — |
| Form field | Partial | ComponentRenderer.tsx (focus-field, set-value, submit-form) | auto: none · browser: no | `submit-form` is a no-op |
| No arbitrary JavaScript | Implemented | types:InteractionType (closed enum) | auto: validator.test.ts | — |
| **§7 Code generation** | | | | |
| React, CSS, HTML | Partial | engine/codeGenerator.ts:generateCode | auto: codegen.test.ts (string assertions) · browser: yes (text checks) | Output never compiled, type-checked or rendered |
| Preview, highlighting, copy, download | Implemented | pages/ComponentGenerator/CodeExportPage.tsx | auto: none · browser: label only | — |
| Token references in output | Implemented | codeGenerator.ts (`var(--ds-…)`) | auto: codegen.test.ts (no hex) | — |
| Library index | Implemented | codeGenerator.ts:generateLibraryIndex | auto: codegen.test.ts | — |
| **§8 Component docs** | | | | |
| Description, usage, accessibility, code examples (editable) | Implemented | pages/ComponentGenerator/DocsEditor.tsx | auto: none · browser: no | — |
| Variants, properties, states, token dependencies | Implemented | codeGenerator.ts (docs markdown) | auto: codegen.test.ts | Generated tables; not editable, which the spec asked for |
| **§9 Library management** | | | | |
| Save, rename, duplicate, delete | Implemented | store/componentLibraryStore.ts · pages/ComponentGenerator/MyComponentsPage.tsx | auto: serializer.test.ts · browser: yes | — |
| Search, filter, favourites, preview | Implemented | MyComponentsPage.tsx | auto: none · browser: yes (favourite) | — |
| Organize components | Partial | MyComponentsPage.tsx | auto: none · browser: no | Category, favourite and search only; no folders or reordering |
| Import and export component JSON | Implemented | utils/componentSerializer.ts · MyComponentsPage.tsx (file input) | auto: serializer.test.ts · browser: no | File picker never exercised |
| **§10 Validation** | | | | |
| Missing names, duplicate variants | Implemented | engine/componentValidator.ts (name-missing, slug-collision, variant-duplicate-name) | auto: validator.test.ts · browser: yes | — |
| Invalid properties, missing token references | Implemented | componentValidator.ts (style-invalid-value, token-unresolved, prop-bind-unknown) | auto: validator.test.ts | — |
| Missing labels | Partial | componentValidator.ts (`add-label` fix) | auto: validator.test.ts | Checks for an accessible name on some node kinds; no wider accessibility validation |
| Missing focus and disabled states | Implemented | componentValidator.ts (focus-state-missing, disabled-state-missing) | auto: validator.test.ts | — |
| Invalid responsive settings | Implemented | responsiveEngine.ts (responsive-conflict, responsive-no-base) | auto: responsive.test.ts | — |
| Broken composition references | Implemented | componentValidator.ts (ref-broken, ref-cycle) | auto: validator.test.ts, composer.test.ts | — |
| Suggested fixes | Implemented | componentValidator.ts (`fix` on issues) | auto: validator.test.ts · browser: yes | Not every issue has a fix |
| **§11 Architecture** | | | | |
| File list | Implemented | component-generator/{engine,utils,templates,render,builder,store} | n/a | — |

## Milestone 7 · Figma integration and design workflow

| Feature | Status | Evidence (path:symbol) | Tested | Limitations |
|---|---|---|---|---|
| **§1 Navigation** | | | | |
| "Figma Workflow" section with 8 entries | Implemented | components/layout/navigation | auto: none · browser: yes | — |
| **§2 Token export** | | | | |
| Primitive and semantic colours, typography, spacing, radius, shadow, border, component tokens | Implemented | figma/export/figmaTokenExporter.ts:exportTokens | auto: figma/__tests__/export.test.ts · browser: yes | — |
| Light and dark themes | Implemented | export options `themeIds` | auto: export.test.ts · browser: yes | — |
| Formats: W3C, Tokens Studio, JSON, CSS | Implemented | export/w3cTokenExporter.ts · tokensStudioExporter.ts | auto: export.test.ts · browser: yes (W3C, Tokens Studio) | Output never loaded into Tokens Studio or Figma |
| Preview structure, select categories, rename groups | Implemented | figmaTokenExporter.ts:previewTree · pages/Figma/FigmaExportPage.tsx | auto: export.test.ts · browser: partial | Group rename not recorded in QA |
| Export, download, copy | Implemented | FigmaExportPage.tsx | auto: none · browser: label only | — |
| Document limitations | Implemented | FigmaExportPage.tsx (limitations list) | auto: none · browser: yes | — |
| **§3 Token import** | | | | |
| Upload file | Implemented | pages/Figma/FigmaImportPage.tsx (file input) | auto: none · browser: no | File picker never exercised |
| Drag and drop | Implemented | FigmaImportPage.tsx (onDrop) | auto: none · browser: no | Never exercised |
| Paste JSON | Implemented | FigmaImportPage.tsx (Textarea) | auto: none · browser: yes | — |
| Validate | Implemented | figma/import/tokenValidator.ts:validateImport | auto: import.test.ts · browser: yes | — |
| Preview and map categories | Implemented | import/tokenMapper.ts:reviewImport, proposeGroupTarget | auto: import.test.ts · browser: yes | — |
| Duplicates, missing values | Implemented | tokenMapper.ts (duplicates, missingValues, unresolvedAliases) | auto: import.test.ts · browser: no | — |
| Naming conflicts | Implemented | types:ConflictChoice (keep, use incoming, rename) | auto: import.test.ts · browser: yes (one conflict) | — |
| Review step, never silent overwrite | Implemented | tokenMapper.ts:applyImport (version saved first) | auto: import.test.ts · browser: yes | — |
| Real Figma Variables export files | Partial | import/figmaTokenImporter.ts:detectFormat (w3c, tokens-studio, dsg-app, dsg-system, flat-json) | auto: import.test.ts (hand-written samples) · browser: 3-token W3C sample | No file produced by Figma or Tokens Studio was ever imported |
| **§4 Variable mapping** | | | | |
| Types Color, Number, String | Implemented | figma/mapping/variableMapper.ts:planVariables | auto: mapping.test.ts · browser: yes (248 variables) | — |
| Type Boolean | Not implemented | variableMapper.ts (count stays 0) | auto: none | The type exists in the union only; no token ever maps to it |
| Primitive → semantic aliases | Partial | variableMapper.ts (`aliasOf`) | auto: mapping.test.ts | One alias id per variable, not per mode. A semantic token that points at different shades in light and dark is flattened |
| Collections, light and dark modes | Implemented | variableMapper.ts (3 collections, modes per theme) | auto: mapping.test.ts · browser: yes | — |
| Naming conventions, alias suggestions | Implemented | variableMapper.ts (slash, dot, kebab) | auto: mapping.test.ts · browser: yes | — |
| Table and manual adjustment | Partial | pages/Figma/VariableMappingPage.tsx (renameVariable, moveToCollection, setStatus) | auto: mapping.test.ts · browser: table seen | The edited plan downloads as `dsg-figma-variables` JSON, which the plugin UI does not read. Manual adjustments never reach Figma |
| **§5 Component mapping** | | | | |
| Names, categories, variant properties, sizes, states, token dependencies | Implemented | figma/mapping/componentMapper.ts:mapComponents | auto: mapping.test.ts · browser: yes (30 mapped) | — |
| Missing mappings | Implemented | componentMapper.ts (status missing, unknown tokens) | auto: mapping.test.ts · browser: yes | — |
| No claim of native component creation | Implemented | pages/Figma/ComponentMappingPage.tsx · figma-plugin/README.md | auto: n/a · browser: yes | — |
| **§6 Figma plugin** | | | | |
| Plugin UI and manifest | Partial | figma-plugin/manifest.json · src/ui.html | auto: none · Figma: never run | Manifest points at `dist/`, which does not exist until built. Never loaded in Figma |
| Read selection | Partial | figma-plugin/src/code.ts (selection-report) | auto: none · Figma: never run | Code written against ambient typings only |
| Create variables: colour, number, string | Partial | code.ts (createVariable, setValueForMode) | auto: none · Figma: never run | Same |
| Collections and modes | Partial | code.ts (createVariableCollection, addMode, renameMode) | auto: none · Figma: never run | `addMode` is plan-limited in Figma; behaviour on a free plan unverified |
| Aliases | Partial | code.ts (createVariableAlias) | auto: none · Figma: never run | — |
| Apply variable references | Partial | code.ts (setBoundVariableForPaint, setBoundVariable for radius and item spacing) | auto: none · Figma: never run | Fills, strokes, corner radius and gap only |
| Validation and unsupported report | Partial | code.ts (dry run, unsupported list) | auto: none · Figma: never run | — |
| Non-destructive | Partial | code.ts (no remove or delete calls found) | auto: none · Figma: never run | True by code reading; existing variable values are still overwritten when types match |
| **§7 Sync manager** | | | | |
| Compare local with a snapshot | Implemented | figma/sync/diffEngine.ts:diffSnapshots · pages/Figma/SyncManagerPage.tsx | auto: sync.test.ts · browser: yes | — |
| New, modified, deleted, renamed | Implemented | diffEngine.ts (DiffKind) | auto: sync.test.ts · browser: partial | Partial-import snapshots show every other token as deleted |
| Conflicting changes | Partial | diffEngine.ts:diffThreeWay | auto: sync.test.ts · browser: no | Three-way diff exists and is tested but no page calls it. The UI can never show a conflict |
| Diff view | Implemented | SyncManagerPage.tsx | auto: none · browser: yes | — |
| Accept local, accept imported, manual, ignore | Partial | sync/conflictResolver.ts:resolve · syncEngine.ts:applySync | auto: sync.test.ts · browser: partial | Renames and deletions cannot be applied; they fall to manual or ignore |
| No live sync | Implemented | SyncManagerPage.tsx copy · pages/Figma/figmaShared.tsx:ConnectionStatus | auto: n/a · browser: yes | Absent by design and stated in the UI |
| **§8 Change tracking** | | | | |
| Token, previous, new, date, source, action | Implemented | figma/history/changeTracker.ts:diffSystems · store/changeTracking.ts | auto: history.test.ts · browser: yes | Capped at 500 records |
| Snapshots, compare | Implemented | changeTracker.ts (MAX_SNAPSHOTS 20) · pages/Figma/ChangeHistoryPage.tsx | auto: history.test.ts · browser: yes (snapshot) | Compare view not recorded in QA |
| Restore | Partial | ChangeHistoryPage.tsx (restore) | auto: none · browser: no (rollback was done through Systems versions) | Tokens missing from the snapshot are left as they are, so restore is not a true rollback |
| Export change reports | Implemented | changeTracker.ts:changeReportMarkdown, changeReportJson | auto: history.test.ts · browser: no | — |
| **§9 Developer handoff** | | | | |
| Token reference, component specs, variant docs | Implemented | pages/Figma/FigmaHandoffPage.tsx | auto: none · browser: yes (Markdown) | Assembled in the page component; no unit test |
| Typography, colour rules, spacing, accessibility notes, CSS references | Implemented | FigmaHandoffPage.tsx · engine/guidelines.ts · engine/a11y.ts | auto: none · browser: yes | — |
| Markdown, JSON, CSS | Implemented | FigmaHandoffPage.tsx (tabs) | auto: none · browser: Markdown only | — |
| **§10–§12 Architecture, privacy, UX** | | | | |
| Architecture file list | Implemented | figma/{export,import,sync,mapping,history,types} | n/a | — |
| Local only, no tokens sent anywhere | Implemented | no network calls in figma/* · manifest `networkAccess: none` | auto: n/a | — |
| Connection status | Implemented | figmaShared.tsx:ConnectionStatus | auto: none · browser: yes | Always reports "no live connection"; it is a notice, not a status |

## Discrepancies and risks

Ranked by how badly each would embarrass a claim of completeness.

1. **The Figma plugin has never been run.** At audit time it had never been built either. During Milestone 8 `npm run build` in `figma-plugin/` was run and emits `dist/code.js` and `dist/ui.html` without errors, so the code compiles; all eight plugin capabilities are still unexercised inside Figma, and every §6 row stays Partial for that reason.
2. **Variable Mapping edits go nowhere.** The page exports a `dsg-figma-variables` plan, but the plugin UI only parses W3C and Tokens Studio JSON. Renames, collection moves and status changes made in the app cannot reach Figma.
3. **Website analysis has never succeeded.** The only browser run hit a CORS block. The fetch-and-parse success path has no automated test and no browser run, computed styles are not available at all, and the local-service adapter is an untested stub.
4. **Generated code is never compiled.** M3 component sources, M6 React/CSS/HTML output, the M2 "copy React" snippets and both Tailwind exports are checked by string assertions only. "Valid" badges come from the app's own structural validators.
5. **Sync conflicts cannot appear.** `diffThreeWay` is tested but unused by any page, so the Sync Manager shows two-way differences only. Renames and deletions cannot be applied, and partial imports list every other token as deleted.
6. **Screenshot analysis accuracy is unproven and known to be off.** Only synthetic PNGs and two low-resolution captures were analysed. Body text size was misread (about 11px for 16px), a 3-column page read as 2, and JPG and WebP were never decoded.
7. **Spec items narrowed without saying so in the UI.** Token rename works for custom tokens only. Variant and size styles reach only the root node. Boolean variables are never produced. Semantic aliases are flattened to one target across modes. Several audit rules stand in for two spec checks or a reinterpreted one (accessibility attributes, brand usage, spacing patterns, duplicate mappings).
8. **Large untested surface in the UI layer.** M1 and M2 have no automated tests of their own. No file-picker upload, clipboard content, downloaded file, screen reader pass or real keyboard walkthrough was ever verified, and no accessibility claim about the app or its generated components is backed by a check. "Unused token" findings rest on a usage proxy (preview.css and the registry).

Other items worth knowing: Generate-from-URL in M1 is a label, not analysis. The Playground colour panel edits the live theme. Edited guideline sections stop following token changes. Replacing the active system from an analysis saves no version first. M4 is one route with eight tabs and one nav item, not a section with eight pages. The dark navy sidebar from the M2 spec was deliberately not built.
