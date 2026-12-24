# Contributing to vite-plugin-eslint2

This guide covers the architecture and how to get a local environment running.

## Prerequisites

- Node.js `^22.22.2 || >=24.15.0` (`.node-version` pins 26; CI tests 22, 24 and 26). The published core package supports `^20.19.0 || >=22.12.0`.
- pnpm 12 (pinned to `12.28.0`), enforced by `only-allow`.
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
    Batch["dirty-lint batch<br/>dedupe ids, keep contexts"]
    LintFiles["lintFiles<br/>dispatcher:<br/>ESLint → filter → outputFixes → filterResults → report"]
    FilterResults["filterResults<br/>(results, options) → { results, textType }"]
    Report["report<br/>format + emit (adapters.emit / context.error)"]
    ShouldIgnore["shouldIgnoreModule<br/>virtual / filter / vue-style / eslint-ignore"]
  end

  ESLint[("ESLint instance<br/>+ formatter + outputFixes")]

  Index -- "lint(id, context) / lintAll(context) / reset()" --> CreateLinter
  Worker -- "lintMany(ids) / lintAll() / reset()" --> CreateLinter
  CreateLinter --> Batch
  Batch --> LintFiles
  LintFiles --> ShouldIgnore
  LintFiles --> FilterResults
  LintFiles --> Report
  LintFiles --> ESLint
```

### Module responsibilities

| Module               | Role                                                                                                                                                                                                                                                                                   | Knows about                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `index.ts`           | Main-thread adapter. Holds the worker, the linter, the logger, the dev server and the overlay handshake state. Wires `apply`, `configResolved`, `configureServer`, `buildStart`, `resolveId`, `load`, `transformIndexHtml`, `transform`, `buildEnd`, `closeBundle` and `closeWatcher`. | Vite plugin lifecycle, worker lifecycle         |
| `worker.ts`          | Worker adapter. Coalesces `lint` messages in a short window into one `lintMany` job, queues jobs, answers `flush`, runs `lintAll` on `reset`, and forwards overlay payloads and errors to the main thread.                                                                             | Node `worker_threads` only                      |
| `linter.ts`          | The deep module. Owns `createLinter`, `filterResults`, `buildOverlayPayload`, `OverlayManager` and `shouldIgnoreModule`; `createLinter` returns `{ invalidate, lint, lintAll, lintMany, remove, reset }`.                                                                              | ESLint only — no Vite server or worker concepts |
| `batch-scheduler.ts` | Shared debounce helper: schedule one flush after `LINT_BATCH_WINDOW_MS` or flush pending work early.                                                                                                                                                                                   | Timers only                                     |
| `utils.ts`           | `getOptions`, which splits plugin options from ESLint constructor options and applies defaults, and `toRootFilterRegExps`, which builds the `transform` hook filter.                                                                                                                   | The options shape and filter patterns only      |

### Key design rules

- **`Linter` is the only place that knows how to run one lint pass.** Adapters turn the outside world (Vite hooks, worker messages) into `lint(id, context)`, `lintMany(ids)` and `lintAll(context)` calls. They never assemble `eslintInstance + formatter + outputFixes` themselves.
- **`context` is a per-call argument, never a captured closure.** Vite runs `transform` hooks concurrently, so a shared context would be overwritten between lints and emit to the wrong module. The worker passes nothing and gets stdout output.
- **`adapters` is the seam between the two adapters.** `createLinter(options, adapters, root)` takes an optional `emit` (how to write formatted text), `onOverlayPayload` (where structured overlay data goes) and `onError` (where an ESLint start failure goes). `root` is Vite's resolved root: it is the base for `include`/`exclude` and the default ESLint `cwd`.
- **`buildEnd` flushes the worker; lifecycle hooks stop it.** The worker queues lint jobs and a `flush` message resolves only after the queue drains. The wait is limited to 120 s; after that, `index.ts` warns and terminates the worker. Normal builds stop the worker in `closeBundle`, watch mode reuses it across rebuilds and stops it in `closeWatcher`. `buildStart` sends `reset` to clear scan caches and rerun `lintOnStart`.
- **Full-project scans are shared within a build and reused by transforms.** With `lintDirtyOnly: false`, the first scan serves subsequent transforms. With `lintOnStart` on (or after a full scan), each scanned file is cached until a watcher change or `invalidate` drops it; `fix: true` caches post-fix results. A full scan replaces the overlay table, so a file that is no longer on disk loses its entry.
- **Concurrent transforms batch into one lint pass.** Dirty-mode `lint(id, context)` calls coalesce for a short window, dedupe file paths, keep each module's context, and run `outputFixes` and overlay `upsert` once per batch. Main-thread results report per file through that module's context; worker results report once. The worker does the same before calling `lintMany`.
- **Excluded results are dropped before fixes.** `exclude` never reaches ESLint; `lintFiles` filters results with the same `createFilter` matcher before `outputFixes` runs, so excluded files are neither reported nor rewritten.
- **`filterResults` does no I/O.** `(results, options) → { results, textType }`. No ESLint instance is involved. That is why it carries the filter and severity tests. The emit step stays private and is exercised through `createLinter`.
- **Plugin options and ESLint options are split in `getOptions`.** `ESLintPluginOptions extends ESLint.ESLint.Options`, so the public object stays flat, but `getOptions` returns `{ plugin, eslint }`. `createLinter` never receives plugin keys in the ESLint constructor options. An empty `include` returns a no-op linter without initializing ESLint.

### Adding a plugin option

1. Add the field to `ESLintPluginOptions` / `ESLintPluginUserOptions` in `types.ts`, with bilingual JSDoc like the neighbouring fields.
2. Destructure it in `getOptions` (`utils.ts`) and give it a default under `plugin`.
3. If it changes filtering or the severity decision, update `filterResults` and add a case to `linter.test.ts`; mirror the JSDoc in both guide option pages.

### Custom overlay handshake

Under `serve` with `customOverlay` on, `index.ts` injects the runtime through `transformIndexHtml`. It then waits for a `WS_RUNTIME_LOADED_EVENT` ping over Vite's WebSocket. It pushes `WS_OVERLAY_EVENT` payloads only after that ping.

A payload can arrive before the ping, or before `configureServer` runs. It waits in `pendingPayload`. The plugin sends it on the ping. A worker payload takes the same path, so the degrade warning also applies in worker mode.

The degrade timer starts when an HTML entry is served. If no ping arrives within `OVERLAY_DEGRADE_GRACE_MS` (2000 ms), the runtime could not load. The plugin warns one time and stops pushing. A later ping resumes pushes. `closeBundle` clears the timer when the server closes. `client/runtime.ts` imports the WebSocket event names from `constants.ts`; the browser bundle must still have no external imports. An update keeps the panel's scroll position, and removing an untracked path does not push a payload.

The build writes the runtime to `dist/client-runtime.js`. `index.ts` inlines it with `readFileSync`, so the plugin serves no extra file. Run `pnpm build` before you use `customOverlay` from source.

## Committing

- There is no git hook. CI runs `pnpm check`, `pnpm build`, the example builds, `pnpm test` and `pnpm typecheck` on every push and pull request; `.vscode/settings.json` formats on save.
- `pnpm release` runs `lerna version` on `main` after `preversion` (`fix`, `typecheck`, `test`).
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`).
