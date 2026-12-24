# Upgrade

## To 6.0

6.0 is a major release. It removes the CommonJS build, requires Vite 8 and ESLint 10, and resolves `include` and `exclude` against the Vite root.

### 1. Check the requirements

| Tool   | Version                   |
| ------ | ------------------------- |
| Node   | `^20.19.0 \|\| >=22.12.0` |
| Vite   | `^8.0.0`                  |
| ESLint | `^10.0.0`                 |

Upgrade in this order: Node, Vite, ESLint, then the plugin. [Version Compatibility](./compatibility) has the full table.

```sh
npm install vite-plugin-eslint2@^6 -D
```

### 2. Remove `@types/eslint`

ESLint 10 ships its own types. An installed `@types/eslint` shadows them.

```sh
npm uninstall @types/eslint
```

### 3. Replace `require` with `import`

The package no longer has a CommonJS entry.

- `vite.config.ts` and `vite.config.mjs` need no change.
- A CommonJS config (`vite.config.cjs`) must become `vite.config.mjs`, or the project must set `"type": "module"`.
- A tool that loads the plugin with `require("vite-plugin-eslint2")` fails with `ERR_REQUIRE_ESM`. Switch that tool to `import`.

### 4. Check `include` and `exclude`

Both options resolve against the Vite root now. Earlier releases resolved relative patterns against the working directory.

If a script starts Vite from another directory, a pattern such as `src/**/*.ts` matches the files next to `vite.config.ts`, not the files next to the working directory. Keep the pattern if that is what you want. Otherwise pass an absolute pattern.

Full-project scans pass the root-resolved patterns to `eslint.lintFiles`, so they must also work with your ESLint configuration.

### 5. Check the ESLint options you pass

ESLint 10 uses flat config. `overrideConfig` takes flat config objects, and `overrideConfigFile` takes a flat config file. The plugin passes both through unchanged.

### Defaults

No default changed between 5.x and 6.0.0. The unreleased changes set the default `exclude` to `['**/node_modules/**']`, which excludes nested `node_modules` directories; set `exclude: ['node_modules', 'virtual:']` to keep the 6.0.0 default. [Options](./options) records each option and its history.

## To 5.0

### Remove `chokidar`

5.0.0 removed the `chokidar` option. It had no replacement: in 4.x, `chokidar: true` started a second watcher for the `include` patterns, and 5.x lints through Vite's own hooks only.

Delete the option. If you used it for a first full scan, set `lintOnStart: true` instead.

### Check Node

5.0.0 requires `node >=18`. This floor arrived in 4.3.1, so it is new only for releases before 4.3.1, which accepted `node >=14.18`.

## To 4.0

4.0.0 rewrote the plugin internals. The options and their defaults stay the same as in 3.x, and 4.0.0 adds `lintDirtyOnly` (default `true`), which keeps the 3.x behaviour.

Releases from 3.0.0 to 3.3.0 need no other step. The package name changed in 3.2.0; to replace the old name, see [Migration](./migration#from-modyqywvite-plugin-eslint).
