# dsg-scan: local scanning agent

A small command-line tool that builds a component inventory of a React/TypeScript project on your own
machine, for import into Design System Generator (Codebase → Import scan).

It runs the same static analysis engine as the app (`src/codebase/engine`).

- It reads source files as text and parses them. It never executes, imports or evaluates project code.
- It makes no network requests. Nothing leaves your machine; you choose whether to import the JSON it writes.
- It needs only Node.js 18 or later. No install in the scanned project.

## Build

From the Design System Generator repository:

```sh
npm run scan-agent:build
```

This bundles `scanner-agent/dsg-scan.ts` and the engine into one self-contained file,
`scanner-agent/dist/dsg-scan.mjs` (git-ignored). Copy that single file anywhere.

## Use

```sh
node dsg-scan.mjs <project-dir> [-o scan.json] [--exclude pattern]... [--cache .dsg-scan-cache.json] [--quiet]
```

| Option | Meaning |
| --- | --- |
| `-o, --out <file>` | Where to write the scan (default `./dsg-scan.json`) |
| `--exclude <pattern>` | Extra folder name (`legacy`), path prefix (`src/legacy`) or glob (`**/*.old.tsx`) to skip. Repeatable. |
| `--cache <file>` | Stores per-file analyses. On the next run only files whose content changed are parsed again. |
| `--quiet` | Print errors only |

Example:

```sh
node dsg-scan.mjs ~/work/my-product -o my-product.scan.json --cache ~/.cache/my-product.dsg-cache.json
```

Exit codes: `0` success, `1` the folder could not be read or the scan failed, `2` bad arguments.

## What is read

- Source: `.tsx .ts .jsx .js .mjs .cjs .mts .cts`, Vue single-file components `.vue`, and stylesheets
  `.css .scss .sass .less .pcss .styl`.
- Configuration, as data only: `tsconfig*.json` / `jsconfig*.json` (path aliases) and `package.json`
  (workspace package names, declared dependencies, Next.js detection).
- Skipped before reading: `node_modules`, `.git`, build output (`dist`, `build`, `out`, `.next`, `.nuxt`,
  `.turbo`, `.cache`, `coverage`, `storybook-static`), `vendor`, generated files (`*.generated.*`,
  `__generated__`), minified files, `*.d.ts`, source maps, lockfiles, binary assets, symbolic links, and
  files over 512 KB (listed under `unsupported` in the output).
- `.svelte`, `.astro` and Angular components are recognised and listed as not analysed.

## Output

A `ScanResult` JSON (`"$format": "dsg-scan"`, see `src/codebase/types.ts`): files, components with props,
variants, usage sites, the style declarations each component's classes and stylesheets carry (with where each value came from and the CSS variable it was read through), CSS custom property definitions, the dependencies declared in `package.json`, `@deprecated` notes, modules, duplicates, unused components with a confidence level, static
accessibility findings, and the list of anything that could not be analysed.

Governance in the app needs a scan from this version of the tool (analysis version 6). An older scan still imports, but the Governance pages ask for a new one.

The cache file is separate (`"$format": "dsg-scan-cache"`) and only useful to this tool.
