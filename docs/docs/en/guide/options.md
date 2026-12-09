# Options

You can pass ESLint [Node.js API constructor options](https://eslint.org/docs/developer-guide/nodejs-api#-new-eslintoptions) to the plugin, and you can also pass the extra options it adds on top.

## Constructor Options

The common ones are listed below; the link above has the full set.

### `fix`

- Type: `boolean`
- Default: `false`

Fix problems automatically.

### `cache`

- Type: `boolean`
- ESLint default: `false`
- Plugin default: `true`

Turn on ESLint's cache. ESLint disables it, the plugin enables it for speed.

### `cacheLocation`

- Type: `string`
- Default: `.eslintcache`

Where the cache file lives.

## Extra Options

These are the options the plugin adds.

### `test`

- Type: `boolean`
- Default: `false`

Run ESLint under `test` mode. See [Command Line Interface](https://vite.dev/guide/#command-line-interface) and [Configuring Vitest](https://vitest.dev/guide/#configuring-vitest).

### `dev`

- Type: `boolean`
- Default: `true`

Run ESLint under the `serve` command. See [Command Line Interface](https://vite.dev/guide/#command-line-interface).

### `build`

- Type: `boolean`
- Default: `false`

Run ESLint under the `build` command. See [Command Line Interface](https://vite.dev/guide/#command-line-interface).

### `include`

- Type: `string | string[]`
- Default: `['src/**/*.{js,jsx,ts,tsx,vue,svelte}']`

The files you want linted. You rarely need to change it, unless `include` and `exclude` overlap.

Patterns resolve against `process.cwd()`. ESLint finds its config file and resolves relative patterns from `cwd`, which defaults to `process.cwd()`.

How the value is used depends on which hooks run:

- The plugin selects modules with [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7).
- Full-project scans pass the patterns to ESLint's [lintFiles](https://eslint.org/docs/latest/integrate/nodejs-api#-eslintlintfilespatterns), so the patterns must also work with your ESLint version.
- In every mode, the plugin filters results before reporting or writing fixes.

Do not start a pattern with `!`. `include` does not support a negated pattern. Put the file in `exclude` instead.

### `exclude`

- Type: `string | string[]`
- Default: `['node_modules', 'virtual:']`

The files you do not want linted. You rarely need to change it, unless `include` and `exclude` overlap.

Virtual modules are always ignored, so you do not need to list them here.

Patterns resolve against `process.cwd()`.

Patterns use [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7) syntax.

With `lintOnStart` on or `lintDirtyOnly` off, this value is not passed to ESLint; put the patterns into `include` instead. It still decides which results get reported and fixed.

### `eslintPath`

- Type: `string`
- Default: `"eslint"`

Which ESLint to lint with. Loaded through [dynamic import](https://javascript.info/modules-dynamic-imports), so read [server.fs](https://vite.dev/config/server-options#server-fs-allow) first.

For the flat config system in ESLint v8, set this to `'eslint/use-at-your-own-risk'`. Put a flat config file in the project root. If your config lives elsewhere, set the `ESLINT_USE_FLAT_CONFIG` environment variable to true. Pass `overrideConfigFile` as well.

See [Flat config rollout plans](https://eslint.org/blog/2023/10/flat-config-rollout-plans/) and [Configuration Files (New)](https://eslint.org/docs/latest/use/configure/configuration-files-new).

ESLint v10.0.0 and newer only read flat config and no longer provide `'eslint/use-at-your-own-risk'`. See [ESLint v10.0.0 released](https://eslint.org/blog/2026/02/eslint-v10.0.0-released/).

### `formatter`

- Type: `string`
- Default: `"stylish"`

Name or path of a formatter, [loaded](https://eslint.org/docs/developer-guide/nodejs-api#-eslintloadformatternameorpath) to turn results into a human- or machine-readable string.

### `lintInWorker`

- Type: `boolean`
- Default: `false`

Lint in a [worker thread](https://nodejs.org/api/worker_threads.html#portpostmessagevalue-tran).

Vite builds faster this way. The trade-off: no error overlay, and the build is not stopped even when the terminal shows errors.

The build waits for the worker to finish its lint jobs before it stops the worker. The wait is limited to 120 s. After that, the plugin stops the worker and warns that results can be missing.

[@nabla/vite-plugin-eslint](https://github.com/nabla/vite-plugin-eslint) and [vite-plugin-checker](https://github.com/fi3ework/vite-plugin-checker) work along the same lines. The former lints in a worker only. The latter shows errors and warnings in the browser.

### `customOverlay`

- Type: `false | true | CustomOverlayOptions`
- Default: `false`

Use the plugin's own overlay instead of Vite's native error overlay.

The native overlay pastes ESLint's ANSI-colored `stylish` output in verbatim. The colors are lost, or the escape codes show up.

The custom overlay renders structured results instead. It also works with `lintInWorker`, which the native overlay does not.

- `false`: keep Vite's native overlay. No overlay in worker mode.
- `true`: custom overlay, default styling.
- `{...}`: custom overlay with the styling you pass.

Only applies under `serve`. In `build` mode the native `context.error` blocking behaviour stays.

Environments without a DOM entry (mini-programs, SSR, headless tests) do not load the runtime. No overlay appears in these environments.

If the server returns an HTML entry and the runtime does not ping within the grace window, the plugin warns one time. It then writes to the terminal only.

The panel follows the current results. A file that no longer reports a problem leaves the panel. A deleted file also leaves the panel.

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

Corner of the viewport that holds the badge and panel.

#### `customOverlay.initialIsOpen`

- Type: `boolean | "error"`
- Default: `"error"`

Whether the panel starts open. `"error"` opens it only when there is at least one error.

#### `customOverlay.zIndex`

- Type: `number`
- Default: `99998`

The overlay's z-index. Configurable because design systems sometimes sit on high layers.

#### `customOverlay.theme`

- Type: `Partial<Record<ThemeKey, string>>`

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

Lint the files matched by `include` once, in `buildStart`, to catch problems early.

Without a warm cache and with `lintInWorker` off, this makes the first Vite startup noticeably slower.

### `lintDirtyOnly`

- Type: `boolean`
- Default: `true`

Outside `buildStart`, lint only the files that changed and are not matched by `exclude`.

When off, lint the entire project once per build. In dev, the first matching transform after a matching file changes scans again. Results that match `exclude` are dropped before fixes run.

### `emitError`

- Type: `boolean`
- Default: `true`

Report errors.

### `emitErrorAsWarning`

- Type: `boolean`
- Default: `false`

Report errors as warnings. Handy while prototyping.

### `emitWarning`

- Type: `boolean`
- Default: `true`

Report warnings.

### `emitWarningAsError`

- Type: `boolean`
- Default: `false`

Report warnings as errors.
