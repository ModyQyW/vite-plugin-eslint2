# Migration

This page covers two source packages. Find yours in `package.json`, then read only that section.

| Package in `package.json`     | Relation to `vite-plugin-eslint2`                          | Section                                                             |
| ----------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------- |
| `vite-plugin-eslint`          | Another project. `vite-plugin-eslint2` was forked from it. | [From vite-plugin-eslint](#from-vite-plugin-eslint)                 |
| `@modyqyw/vite-plugin-eslint` | The same project under its old name, up to v3.1.6.         | [From @modyqyw/vite-plugin-eslint](#from-modyqywvite-plugin-eslint) |

Both sections move you to the current `vite-plugin-eslint2`. It needs Vite 8, ESLint 10 and Node.js `^20.19.0 || >=22.12.0`, and it is ESM only. [Version Compatibility](./compatibility) has the ranges of each release.

## From vite-plugin-eslint

[gxmari007/vite-plugin-eslint](https://github.com/gxmari007/vite-plugin-eslint) has had no release since v1.8.1 (August 2022). Its options and behaviour differ from `vite-plugin-eslint2` in several places.

### 1. Upgrade the host tools

Upgrade Node.js, Vite and ESLint first. `vite-plugin-eslint` 1.8.1 declares `vite >=2` and `eslint >=7`, so it does not stop you, but `vite-plugin-eslint2` does not load in Vite 7 or ESLint 9.

ESLint 10 reads flat config (`eslint.config.js`) only. Move a `.eslintrc*` file to flat config before you continue. See ESLint's [migration guide](https://eslint.org/docs/latest/use/configure/migration-guide).

### 2. Replace the package

```sh
npm uninstall vite-plugin-eslint
npm install vite-plugin-eslint2 -D
```

```diff
- import eslint from 'vite-plugin-eslint'
+ import eslint from 'vite-plugin-eslint2'
```

Do not install `@types/eslint`. ESLint 10 ships its own types.

### 3. Replace the removed options

| `vite-plugin-eslint` | `vite-plugin-eslint2`                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `failOnError`        | Errors stop the build by default. To keep the build running, set `emitErrorAsWarning: true`.  |
| `failOnWarning`      | Warnings do not stop the build by default. To stop the build, set `emitWarningAsError: true`. |

### 4. Change a `formatter` function

`formatter` takes a string only: the name of a formatter or the path to a formatter module. Move a formatter function into its own module and pass its path.

### 5. Check the changed defaults

| Option          | `vite-plugin-eslint`                                                        | `vite-plugin-eslint2`                     |
| --------------- | --------------------------------------------------------------------------- | ----------------------------------------- |
| `cache`         | ESLint's default, `false`                                                   | `true`                                    |
| `cacheLocation` | `.eslintcache` in Vite's `cacheDir`                                         | `.eslintcache` in the ESLint `cwd`        |
| `include`       | `['**/*.js', '**/*.jsx', '**/*.ts', '**/*.tsx', '**/*.vue', '**/*.svelte']` | `['src/**/*.{js,jsx,ts,tsx,vue,svelte}']` |
| `exclude`       | `['**/node_modules/**']`                                                    | `['node_modules', 'virtual:']`            |

If your source files are not in `src`, set `include`. Add `.eslintcache` to `.gitignore`.

### 6. Check when the plugin runs

`vite-plugin-eslint` runs in every command. `vite-plugin-eslint2` runs only in the commands you turn on:

| Command      | `vite-plugin-eslint` | `vite-plugin-eslint2`                  |
| ------------ | -------------------- | -------------------------------------- |
| `vite dev`   | Runs                 | Runs. Option: `dev`, default `true`.   |
| `vite build` | Runs                 | Off. Option: `build`, default `false`. |
| Vitest       | Runs                 | Off. Option: `test`, default `false`.  |

To lint during `vite build`, as `vite-plugin-eslint` did, set `build: true`.

`vite-plugin-eslint2` also skips virtual modules: IDs that start with `virtual:` or `\0`, and IDs without a `/`. Remove the patterns you added for them.

### 7. Look at the new options

These options do not exist in `vite-plugin-eslint`. Their defaults keep the plugin's behaviour simple, so you can add them later. The [Options](./options) page describes each one.

`test`, `dev`, `build`, `lintInWorker`, `lintDirtyOnly`, `emitErrorAsWarning`, `emitWarningAsError`, `customOverlay`.

## From @modyqyw/vite-plugin-eslint

`@modyqyw/vite-plugin-eslint` is the old name of this project. The last release under that name is v3.1.6. The next release, v3.2.0, used the new name, and the version numbers continue from there. The options and their defaults did not change with the rename.

### 1. Upgrade the host tools

| Tool   | `@modyqyw/vite-plugin-eslint` 3.1.6 | `vite-plugin-eslint2` 6.x |
| ------ | ----------------------------------- | ------------------------- |
| Vite   | `^2` to `^4`                        | `^8`                      |
| ESLint | `^7` to `^8`                        | `^10`                     |
| Node   | `>=14.18`                           | `^20.19.0 \|\| >=22.12.0` |

ESLint 10 reads flat config (`eslint.config.js`) only. Move a `.eslintrc*` file to flat config before you continue. See ESLint's [migration guide](https://eslint.org/docs/latest/use/configure/migration-guide).

### 2. Replace the package

```sh
npm uninstall @modyqyw/vite-plugin-eslint @types/eslint
npm install vite-plugin-eslint2 -D
```

```diff
- import eslint from '@modyqyw/vite-plugin-eslint'
+ import eslint from 'vite-plugin-eslint2'
```

ESLint 10 ships its own types, so `@types/eslint` is no longer necessary.

### 3. Follow the major-version steps

Your options keep working, but the major versions after 3.x changed some behaviour. Do the steps for 4.0, 5.0 and 6.0 on the [Upgrade](./upgrade) page. The 6.0 steps cover the ESM-only package and the new pattern resolution.

### 4. Look at the new options

These options came after v3.1.6. Their defaults keep the v3.1.6 behaviour, except `test`.

| Option          | Since  | Default | Note                                                                                                       |
| --------------- | ------ | ------- | ---------------------------------------------------------------------------------------------------------- |
| `lintDirtyOnly` | v4.0.0 | `true`  | Outside `buildStart`, lints only the changed files, as v3.1.6 already did.                                 |
| `test`          | v4.1.0 | `false` | v3.1.6 ran under Vitest, because Vitest starts Vite with the `serve` command. Set `test: true` to keep it. |
| `customOverlay` | v5.3.0 | `false` | A browser overlay that renders the lint results.                                                           |

## After the migration

```ts
// vite.config.ts
import { defineConfig } from "vite";
import eslint from "vite-plugin-eslint2";

export default defineConfig({
  plugins: [eslint()],
});
```

A good starting point for day-to-day work:

```ts
export default defineConfig({
  plugins: [
    eslint({
      fix: true,
      lintInWorker: true,
      lintOnStart: true,
    }),
  ],
});
```
