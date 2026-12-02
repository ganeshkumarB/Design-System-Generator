# Tokens to variables · Figma plugin

Creates Figma variables from the W3C or Tokens Studio JSON that Design System Generator exports (Figma workflow → Export). Independent of the React app: it has its own `tsconfig.json`, no runtime dependencies and no network access.

## Build

```sh
cd figma-plugin
npm install          # installs TypeScript only
npm run build        # compiles src/code.ts → dist/code.js and copies src/ui.html → dist/ui.html
```

`npm run build` uses `tsc` and a one-line Node copy step for the UI file. On any platform `node -e` works; if you prefer, copy `src/ui.html` to `dist/ui.html` by hand after `tsc -p tsconfig.json`.

`npm run typecheck` runs the compiler without emitting. From the repository root the same check is `npx tsc -p figma-plugin/tsconfig.json --noEmit`.

Typings: `src/types.ts` declares the small subset of the Figma Plugin API the plugin touches. To use the official typings instead, `npm i -D @figma/plugin-typings`, set `"typeRoots": ["./node_modules/@figma"]` in `tsconfig.json`, and delete the `Figma*` declarations and the `figma` / `__html__` declarations from `src/types.ts`.

## Load in Figma

1. Build as above so `dist/code.js` and `dist/ui.html` exist.
2. In the Figma desktop app open any design file.
3. Menu → **Plugins → Development → Import plugin from manifest…** and pick `figma-plugin/manifest.json`.
4. Run it from **Plugins → Development → Tokens to variables**.

## Use

1. In the app, export tokens as **W3C** or **Tokens Studio** JSON.
2. In the plugin, paste the JSON or open the file, then **Validate**. The summary shows counts per type, aliases and the modes (themes) found.
3. Choose a collection name, optionally tick **Dry run**, then **Create variables**.
   - A collection is created when missing; one mode is added per theme (`light`, `dark` …).
   - COLOR, FLOAT and STRING variables are created or updated by name (`color/primary/500`, `spacing/4`, `font/body`).
   - `{alias}` values become variable aliases when the target exists in the collection.
   - Existing variables with a different type are skipped, never overwritten or deleted.
4. **Read selection** lists the selected layers' fills, strokes, corner radius, font size and item spacing and what is already bound.
5. **Bind selection** binds variables from the collection to selected layers where the current value matches a variable (fill and stroke colour, corner radius, item spacing).

## Limitations

- **Variable limits.** Figma caps variables per collection and modes per collection by plan (for example a single mode on the Starter plan). Mode creation failures are caught and reported; values for that theme fall back to the default mode.
- **No shadow variables.** Figma variables cannot hold shadows; shadow tokens are reported as unsupported. Use effect styles (Tokens Studio can create them).
- **No composite typography.** Font size, weight and line-height are imported as individual FLOAT variables; the composite itself is skipped. Letter-spacing in `em` is converted to px at a 16px base.
- **No component creation.** The plugin maps tokens only; the app's Component mapping page is a proposal for building components by hand.
- **Binding is value-matched.** "Bind selection" only binds where a variable's default-mode value equals the layer's current value; font size and effects are not bound.
- **Dynamic page access.** The manifest uses `documentAccess: "dynamic-page"`, so the plugin uses the async variable getters and only touches the current page's selection.

## Privacy

`networkAccess.allowedDomains` is `["none"]`. Token JSON is parsed in the plugin window and sent to the sandbox; nothing is stored or transmitted.
