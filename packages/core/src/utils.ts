import { isAbsolute, posix, resolve } from "node:path";
import picomatch from "picomatch";
import { normalizePath } from "vite";
import type {
  ESLintPluginUserOptions,
  FilterPattern,
  ResolvedOptions,
} from "./types";

export const getOptions = ({
  test,
  dev,
  build,
  cache,
  include,
  exclude,
  eslintPath,
  formatter,
  lintInWorker,
  lintOnStart,
  lintDirtyOnly,
  emitError,
  emitErrorAsWarning,
  emitWarning,
  emitWarningAsError,
  customOverlay,
  ...eslintConstructorOptions
}: ESLintPluginUserOptions = {}): ResolvedOptions => ({
  plugin: {
    test: test ?? false,
    dev: dev ?? true,
    build: build ?? false,
    include: include ?? ["src/**/*.{js,jsx,ts,tsx,vue,svelte}"],
    exclude: exclude ?? ["node_modules", "virtual:"],
    eslintPath: eslintPath ?? "eslint",
    formatter: formatter ?? "stylish",
    lintInWorker: lintInWorker ?? false,
    lintOnStart: lintOnStart ?? false,
    lintDirtyOnly: lintDirtyOnly ?? true,
    emitError: emitError ?? true,
    emitErrorAsWarning: emitErrorAsWarning ?? false,
    emitWarning: emitWarning ?? true,
    emitWarningAsError: emitWarningAsError ?? false,
    customOverlay: customOverlay ?? false,
  },
  eslint: {
    cache: cache ?? true,
    ...eslintConstructorOptions,
  },
});

// The characters that `createFilter` escapes in the root before it joins a
// pattern, so that the root path is not read as glob syntax.
const GLOB_SYNTAX = /[-^$*+?.()|[\]{}]/gu;

/**
 * Build the RegExps that Vite's `createFilter` builds for the same patterns and
 * root. Use them in the `transform` hook filter.
 *
 * The hook filter then accepts exactly the modules that the linter filter
 * accepts. A plain string pattern does not do that, because Vite resolves it
 * against `process.cwd()`.
 *
 * Keep this function in step with `getMatcherString` in Vite's `createFilter`.
 */
export const toRootFilterRegExps = (patterns: FilterPattern, root: string) => {
  const base = normalizePath(resolve(root)).replace(GLOB_SYNTAX, "\\$&");
  return [patterns]
    .flat()
    .map((pattern) =>
      picomatch.makeRe(
        isAbsolute(pattern) || pattern.startsWith("**")
          ? normalizePath(pattern)
          : posix.join(base, normalizePath(pattern)),
        { dot: true },
      ),
    );
};
