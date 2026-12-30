# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [6.1.0](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v6.0.1...v6.1.0) (2026-12-30)

### Features

* **core:** export CustomOverlayOptions, ThemeKey, and FilterPattern types ([de7f199](https://github.com/ModyQyW/vite-plugin-eslint2/commit/de7f19906df7143237917ee4027f5b3d8cb41c93)) - by @ModyQyW

### Bug Fixes

* **core:** disable clean overlay badge and add keyboard dismissal ([e35b9c3](https://github.com/ModyQyW/vite-plugin-eslint2/commit/e35b9c3f6400198b79c08e0a32295e778dcb8221)) - by @ModyQyW
* **core:** escape overlay preamble, isolate theme vars, and wrap long messages ([676b189](https://github.com/ModyQyW/vite-plugin-eslint2/commit/676b18917000d4e780f070bb9c47c5bb25377439)) - by @ModyQyW
* **core:** harden worker lifecycle, serve lintOnStart, overlay WS check, and Vitest apply ([2121d12](https://github.com/ModyQyW/vite-plugin-eslint2/commit/2121d128fd99c6eaf1ddc10c72631e826407cee0)) - by @ModyQyW
* **core:** isolate batched lint errors and guard stale scans ([47eda99](https://github.com/ModyQyW/vite-plugin-eslint2/commit/47eda99fab9d78f780b4cca9fd6f8f60713a2c17)) - by @ModyQyW
* **core:** resolve overlay runtime with Vite base and stop dev worker ([cfd6a5a](https://github.com/ModyQyW/vite-plugin-eslint2/commit/cfd6a5aea6e3063852becb4ceda5c521ecdb57e5)) - by @ModyQyW
* **test:** resolve paths against repo base for platform-agnostic tests ([6d94085](https://github.com/ModyQyW/vite-plugin-eslint2/commit/6d94085e8deeaa629a1cf04d4e8496bd1a3411d2)) - by @ModyQyW
* **test:** use normalizePath for cross-platform hook filter tests ([50cdcd5](https://github.com/ModyQyW/vite-plugin-eslint2/commit/50cdcd59e5964bf31a8145c51795ee70f31a6489)) - by @ModyQyW

## [6.0.1](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v6.0.0...v6.0.1) (2026-12-25)

### Bug Fixes

* **core:** close correctness holes in filtering, errors, and options ([898a316](https://github.com/ModyQyW/vite-plugin-eslint2/commit/898a31693b7660279329598729a512b1063f0fe0)) - by @ModyQyW
* **core:** complete worker error and eslintPath hardening ([947c7bb](https://github.com/ModyQyW/vite-plugin-eslint2/commit/947c7bbfe08e1efb08250195435b48e08b59cde8)) - by @ModyQyW
* **core:** preserve overlay scroll and add runtime tests ([56e4f85](https://github.com/ModyQyW/vite-plugin-eslint2/commit/56e4f858e0464234c5424e1ab41bd8fa1472243a)) - by @ModyQyW
* **core:** restore exhaustive typing in worker message dispatch ([aac5908](https://github.com/ModyQyW/vite-plugin-eslint2/commit/aac5908800ac2a91b649af6a6bc19ced1253d86a)) - by @ModyQyW

### Performance Improvements

* **core:** batch lint passes and reuse state across rebuilds ([77664a3](https://github.com/ModyQyW/vite-plugin-eslint2/commit/77664a366ed3d7034775823b5b2af45c4af726e5)) - by @ModyQyW

## [6.0.0](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v5.3.2...v6.0.0) (2026-12-09)

### ⚠ BREAKING CHANGES

* require Vite 8 and ESLint 10, ship ESM only

### Features

* require Vite 8 and ESLint 10, ship ESM only ([7ce811d](https://github.com/ModyQyW/vite-plugin-eslint2/commit/7ce811de8aafb0d179199d7b27a0e76d4c2d3a3d)) - by @ModyQyW

## [5.3.2](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v5.3.1...v5.3.2) (2026-12-09)

**Note:** Version bump only for package monorepo

## [5.3.1](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v5.3.0...v5.3.1) (2026-12-09)

### Features

- **docs:** add canonical, Open Graph and Twitter tags ([47bace8](https://github.com/ModyQyW/vite-plugin-eslint2/commit/47bace8e8400b988597e7f310210ef0e678cb15b)) - by @ModyQyW
- **docs:** add structured data and a home page h1 ([97b1701](https://github.com/ModyQyW/vite-plugin-eslint2/commit/97b17012851ca4dbcdd53d95c5c31d804e7f9ca5)) - by @ModyQyW
- **docs:** make the sitemap, hreflang and llms.txt links absolute ([dead752](https://github.com/ModyQyW/vite-plugin-eslint2/commit/dead75231a6a63a1a952f8821264367c77fab551)) - by @ModyQyW
- **docs:** rename the Why page and answer why not ([52b8edb](https://github.com/ModyQyW/vite-plugin-eslint2/commit/52b8edba5f4755bcdb520bbdf908662a2b3d6d5a)) - by @ModyQyW

### Bug Fixes

- **docs:** point the zh nav at a route that exists ([c0781e1](https://github.com/ModyQyW/vite-plugin-eslint2/commit/c0781e19c6be8a7cb5ed4cf05e39aba4d8e383e2)) - by @ModyQyW
- keep the overlay current, the worker results and the lint filtering ([078779e](https://github.com/ModyQyW/vite-plugin-eslint2/commit/078779e73000ae1cbf8b668cef05e7b58a4f32d1)) - by @ModyQyW

## [5.3.0](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v5.2.0...v5.3.0) (2026-06-23)

### Features

- **core:** add customOverlay option for browser-native ESLint overlay ([#52](https://github.com/ModyQyW/vite-plugin-eslint2/issues/52)) ([0f45ff5](https://github.com/ModyQyW/vite-plugin-eslint2/commit/0f45ff5902c4133cafd1c5ba98c8e0e150a7b726)) - by @ModyQyW

## [5.2.0](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v5.1.0...v5.2.0) (2026-06-22)

**Note:** Version bump only for package monorepo

## [5.1.0](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v5.0.5...v5.1.0) (2026-03-23)

### Features

- support vite8 ([7679284](https://github.com/ModyQyW/vite-plugin-eslint2/commit/7679284600464495ea8b9781246e565ba7425ca8)) - by @ModyQyW

## [5.0.5](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v5.0.4...v5.0.5) (2026-02-09)

### Features

- support eslint v10, bump example ([4f53f72](https://github.com/ModyQyW/vite-plugin-eslint2/commit/4f53f722b542f36283d8d4558adcd368adc7138b)) - by @ModyQyW

## [5.0.4](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v5.0.3...v5.0.4) (2025-07-04)

### Bug Fixes

- support vite 7 ([22ae6ed](https://github.com/ModyQyW/vite-plugin-eslint2/commit/22ae6edac921b313f472d37f3369e1a7f8ae7582)) - by @ModyQyW

## [5.0.3](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v5.0.2...v5.0.3) (2024-11-26)

**Note:** Version bump only for package monorepo

## [5.0.2](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v5.0.1...v5.0.2) (2024-11-08)

### Bug Fixes

- correct id & filePath params ([1ac2b85](https://github.com/ModyQyW/vite-plugin-eslint2/commit/1ac2b85af8c7205bf1a5c49ba523e354b46eb44a)) - by @

## [5.0.1](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v5.0.0...v5.0.1) (2024-10-19)

**Note:** Version bump only for package monorepo

## [5.0.0](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v4.4.2...v5.0.0) (2024-10-01)

### ⚠ BREAKING CHANGES

- remove chokidar option

### Features

- remove chokidar option ([e33e7f0](https://github.com/ModyQyW/vite-plugin-eslint2/commit/e33e7f0f09b61eba0a0d686c62004658d2a01380)) - by @ModyQyW

### Bug Fixes

- fix wrong colorize ([cc20565](https://github.com/ModyQyW/vite-plugin-eslint2/commit/cc20565c1463c73ce31641771ccbdcf25c2ea05a)) - by @ModyQyW
- remove extra parsing ([495b39f](https://github.com/ModyQyW/vite-plugin-eslint2/commit/495b39f41b278224690e636f2e1745cd9eefcb0d)) - by @ModyQyW
- terminate worker if possible ([3304fb4](https://github.com/ModyQyW/vite-plugin-eslint2/commit/3304fb4719121f1a0b7be9610a7a1e21efaf5935)) - by @ModyQyW

## [4.4.2](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v4.4.1...v4.4.2) (2024-09-25)

### Bug Fixes

- eslintInstance may not be initialized when calling lintFiles in the worker ([#40](https://github.com/ModyQyW/vite-plugin-eslint2/issues/40)) ([afc7bee](https://github.com/ModyQyW/vite-plugin-eslint2/commit/afc7bee0f04a7eb467dab49351bbb25e94bbd2f4)) - by @fuxichen
- fix types ([654c4bc](https://github.com/ModyQyW/vite-plugin-eslint2/commit/654c4bc018225f8805e597fde27aee8ec810e0b9)) - by @ModyQyW

## [4.4.1](https://github.com/ModyQyW/vite-plugin-eslint2/compare/v4.4.0...v4.4.1) (2024-09-11)

- fix: make `@types/eslint` optional

## 4.4.0 (2024-02-24)

- feat: support `eslint@9`
- feat: try `loadESLint` first, fallback to read explicit classes

## 4.3.1 (2023-11-17)

- chore: update `peerDependencies`

## 4.3.0 (2023-10-23)

- feat: support `rollup@4` and `vite@5`, **ATTENTION**: `rollup@4` is supported since `vite@5.0.0-beta.10`

## 4.2.0 (2023-10-19)

- feat: try to support flat config system

## 4.1.0 (2023-08-21)

- feat: add `test` option

## 4.0.3 (2023-08-17)

- revert: revert "fix: transform errors ↔ warnings for real emitErrorAsWarning and emitWarningAsError"

## 4.0.2 (2023-08-16)

- fix: transform errors ↔ warnings for real emitErrorAsWarning and emitWarningAsError

## 4.0.1 (2023-08-16)

- fix: fix internal function `shouldIgnoreModule` judgement

## 4.0.0 (2023-08-15)

I completely rewrote the plugin. It's still backward compatible, but there is still a possibility that the changes may affect some projects. So I bumped a major version.

- feat: add `lintDirtyOnly` option
- feat: add `debug`
- types: add descriptions
- docs: update README
- feat!: update **internal functions**

## 3.3.0 (2023-03-09)

- build: switch to `unbuild`
- feat: export more types

## 3.2.1 (2023-01-31)

- fix: fix eslint initial params

## 3.2.0 (2023-01-31)

This project is named `vite-plugin-eslint2` now.

- feat: add `chokidar` option
- fix: use `__dirname` directly by accident
- fix: maybe lint files should be ignored
- build: update minify and generate sourcemap

## 3.1.6 (2023-01-04)

- perf: better emit handling

## 3.1.5 (2023-01-04)

- build: switch to rollup
- refactor: `shouldIgnore` function

## 3.1.4 (2022-12-28)

- fix: fix judge order

## 3.1.3 (2022-12-27)

- fix: fix judge order

## 3.1.2 (2022-12-20)

- perf: avoid empty log

## 3.1.1 (2022-12-20)

- perf: avoid logging twice for one file

## 3.1.0 (2022-12-16)

- feat: add `lintInWorker` option
- perf: initialESLint params

## 3.0.1 (2022-12-15)

- fix: fix build

## 3.0.0 (2022-12-09)

- feat: support `vite@4`
- feat!: require `node>=14.18`
- feat!: `build` option defaults to `false`
- feat!: `cacheLocation` option defaults to `.eslintcache`
- feat: esm by default
  - don't be afraid as commonjs is also supported

## 2.1.1 (2022-12-04)

- fix: fix ESLint options lost

## 2.1.0 (2022-11-28)

- feat: add `dev` and `build` option

## 2.0.14 (2022-11-25)

- perf: improve types

## 2.0.13 (2022-11-25)

- refactor

## 2.0.12 (2022-11-25)

- revert: revert `perf: reduce dependencies`, which breaks vite@2

## 2.0.11 (2022-11-24)

- perf: reduce dependencies

## 2.0.10

- fix: fix build

## 2.0.9

- perf: use `config.cacheDir` to get default `cacheLocation`

## 2.0.8

- fix: pass `ctx` to lintFiles method

## 2.0.7

- fix: warning styles

## 2.0.6

- fix: fix typo

## 2.0.5

- perf: warn when `lintOnStart` is true

## 2.0.4

- perf: import path from `node:path` instead of `path`
- fix: fix `type: "module"` support

## 2.0.3

Just update `peerDependencies` in `package.json`.

## 2.0.2

- fix: omit keys to avoid `new ESLint` error

## 2.0.1

- fix: fix type

## 2.0.0

This version supports vite@2 and vite@3. The breaking changes are caused by aligning behaviors with `ESLint` Node.js API.

- feat!: remove `throwOnError` and `throwOnWarning` options (marked as `deprecated` before)
- feat!: `include` and `exclude` options now accept `string | string[]` only to align with `eslint.lintFiles`
- feat: add `lintOnStart` option
- feat: exclude `virtual:` by default

## 1.4.1

- fix: show error message when importing `eslint` if possible
- fix: include `shims` into `dist`

## 1.4.0

- feat: support `vite@3`
- feat: ignore virtual modules
- perf: not to add `build.outDir` into `exclude`
- fix: fix `then` handling

## 1.3.2

- fix: remove `allowSyntheticDefaultImports` and `esModuleInterop` in `tsconfig.json`

## 1.3.1

- fix: fix regressions

## 1.3.0

- feat: include `.svelte` files by default

## 1.2.0

- perf: better output format
- feat: add `emitErrorAsWarning` and `emitWarningAsError` options

## 1.1.0

- fix: fix `index.html` dealing

## 1.1.0-beta.1

- feat: support ESLint options
- feat: recommend `throwOnError` -> `emitError` and `throwOnWarning` -> `emitWarning`

The plugin recommends `emitError` / `emitWarning` instead of `throwOnError` / `throwOnWarning` now. However, you can stay with `throwOnError` / `throwOnWarning` safely. This is a backward-compatible version update.

## 1.1.0-beta.0

- feat: add `eslintPath` option

## 1.0.0

Initial release.
