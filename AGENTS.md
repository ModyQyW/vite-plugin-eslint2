# vite-plugin-eslint2

A Vite plugin that runs ESLint against the modules Vite processes. Published from a monorepo whose only published package is `packages/core`.

## Project

- **Runtime.** The repo toolchain needs Node `^22.22.2 || >=24.15.0` (root `engines`), which is what ultracite 8 requires. `.node-version` is `26`; CI tests 22, 24 and 26. The published package declares `engines.node: "^20.19.0 || >=22.12.0"`, the same range as Vite 8. Do not raise that floor to match the toolchain.
- **Package manager.** pnpm 12, pinned by `packageManager: pnpm@12.28.0`; `preinstall` runs `only-allow pnpm`. Settings live in `pnpm-workspace.yaml`, not `.npmrc` (pnpm 12 reads only auth, registry, TLS, proxy and `local-address` from `.npmrc`). `allowBuilds` is the map that replaced pnpm 10's `onlyBuiltDependencies`.
- **Dependency versions.** Every `dependencies`/`devDependencies` entry is written as `catalog:` (peer ranges and `workspace:*` are the exceptions). Bump the version in the `catalog:` map of `pnpm-workspace.yaml`; editing a member's `package.json` version string breaks the convention.
- **Build.** `packages/core/tsdown.config.ts` runs two builds. `src/index.ts` + `src/worker.ts` emit ESM with `.d.mts` at target `node20.19`, plus a shared `serialized-error-*.mjs` chunk used by both entries. `src/client/runtime.ts` emits a browser-only ESM bundle (`dist/client-runtime.js`, `platform: browser`, `target: es2020`, no types) that `index.ts` inlines with `readFileSync`. The package is ESM only: `exports["."]` has `types` and `default`, and no consumer gets a CommonJS build.
- **Bundled vs external.** `obug` and `picomatch` are real dependencies and stay external. `picocolors` is a devDependency because tsdown bundles it into the output — move it to `dependencies` and the bundle would import it at runtime instead.
- **Peer dependencies** (`packages/core`): `eslint ^10`, `vite ^8`. ESLint 10 ships its own types, so there is no `@types/eslint` peer. Vite 8 always bundles with Rolldown, so the plugin types use `Vite.Rolldown` and declare no `rollup` or `rolldown` peer. Widening a peer range is a user-facing change.
- **Workspace.** `docs`, `packages/*`, `examples/*`. Only `packages/core` is published; `docs` and `examples/react-ts` are private. `dist/` is git-ignored and never committed.

## Commands

```bash
pnpm install           # workspace install; pnpm 12 verifies the lockfile against supply-chain policy
pnpm build             # rimraf packages/*/dist, then tsdown per package
pnpm dev               # tsdown --watch for packages/* — required while working on an example
pnpm test              # vitest run (no config file; picks up **/*.test.ts)
pnpm test:coverage     # same, with @vitest/coverage-v8
pnpm typecheck         # tsc --noEmit, then tsc --noEmit inside docs/
pnpm check             # ultracite check (Biome): report only
pnpm fix               # ultracite fix (Biome): apply safe fixes
pnpm docs:dev          # rspress dev for docs/
pnpm docs:build        # rspress build; also emits llms.txt, llms-full.txt and one .md per page
pnpm docs:preview      # serve the built docs site
pnpm -C examples/react-ts dev    # dev server against the current dist
pnpm -r --filter=./examples/* run build   # needs `pnpm build` first, see below
```

`pnpm build` must run before any example builds or runs: the example resolves `vite-plugin-eslint2` through `packages/core`'s `exports`, which points at `dist/`, so an unbuilt tree fails with `TS2307: Cannot find module 'vite-plugin-eslint2'`.

The plugin only lints in `serve` (`build` and `test` default to off), so `vite build` in the example exercises the bundle but not the lint path. To see it lint, run the dev server and request a module.

## Architecture

| Module                                      | Role                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/core/src/index.ts`                | The Vite plugin object. Wires `apply`, `configResolved`, `configureServer`, `buildStart`, `resolveId`, `load`, `transformIndexHtml`, `transform`, `buildEnd`, `closeBundle` and `closeWatcher`; owns the overlay handshake state and the worker instance.                                            |
| `packages/core/src/linter.ts`               | The deep module. `createLinter(options, adapters, root)` returns `{ invalidate, lint, lintAll, lintMany, remove, reset }`; also exports `filterResults`, `buildOverlayPayload`, `OverlayManager` and `shouldIgnoreModule` for testing. Knows ESLint and the Vite plugin-context type; no Vite hooks. |
| `packages/core/src/worker.ts`               | Worker adapter. Coalesces `lint` messages in a short window into one `lintMany` job, queues jobs, answers `flush` after the queue drains, runs `lintAll` on `reset`, and posts overlay payloads and errors to the main thread. Sends a repeated error object one time.                               |
| `packages/core/src/batch-scheduler.ts`      | Shared debounce helper: schedule one flush after `LINT_BATCH_WINDOW_MS`, or flush pending work early.                                                                                                                                                                                                |
| `packages/core/src/client/preamble.ts`      | Builds the inline `<script>` that imports the runtime virtual module and calls `inject()`.                                                                                                                                                                                                           |
| `packages/core/src/client/runtime.ts`       | Browser half of the custom overlay. Standalone ESM, Shadow DOM, zero runtime dependencies. Imports event names from `constants.ts`; keeps panel scroll position on updates.                                                                                                                          |
| `packages/core/src/client/runtime-utils.ts` | Pure overlay helpers: `escapeHtml`, `normalizeConfig`, and `POSITION_STYLES`. Tested without a DOM.                                                                                                                                                                                                  |
| `packages/core/src/types.ts`                | Public option types. JSDoc here is bilingual (English block, then Chinese) and is the source the docs mirror.                                                                                                                                                                                        |
| `packages/core/src/constants.ts`            | Plugin name, ESLint severity values, WebSocket event names, virtual module IDs, `LINT_BATCH_WINDOW_MS`.                                                                                                                                                                                              |
| `packages/core/src/utils.ts`                | `getOptions`, which splits plugin options from ESLint constructor options and applies defaults, and `toRootFilterRegExps`, which builds the `transform` hook filter.                                                                                                                                 |

### Plugin options and ESLint options are split once

`ESLintPluginOptions extends ESLint.ESLint.Options`, so users pass one flat object. `getOptions` destructures the plugin keys, applies their defaults, and returns `{ plugin, eslint }`; `createLinter` consumes that split. A plugin option cannot leak into the ESLint constructor. `cache`, `cacheLocation`, `fix` and the other ESLint constructor options stay in `eslint`. Adding a plugin option takes three edits:

1. the field in `ESLintPluginOptions` (`types.ts`), with bilingual JSDoc,
2. destructure it in `getOptions` (`utils.ts`) and add its default under `plugin`,
3. update `filterResults` or reporting and add a test if it affects filtering or severity.

### Patterns resolve against the Vite root

`index.ts` captures `config.root` in `configResolved` and passes it to `createLinter`. The linter resolves `include` and `exclude` against that root. It also uses the root as the ESLint default `cwd`. An explicit `cwd` still controls ESLint. A full-project scan resolves `include` against the Vite root before it calls ESLint.

`toRootFilterRegExps` in `utils.ts` builds the `transform` hook filter. Vite resolves a plain string pattern against `process.cwd()`, so the plugin passes root-resolved RegExps. The hook filter allows canonical `?attributes=` suffixes and rejects null bytes; the linter's `createFilter` remains the final authority and drops malformed suffixes. `configResolved` replaces the RegExps for the Vite root; Vite and Rolldown read the filter later. Keep the helper in step with `createFilter`, `getMatcherString` and `stripAttributes` in Vite.

`eslintPath` follows the same root: bare package names and `file:` URLs pass through, while relative and absolute paths resolve against the Vite root and load through a `file:` URL. An empty `include` is a no-op linter: it does not initialize ESLint, scan files or write fixes. The default `exclude` is `['**/node_modules/**']`; directory patterns need `/**`.

The linter filters every result again before `outputFixes`, so an excluded file is neither reported nor rewritten.

### `context` is per call, never captured

Vite runs `transform` hooks concurrently. The linter takes the `PluginContext` as an argument on every `lint`/`lintAll` call; a captured closure would be overwritten between concurrent lints and emit to the wrong module. Batched calls keep each module's context. The worker omits it entirely and emits to stdout.

### Custom overlay handshake

Under `serve` with `customOverlay` on, `index.ts` injects the runtime in `transformIndexHtml` and waits for the `vite:eslint2:runtime-loaded` ping over Vite's WebSocket. The plugin pushes `vite:eslint2:overlay` payloads only after that ping. If `server.hmr` or `server.ws` is `false`, `configResolved` logs one warning, disables `overlayActive`, and uses Vite's native overlay or terminal output.

Payloads that arrive before the ping are buffered in `pendingPayload`. The plugin replays them on the ping. Worker payloads go through the same `pushOverlay` path, so the degrade warning also works in worker mode.

The degrade timer starts when an HTML entry is served. No ping within `OVERLAY_DEGRADE_GRACE_MS` (2000 ms) means the runtime could not load (CSP, script error, DOM-less SSR). The plugin warns once and stops pushing; a later ping resumes pushes. A server that never serves an HTML entry (mini-program) gets no warning and no overlay.

In this mode `index.ts` passes an `emit` adapter that writes to `console.log`. `report` therefore never reaches `context.error`/`context.warn` — doing so would trigger the native overlay the custom one replaces.

The WebSocket event names are exported from `constants.ts` and imported by `client/runtime.ts`. The browser bundle still has no runtime dependencies; check `dist/client-runtime.js` has no external import after changing the runtime. If a panel update replaces `innerHTML`, keep the panel scroll position. Removing an untracked path does not push an overlay payload.

The runtime bundle is read from `dist/client-runtime.js` at first use. Running the plugin from source without `pnpm build` throws `custom overlay runtime bundle not found`.

### Worker lifecycle

`ensureWorker` checks each option with `structuredClone` before it creates a worker. For non-cloneable options, it throws an error that names the blocked keys instead of a raw `DataCloneError`. After a worker exits unexpectedly, the next lint creates a replacement worker. `index.ts` passes `overlayActive` in `workerData` so `build` mode does not emit overlay payloads from the worker.

`buildEnd` waits for the worker to finish pending lint jobs. A non-watch build stops the worker in `buildEnd`, and `closeBundle` stops any remaining worker when `isWatchMode` is `false`. Watch mode keeps a flushed worker across rebuilds, sends `reset` in `buildStart` to clear scan caches and rerun `lintOnStart`, and stops the worker in `closeWatcher`. If a flush times out, `buildEnd` stops the worker and logs a warning; the next rebuild creates a new worker. The flush limit is 120 s in `build` and 10 s in `serve`. With `lintDirtyOnly: false`, the linter shares one full-project scan per build, including a scan started by `lintOnStart`. A successful scan records its files, and later transforms reuse those results until a watcher change or `invalidate` drops the path. With `fix: true`, the cache stores post-fix results.

Transform ids that arrive in one short window are batched. In the main thread, concurrent `lint(id, context)` calls coalesce in the linter and keep each module's `PluginContext`; in the worker, `lint` messages coalesce into one `lintMany(ids)` job. Each batch runs `outputFixes` and one overlay `upsert` once.

A delete must also leave the custom overlay. An `unlink` or `unlinkDir` event calls `linter.remove`, which drops the entry of that file or directory and everything below it. In worker mode the plugin sends a `remove` message instead. A full scan replaces the overlay table, so a file that is no longer on disk loses its entry there too.

### Worker color

A worker's stdout is a pipe, so picocolors disables color at module load. `getWorkerEnv` forwards the main thread's color support, honors `NO_COLOR`/`FORCE_COLOR`, and forces color only when the parent is a TTY.

### `.vue` / `.svelte` style submodules are skipped

`shouldIgnoreModule` keeps `x.vue?type=style` and `y.svelte?type=style` out of ESLint: those submodules carry extracted CSS, not JavaScript.

### Two Biome findings are suppressed on purpose

`client/runtime.ts` marks `this.userToggled` and `this.isOpen` with `biome-ignore lint/suspicious/noUnnecessaryConditions`. Biome 2.6 reads those class fields' `false` initializers as constants and calls the checks redundant; the fields are reassigned at runtime, so the guards are real.

## Conventions

- **Lint.** Biome through `ultracite` (`biome.json` extends `ultracite/biome/core` and `ultracite/biome/react`, trailing commas everywhere). `biome.json` excludes `**/examples`, `**/.pi`, `**/.claude`, `**/.codex` and `lerna.json`. Biome 2.6 formats SVGs, so `vite-plugin-eslint2.svg` is formatter output, not hand-written. There is no git hook: CI runs `pnpm check` and `.vscode/settings.json` formats on save, nothing else enforces it locally.
- **Comments and docs.** Public option JSDoc in `types.ts` and the guide pages in `docs/docs/*/guide/options.md` are mirrored in English and Chinese; change both in the same commit. File comments are English.
- **Tests.** Vitest tests behavior at module boundaries. `linter.test.ts` tests pure helpers with `LinterResult` fixtures. `linter.integration.test.ts` runs the installed ESLint and fake `eslintPath` modules in a temp directory. `index.integration.test.ts` builds `dist` with `tsdown` in `beforeAll` and runs Vite `build` and `createServer`, including watch rebuilds. `client/runtime.test.ts` runs the overlay runtime in happy-dom. `client/preamble.test.ts` tests inline script escaping and base prefixes. `docs.test.ts` checks that both `options.md` locales list the exact option heading set. Create temp directories with `mkdtemp` + `tmpdir` and remove them in `afterEach`.
- **Docs site.** Rspress, content root `docs/docs/`, one directory per locale (`en`, `zh`). Nav and sidebar come from `_nav.json` and `_meta.json` in each locale directory, not from the config. `en` is the default locale so its routes carry no prefix; `zh` keeps `/zh/`. Static files live in `docs/docs/public/`. Page URLs are stable — `/guide/*` and `/zh/guide/*` — so keep file names when editing.
- **Commits.** Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`). `pnpm release` runs `lerna version` on `main` after `preversion` (`fix`, `typecheck`, `test`).
- **This file.** Root only, by design: `docs` and `examples/react-ts` are thin enough that a per-member file would restate it.
