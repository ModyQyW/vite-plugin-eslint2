# Options

You can pass ESLint [Node.js API constructor options](https://eslint.org/docs/latest/integrate/nodejs-api#-new-eslintoptions) to the plugin, and you can also pass the extra options it adds on top.

Each option lists the release that added it and each later release that changed its default or its meaning. Releases before 3.2.0 were published as `@modyqyw/vite-plugin-eslint`; the version numbers continue across the rename.

## Constructor Options

The common ones are listed below; the link above has the full set.

### `fix`

- Type: `boolean`
- Default: `false`
- Since: v1.0.0

Fix problems automatically. Fixes are written after results are filtered, so an excluded file is not rewritten. With `lintOnStart` on, the scan applies its fixes before transforms start.

### `cache`

- Type: `boolean`
- ESLint default: `false`
- Plugin default: `true`
- Since: v1.0.0

Turn on ESLint's cache. ESLint disables it, the plugin enables it for speed.

### `cacheLocation`

- Type: `string`
- Default: `.eslintcache`
- Since: v1.0.0
- Changed: v3.0.0 — the default became `.eslintcache`. Earlier releases kept the cache in Vite's cache directory.

Where the cache file lives.

## Extra Options

These are the options the plugin adds.

### `test`

- Type: `boolean`
- Default: `false`
- Since: v4.1.0

Run ESLint when Vitest runs Vite (`process.env.VITEST`). A plain `vite --mode test` command does not trigger this option. See [Configuring Vitest](https://vitest.dev/guide/#configuring-vitest).

### `dev`

- Type: `boolean`
- Default: `true`
- Since: v2.1.0

Run ESLint under the `serve` command. See [Command Line Interface](https://vite.dev/guide/#command-line-interface).

### `build`

- Type: `boolean`
- Default: `false`
- Since: v2.1.0
- Changed: v3.0.0 — the default became `false`.

Run ESLint under the `build` command. See [Command Line Interface](https://vite.dev/guide/#command-line-interface).

### `include`

- Type: `string | string[]`
- Default: `['src/**/*.{js,jsx,ts,tsx,vue,svelte}']`
- Since: v1.0.0
- Changed: v2.0.0 — accepts strings only, no regular expressions. The default became the `src` patterns.
- Changed: v6.0.0 — relative patterns resolve against the Vite root. Earlier releases resolved them against the working directory.

The files you want linted. You rarely need to change it, unless `include` and `exclude` overlap.

Patterns resolve against Vite's root. ESLint runs with `cwd` set to that root unless you set `cwd` yourself.

How the value is used depends on which hooks run:

- The plugin selects modules with [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7).
- Full-project scans pass the root-resolved patterns to ESLint's [lintFiles](https://eslint.org/docs/latest/integrate/nodejs-api#-eslintlintfilespatterns), so the patterns must also work with your ESLint version.
- In every mode, the plugin filters results before reporting or writing fixes.

Do not start a pattern with `!`. `include` does not support a negated pattern. Put the file in `exclude` instead.

Empty strings are ignored. If no pattern remains, the plugin lints nothing, even with `lintOnStart` on or `lintDirtyOnly` off.

### `exclude`

- Type: `string | string[]`
- Default: `['**/node_modules/**']`
- Since: v1.0.0
- Changed: v2.0.0 — accepts strings only, no regular expressions. The default became `['node_modules', 'virtual:']`.
- Changed: v6.0.0 — relative patterns resolve against the Vite root. Earlier releases resolved them against the working directory.
- Changed: v6.0.1 — the default became `['**/node_modules/**']`, which excludes nested `node_modules` directories.

The files you do not want linted. You rarely need to change it, unless `include` and `exclude` overlap.

Virtual modules are always ignored, so you do not need to list them here.

Patterns resolve against Vite's root.

Patterns use [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7) syntax.

Patterns match the complete path. To exclude a directory, write `dist/**`; a bare directory name such as `dist` matches only that path.

With `lintOnStart` on or `lintDirtyOnly` off, this value is not passed to ESLint; put the patterns into `include` instead. It still decides which results get reported and fixed.

### `eslintPath`

- Type: `string`
- Default: `"eslint"`
- Since: v1.1.0

Which ESLint to lint with. Loaded in Node.js through [dynamic import](https://javascript.info/modules-dynamic-imports).

Point it at another module that exports the same API to lint with a wrapped ESLint. It must export `ESLint` or `loadESLint`.

A bare package name or `file:` URL is used as is. Relative and absolute paths resolve against the Vite root.

### `formatter`

- Type: `string`
- Default: `"stylish"`
- Since: v1.0.0

Name or path of a formatter, [loaded](https://eslint.org/docs/latest/integrate/nodejs-api#-eslintloadformatternameorpath) to turn results into a human- or machine-readable string.

### `lintInWorker`

- Type: `boolean`
- Default: `false`
- Since: v3.1.0

Lint in a [worker thread](https://nodejs.org/api/worker_threads.html#portpostmessagevalue-transferlist).

Vite builds faster this way. The trade-off: no Vite native error overlay (set `customOverlay: true` for a browser overlay), and the build is not stopped even when the terminal shows errors.

The plugin clones options into the worker. If an option contains a non-cloneable value (such as a function in `overrideConfig`), the plugin throws an error that names the blocked key.

Concurrent transform ids batch into one `lintFiles` call. The plugin waits up to 120 s in `build` and 10 s in `serve` for pending worker jobs to finish. If the wait times out, the plugin stops the worker and logs a warning that results can be missing. In watch mode, the worker stays alive across rebuilds and stops when the watcher closes.

[@nabla/vite-plugin-eslint](https://github.com/nabla/vite-plugin-eslint) and [vite-plugin-checker](https://github.com/fi3ework/vite-plugin-checker) work along the same lines. The former lints in a worker only. The latter shows errors and warnings in the browser.

### `customOverlay`

- Type: `false | true | CustomOverlayOptions`
- Default: `false`
- Since: v5.3.0

Use the plugin's own overlay instead of Vite's native error overlay.

The native overlay pastes ESLint's ANSI-colored `stylish` output in verbatim. The colors are lost, or the escape codes show up.

The custom overlay renders structured results instead. It also works with `lintInWorker`, which the native overlay does not.

- `false`: keep Vite's native overlay. No overlay in worker mode.
- `true`: custom overlay, default styling.
- `{...}`: custom overlay with the styling you pass.

Only applies under `serve`. In `build` mode the native `context.error` blocking behaviour stays.

Environments without a DOM entry (mini-programs, SSR, headless tests) do not load the runtime. No overlay appears in these environments.

If the server returns an HTML entry and the runtime does not ping within the grace window, the plugin warns one time. It then writes to the terminal only.

The panel follows the current results. A file that no longer reports a problem leaves the panel. A deleted file also leaves the panel. The panel keeps its scroll position when results update.

The runtime requires Vite's WebSocket. If `server.hmr` or `server.ws` is `false`, the plugin logs one warning and uses Vite's native overlay or terminal output.

```js
eslint({
  customOverlay: true,
});
// or with styling
eslint({
  customOverlay: {
    position: "tl",
    initialIsOpen: true,
    zIndex: 99999,
    theme: {
      "--vite-plugin-eslint2-bg": "#1a1a2e",
      "--vite-plugin-eslint2-panel-bg": "#16213e",
      "--vite-plugin-eslint2-error": "#ff6b6b",
    },
  },
});
```

#### `customOverlay.position`

- Type: `"tl" | "tr" | "bl" | "br"`
- Default: `"br"`
- Since: v5.3.0

Corner of the viewport that holds the badge and panel.

#### `customOverlay.initialIsOpen`

- Type: `boolean | "error"`
- Default: `"error"`
- Since: v5.3.0

Whether the panel starts open. `"error"` opens it only when there is at least one error.

#### `customOverlay.zIndex`

- Type: `number`
- Default: `99998`
- Since: v5.3.0

The overlay's z-index. Configurable because design systems sometimes sit on high layers.

#### `customOverlay.theme`

- Type: `Partial<Record<ThemeKey, string>>`
- Since: v5.3.0

Override the overlay's CSS variables. The keys are fixed:

- `--vite-plugin-eslint2-bg`
- `--vite-plugin-eslint2-panel-bg`
- `--vite-plugin-eslint2-error`
- `--vite-plugin-eslint2-warning`
- `--vite-plugin-eslint2-text`
- `--vite-plugin-eslint2-font-mono`
- `--vite-plugin-eslint2-radius`

### `lintOnStart`

- Type: `boolean`
- Default: `false`
- Since: v2.0.0

Lint the files matched by `include` once, in `buildStart`, to catch problems early. Runs in both `serve` and `build`.

The scan results are reused by later transforms until a file changes, so each problem is reported once. With `fix: true`, the cache holds the post-fix results.

In `serve`, the plugin logs lint errors and starts the dev server. In `build`, a lint error stops the build.

Without a warm cache and with `lintInWorker` off, this makes the first Vite startup noticeably slower.

### `lintDirtyOnly`

- Type: `boolean`
- Default: `true`
- Since: v4.0.0

Outside `buildStart`, lint only the files that changed and are not matched by `exclude`.

When off, lint the entire project once per build. In dev, the first matching transform after a matching file changes scans again. Results that match `exclude` are dropped before fixes run.

Concurrent transforms are batched into one `lintFiles` call. With `lintOnStart` on, the full-scan results are reused until a file changes.

### `emitError`

- Type: `boolean`
- Default: `true`
- Since: v1.1.0

Report errors.

### `emitErrorAsWarning`

- Type: `boolean`
- Default: `false`
- Since: v1.2.0

Report errors as warnings. Handy while prototyping. This flips the output channel only; the formatter still prints the original severity. When `emitWarningAsError` is on too, a promoted warning still counts as an error for the output channel.

### `emitWarning`

- Type: `boolean`
- Default: `true`
- Since: v1.1.0

Report warnings.

### `emitWarningAsError`

- Type: `boolean`
- Default: `false`
- Since: v1.2.0

Report warnings as errors. This flips the output channel only; the formatter still prints the original severity. When `emitErrorAsWarning` is on too, an error that was not flipped still counts as an error for the output channel.
