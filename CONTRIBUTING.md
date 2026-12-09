# Contributing to vite-plugin-eslint2

This guide covers the architecture and how to get a local environment running.

## Prerequisites

- Node.js `^22.22.2 || >=24.15.0`. The toolchain needs it; the published package supports `^20.19.0 || >=22.12.0`, the same range as Vite 8.
- pnpm 12, enforced by `only-allow`.
- ESLint v10 to run the example.

## Local development

```sh
# 1. Clone and install
git clone https://github.com/ModyQyW/vite-plugin-eslint2.git
cd vite-plugin-eslint2
pnpm install

# 2. Keep the core package building (writes dist/ on every change)
pnpm dev

# 3. In another terminal, run an example against that build
pnpm -C examples/react-ts dev
# or: pnpm -C examples/react-ts build
```

The example links to the core package through `workspace:*` and resolves it through `exports`, which points at `dist/`. Without a build, the example fails with `TS2307: Cannot find module 'vite-plugin-eslint2'`. Keep `pnpm dev` running while you iterate.

### Scripts

| Command              | Purpose                                      |
| -------------------- | -------------------------------------------- |
| `pnpm dev`           | Watch-build all packages                     |
| `pnpm build`         | One-shot build (tsdown → `dist/`)            |
| `pnpm typecheck`     | `tsc --noEmit`, then the same inside `docs/` |
| `pnpm test`          | Run vitest once                              |
| `pnpm test:coverage` | Same, with coverage                          |
| `pnpm fix`           | Apply Biome fixes through ultracite          |
| `pnpm check`         | Report Biome findings without fixing         |
| `pnpm docs:dev`      | Run the Rspress docs site locally            |
| `pnpm docs:build`    | Build the docs site                          |
| `pnpm docs:preview`  | Serve the built docs site                    |

### Verifying a change

Run the same checks CI runs:

```sh
pnpm fix && pnpm typecheck && pnpm test && pnpm build
```

Then build the example, which is the only step that exercises the plugin end to end:

```sh
pnpm -r --filter=./examples/* run build
```

## Architecture

The plugin runs ESLint on the modules Vite processes. All coordination lives in one deep module, `Linter`, and two thin adapters drive it depending on `lintInWorker`.

```mermaid
flowchart TD
  subgraph Adapters["Adapters (know Vite, drive the lifecycle)"]
    Index["index.ts<br/>main-thread adapter"]
    Worker["worker.ts<br/>worker adapter"]
  end

  subgraph Linter["Linter deep module (linter.ts)"]
    CreateLinter["createLinter(options, adapters, root)"]
    LintFiles["lintFiles<br/>dispatcher:<br/>lintFiles → filter → outputFixes → filterResults → report"]
    FilterResults["filterResults<br/>(results, options) → { results, textType }"]
    Report["report<br/>format + emit (adapters.emit / context.error)"]
    ShouldIgnore["shouldIgnoreModule<br/>virtual / filter / vue-style / eslint-ignore"]
  end

  ESLint[("ESLint instance<br/>+ formatter + outputFixes")]

  Index -- "lint(id, context) / lintAll(context)" --> CreateLinter
  Worker -- "lint(id) / lintAll()" --> CreateLinter
  CreateLinter --> LintFiles
  LintFiles --> ShouldIgnore
  LintFiles --> FilterResults
  LintFiles --> Report
  LintFiles --> ESLint
```

### Module responsibilities

| Module      | Role                                                                                                                                                                                                                                                                   | Knows about                                     |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `index.ts`  | Main-thread adapter. Holds the worker, the linter, the logger, the dev server and the overlay handshake state. Wires `apply`, `configResolved`, `configureServer`, `buildStart`, `resolveId`, `load`, `transformIndexHtml`, `transform`, `buildEnd` and `closeBundle`. | Vite plugin lifecycle, worker lifecycle         |
| `worker.ts` | Worker adapter. Queues `lint` messages one at a time, answers `flush` after the queue drains, and forwards overlay payloads and errors to the main thread. Around 60 lines.                                                                                            | Node `worker_threads` only                      |
| `linter.ts` | The deep module. Owns `createLinter`, `filterResults`, `buildOverlayPayload`, `OverlayManager` and `shouldIgnoreModule`, the last three exported for testing.                                                                                                          | ESLint only — no Vite server or worker concepts |
| `utils.ts`  | `getOptions`, which turns user options into the fully-defaulted shape, and `toRootFilterRegExps`, which builds the `transform` hook filter.                                                                                                                            | The options shape and filter patterns only      |

### Key design rules

- **`Linter` is the only place that knows how to run one lint pass.** Adapters turn the outside world (Vite hooks, worker messages) into `lint(id, context)` and `lintAll(context)` calls. They never assemble `eslintInstance + formatter + outputFixes` themselves.
- **`context` is a per-call argument, never a captured closure.** Vite runs `transform` hooks concurrently, so a shared context would be overwritten between lints and emit to the wrong module. The worker passes nothing and gets stdout output.
- **`adapters` is the seam between the two adapters.** `createLinter(options, adapters, root)` takes an optional `emit` (how to write formatted text), `onOverlayPayload` (where structured overlay data goes) and `onError` (where an ESLint start failure goes). `root` is Vite's resolved root: it is the base for `include`/`exclude` and the default ESLint `cwd`.
- **`buildEnd` flushes the worker before it stops it.** The worker queues lint jobs; a `flush` message resolves only after the queue drains. The wait is limited to 120 s; after that, `index.ts` warns. `index.ts` then terminates the worker and clears the reference so a watch rebuild starts a fresh one.
- **Full-project scans are shared within a build.** With `lintDirtyOnly: false`, the first scan serves subsequent transforms. In dev, a matching file change invalidates the scan before the next matching transform. A full scan replaces the overlay table, so a file that is no longer on disk loses its entry.
- **Excluded results are dropped before fixes.** `exclude` never reaches ESLint; `lintFiles` filters results with the same `createFilter` matcher before `outputFixes` runs, so excluded files are neither reported nor rewritten.
- **`filterResults` does no I/O.** `(results, options) → { results, textType }`. No ESLint instance is involved. That is why it carries the filter and severity tests. The emit step stays private and is exercised through `createLinter`.
- **Plugin options and ESLint options share one namespace.** `ESLintPluginOptions extends ESLint.ESLint.Options`. `getESLintConstructorOptions` (`linter.ts`) splits them by exclusion using `PLUGIN_OPTION_KEYS`. A key that is not in that list is forwarded to the ESLint constructor, so it can collide with an ESLint option name. `cache` works today because ESLint uses the same name for the same thing.

### Adding a plugin option

1. Add the field to `ESLintPluginOptions` / `ESLintPluginUserOptions` in `types.ts`, with bilingual JSDoc like the neighbouring fields.
2. Give it a default in `getOptions` (`utils.ts`).
3. **Append the name to `PLUGIN_OPTION_KEYS` (`constants.ts`).** Miss this and the option is silently passed to ESLint.
4. If it changes filtering or the severity decision, update `filterResults` and add a case to `linter.test.ts`.

### Custom overlay handshake

Under `serve` with `customOverlay` on, `index.ts` injects the runtime through `transformIndexHtml`. It then waits for a `WS_RUNTIME_LOADED_EVENT` ping over Vite's WebSocket. It pushes `WS_OVERLAY_EVENT` payloads only after that ping.

A payload can arrive before the ping, or before `configureServer` runs. It waits in `pendingPayload`. The plugin sends it on the ping. A worker payload takes the same path, so the degrade warning also applies in worker mode.

The degrade timer starts when an HTML entry is served. If no ping arrives within `OVERLAY_DEGRADE_GRACE_MS` (2000 ms), the runtime could not load. The plugin warns one time and stops pushing. A later ping resumes pushes. `closeBundle` clears the timer when the server closes.

The build writes the runtime to `dist/client-runtime.js`. `index.ts` inlines it with `readFileSync`, so the plugin serves no extra file. Run `pnpm build` before you use `customOverlay` from source.

## Committing

- There is no git hook. CI runs `pnpm check`, `pnpm build`, the example builds, `pnpm test` and `pnpm typecheck` on every push and pull request; `.vscode/settings.json` formats on save.
- `pnpm release` runs `lerna version` on `main` after `preversion` (`fix`, `typecheck`, `test`).
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`).
