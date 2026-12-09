# Version Compatibility

Each release supports one range of Vite, ESLint, `@types/eslint` and Node. Read the table before you upgrade. Run `npm ls vite-plugin-eslint2` to see which version you have.

## Requirements

Releases before 3.2.0 were published as `@modyqyw/vite-plugin-eslint`. The version numbers continue across the rename.

| Plugin         | Vite         | ESLint        | `@types/eslint`        | Node                      |
| -------------- | ------------ | ------------- | ---------------------- | ------------------------- |
| 6.x            | `^8`         | `^10`         | Not used               | `^20.19.0 \|\| >=22.12.0` |
| 5.1.0 – 5.3.2  | `^2` to `^8` | `^7` to `^10` | `^7` to `^9`, optional | `>=18`                    |
| 5.0.5          | `^2` to `^7` | `^7` to `^10` | `^7` to `^9`, optional | `>=18`                    |
| 5.0.4          | `^2` to `^7` | `^7` to `^9`  | `^7` to `^9`, optional | `>=18`                    |
| 5.0.3          | `^2` to `^6` | `^7` to `^9`  | `^7` to `^9`, optional | `>=18`                    |
| 4.4.1 – 5.0.2  | `^2` to `^5` | `^7` to `^9`  | `^7` to `^9`, optional | `>=18`                    |
| 4.4.0          | `^2` to `^5` | `^7` to `^9`  | `^7` to `^9`           | `>=18`                    |
| 4.3.1          | `^2` to `^5` | `^7` to `^8`  | `^7` to `^8`           | `>=18`                    |
| 4.3.0          | `^2` to `^5` | `^7` to `^8`  | `^7` to `^8`           | `>=14.18`                 |
| 3.0.0 – 4.2.0  | `^2` to `^4` | `^7` to `^8`  | `^7` to `^8`           | `>=14.18`                 |
| 2.0.10 – 2.1.1 | `^2` to `^3` | `^7` to `^8`  | `^7` to `^8`           | `>=12.2`                  |
| 1.4.0 – 2.0.9  | `^2` to `^3` | `^7` to `^8`  | `^7` to `^8`           | Not declared              |
| 1.3.2          | `^2`         | `^7` to `^8`  | `^7` to `^8`           | Not declared              |
| 1.0.0 – 1.3.1  | `^2`         | Not declared  | Not declared           | Not declared              |

- `@types/eslint` "optional" means the package manager does not install it and does not warn when it is missing. Install it only when your ESLint version has no types of its own.
- 6.x does not declare `@types/eslint`. ESLint 10 ships its own types. Remove `@types/eslint` from the project, because it can hide the types that ESLint 10 provides.
- ESLint 10 needs Node `^20.19.0 || ^22.13.0 || >=24`, which is higher than the plugin's own range. Use the higher of the two.

## Module format

Version 6.x is ESM only. The package exports one entry: `dist/index.mjs`, with `dist/index.d.mts` for the types. `require("vite-plugin-eslint2")` fails with `ERR_REQUIRE_ESM`.

- `vite.config.ts` and `vite.config.mjs` need no change. Use `import`.
- A CommonJS config (`vite.config.cjs`) must become `vite.config.mjs`, or the project must set `"type": "module"` in its `package.json`.
- A tool that loads the plugin with `require` must switch to `import`.

Version 5.x and earlier export both ESM and CommonJS.

## If the ranges do not match

A package manager prints a peer dependency warning after install. A real mismatch shows up at runtime instead: Vite refuses to start, or ESLint fails to load.

1. Read the warning first. It names the package and the ranges.
2. Upgrade the host tool (Vite, ESLint, Node) or pin the plugin to a release that supports it. The table above and [Upgrade](./upgrade) give the release.
