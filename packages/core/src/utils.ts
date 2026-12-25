import { isAbsolute, posix, resolve } from "node:path";
import picomatch from "picomatch";
import { normalizePath } from "vite";
import type {
  ESLintPluginUserOptions,
  FilterPattern,
  ResolvedOptions,
} from "./types";

const DEFAULT_INCLUDE = ["src/**/*.{js,jsx,ts,tsx,vue,svelte}"];
const DEFAULT_EXCLUDE = ["**/node_modules/**"];

export const normalizePatterns = (patterns: FilterPattern): string[] =>
  [patterns].flat().filter((pattern) => pattern.length > 0);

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
    include: normalizePatterns(include ?? DEFAULT_INCLUDE),
    exclude: normalizePatterns(exclude ?? DEFAULT_EXCLUDE),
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

// Matches no id. An empty include pattern list must select nothing, while Vite's
// hook filter reads an empty include list as "no restriction".
const NEVER_MATCH = /(?!)/u;

// Vite's hook filter only runs RegExps, so it cannot call `stripAttributes` or
// reject null-byte ids like `createFilter` does. Match Vite's canonical encoded
// JSON object shape as a superset; the linter still verifies key order and
// filters every result.
const ENCODED_ATTRIBUTES = "%7B%22(?:[A-Za-z0-9\\-_.!~*'()]|%[0-9A-F]{2})+%7D";

const makeHookRegExp = (glob: string) => {
  const matcher = picomatch.makeRe(glob, { dot: true });
  const body = matcher.source.slice(1, -1);
  return new RegExp(
    `^(?!.*\\0)(?:${body})(?:(?:\\?|&)attributes=${ENCODED_ATTRIBUTES})?$`,
    matcher.flags,
  );
};

/**
 * Build the RegExps for the `transform` hook filter. Empty patterns are dropped;
 * an empty list selects nothing.
 *
 * The hook filter then accepts the same modules that the linter filter accepts.
 * A plain string pattern does not do that, because Vite resolves it against
 * `process.cwd()`.
 *
 * Tests using this filter MUST pass `normalizePath(id)` to the RegExp `test`
 * method to ensure cross-platform compatibility, just as Vite does.
 *
 * Keep this function in step with Vite's `createFilter`.
 */
export const toRootFilterRegExps = (patterns: FilterPattern, root: string) => {
  const normalized = normalizePatterns(patterns);
  if (normalized.length === 0) {
    return [NEVER_MATCH];
  }
  const base = normalizePath(resolve(root)).replace(GLOB_SYNTAX, "\\$&");
  return normalized.map((pattern) =>
    makeHookRegExp(
      isAbsolute(pattern) || pattern.startsWith("**")
        ? normalizePath(pattern)
        : posix.join(base, normalizePath(pattern)),
    ),
  );
};
