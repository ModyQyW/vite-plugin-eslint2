import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import pico from "picocolors";
import type * as Vite from "vite";
import { createFilter, normalizePath } from "vite";
import { COLOR_MAPPING, ESLINT_SEVERITY, PLUGIN_NAME } from "./constants";
import type {
  ESLintConstructorOptions,
  ESLintFormatter,
  ESLintInstance,
  ESLintLintResults,
  ESLintOutputFixes,
  Filter,
  FilterPattern,
  OverlayPayload,
  PluginOptions,
  ResolvedOptions,
  SeverityOptions,
  TextType,
} from "./types";

// `context` arrives per call instead of being captured, because Vite runs transform
// hooks concurrently: a shared context would be overwritten between concurrent
// lints and emit to the wrong module's PluginContext. Adapters pass `this` at call
// time; the worker passes nothing and emits to stdout.
export interface Linter {
  invalidate: (id: string) => void;
  lint: (id: string, context?: Vite.Rolldown.PluginContext) => Promise<void>;
  lintAll: (context?: Vite.Rolldown.PluginContext) => Promise<void>;
  /** Drop the overlay entry of a deleted file, or of a deleted directory. */
  remove: (id: string) => void;
}

/**
 * What the linter calls to write a formatted lint message. A callback, not an
 * import, keeps the linter free of Vite server dependencies and unit-testable.
 */
export type EmitFn = (params: {
  formattedText: string;
  textType: TextType;
  // Present in non-worker serve/build paths; absent in worker (stdout-only).
  context?: Vite.Rolldown.PluginContext;
}) => void;

/**
 * Sink for the structured overlay payload, called with `undefined` to clear it.
 * Only wired when the custom overlay is on.
 */
export type OverlayPayloadSink = (payload: OverlayPayload | undefined) => void;

// biome-ignore lint/suspicious/noExplicitAny: Work as expected.
const interopDefault = (m: any) => m.default || m;

// `eslintPath` is user-selected at runtime, so the dynamic import stays. Bare
// specifiers and file URLs pass through; relative and absolute paths resolve
// against the Vite root, because Node would resolve a relative specifier from
// this package's dist directory.
const resolveESLintPath = (eslintPath: string, root?: string): string => {
  if (!(eslintPath.startsWith(".") || isAbsolute(eslintPath))) {
    return eslintPath;
  }
  return pathToFileURL(resolve(root ?? process.cwd(), eslintPath)).href;
};

const initializeESLint = async (
  plugin: PluginOptions,
  eslintOptions: ESLintConstructorOptions,
  root?: string,
) => {
  const { eslintPath, formatter } = plugin;
  try {
    const _module = await import(resolveESLintPath(eslintPath, root));
    const module = interopDefault(_module);
    const ESLintClass = module.loadESLint
      ? await module.loadESLint()
      : module.ESLint;
    const constructorOptions: ESLintConstructorOptions = {
      ...eslintOptions,
      errorOnUnmatchedPattern: false,
    };
    // ESLint finds its config file and resolves relative patterns from `cwd`.
    // The plugin lints the Vite project, so default it to the Vite root.
    if (root !== undefined && constructorOptions.cwd === undefined) {
      constructorOptions.cwd = root;
    }
    const eslintInstance = new ESLintClass(
      constructorOptions,
    ) as ESLintInstance;
    const loadedFormatter = await eslintInstance.loadFormatter(formatter);
    const outputFixes = ESLintClass.outputFixes.bind(
      ESLintClass,
    ) as ESLintOutputFixes;
    return {
      eslintInstance,
      formatter: loadedFormatter,
      outputFixes,
    };
  } catch (error) {
    throw new Error(
      "Failed to initialize ESLint. Have you installed and configured correctly?",
      { cause: error },
    );
  }
};

// https://github.com/vitejs/vite/blob/main/packages/vite/src/node/plugins/importMetaGlob.ts
// https://vitejs.dev/guide/api-plugin.html#virtual-modules-convention
const isVirtualModule = (id: string) =>
  id.startsWith("virtual:") || id[0] === "\0" || !id.includes("/");

const getFilePath = (id: string) => normalizePath(id).split("?")[0];

const removeESLintErrorResults = (results: ESLintLintResults) =>
  results.map((result) => {
    const filteredMessages = result.messages.filter(
      (message) => message.severity !== ESLINT_SEVERITY.ERROR,
    );
    const filteredSuppressedMessages = result.suppressedMessages.filter(
      (message) => message.severity !== ESLINT_SEVERITY.ERROR,
    );
    return {
      ...result,
      messages: filteredMessages,
      suppressedMessages: filteredSuppressedMessages,
      errorCount: 0,
      fatalErrorCount: 0,
      fixableErrorCount: 0,
    };
  });

const removeESLintWarningResults = (results: ESLintLintResults) =>
  results.map((result) => {
    const filteredMessages = result.messages.filter(
      (message) => message.severity !== ESLINT_SEVERITY.WARNING,
    );
    const filteredSuppressedMessages = result.suppressedMessages.filter(
      (message) => message.severity !== ESLINT_SEVERITY.WARNING,
    );
    return {
      ...result,
      messages: filteredMessages,
      suppressedMessages: filteredSuppressedMessages,
      warningCount: 0,
      fixableWarningCount: 0,
    };
  });

const filterESLintLintResults = (results: ESLintLintResults) =>
  results.filter((result) => result.errorCount > 0 || result.warningCount > 0);

const colorize = (text: string, textType: TextType) =>
  pico[COLOR_MAPPING[textType]](text);

const log = (
  text: string,
  textType: TextType,
  context?: Vite.Rolldown.PluginContext,
) => {
  console.log("");
  if (context) {
    if (textType === "error") {
      context.error(text);
    } else if (textType === "warning") {
      context.warn(text);
    }
  } else {
    console.log(`${text}  Plugin: ${colorize(PLUGIN_NAME, "plugin")}\r\n`);
  }
};

export const shouldIgnoreModule = async (
  id: string,
  filter: Filter,
  eslintInstance?: ESLintInstance,
) => {
  // virtual module
  if (isVirtualModule(id)) {
    return true;
  }
  // not included
  if (!filter(id)) {
    return true;
  }
  // xxx.vue?type=style or yyy.svelte?type=style style modules
  const filePath = getFilePath(id);
  if (
    [".vue", ".svelte"].some((extname) => filePath.endsWith(extname)) &&
    id.includes("?") &&
    id.includes("type=style")
  ) {
    return true;
  }
  // eslint ignore
  if (eslintInstance) {
    return await eslintInstance.isPathIgnored(filePath);
  }
  return false;
};

// Result-filtering pipeline: applies emitError/emitWarning and derives the textType
// (severity channel) for emission. Exported for testing.
export const filterResults = (
  results: ESLintLintResults,
  options: SeverityOptions,
): { results: ESLintLintResults; textType: TextType } => {
  let filtered = [...results];
  if (!options.emitError) {
    filtered = removeESLintErrorResults(filtered);
  }
  if (!options.emitWarning) {
    filtered = removeESLintWarningResults(filtered);
  }
  filtered = filterESLintLintResults(filtered);
  // An ESLint error stays an error unless flipped; an ESLint warning becomes an
  // error when emitWarningAsError is on. Both flips can be active at once.
  const hasEffectiveError = filtered.some(
    (result) =>
      (result.errorCount > 0 && !options.emitErrorAsWarning) ||
      (result.warningCount > 0 && options.emitWarningAsError),
  );
  return {
    results: filtered,
    textType: hasEffectiveError ? "error" : "warning",
  };
};

// Format the filtered results and hand them to the adapter, or to the legacy path.
const report = async (
  results: ESLintLintResults,
  formatter: ESLintFormatter,
  textType: TextType,
  context: Vite.Rolldown.PluginContext | undefined,
  emit: EmitFn | undefined,
) => {
  const formattedText = await formatter.format(results);
  if (emit) {
    emit({ formattedText, textType, context });
  } else {
    log(formattedText, textType, context);
  }
};

/**
 * Build a structured overlay payload from filtered results.
 *
 * Each message keeps its own severity, mapped through `emitErrorAsWarning` and
 * `emitWarningAsError` so the overlay matches the terminal. Each result keeps only
 * the fields the runtime renders.
 *
 * Exported for testing.
 */
export const buildOverlayPayload = (
  results: ESLintLintResults,
  options: SeverityOptions,
): OverlayPayload => {
  const errorSeverity = options.emitErrorAsWarning ? "warning" : "error";
  const warningSeverity = options.emitWarningAsError ? "error" : "warning";
  return {
    results: results.map((result) => ({
      filePath: result.filePath,
      messages: result.messages.map((message) => ({
        line: message.line,
        column: message.column,
        severity:
          message.severity === ESLINT_SEVERITY.ERROR
            ? errorSeverity
            : warningSeverity,
        ruleId: message.ruleId,
        message: message.message,
      })),
    })),
  };
};

/**
 * Collects per-file overlay payloads so the panel shows every current problem in
 * the project, not only the last-linted file. Files whose messages all went away
 * are dropped; once nothing is left, `snapshot` returns `undefined` so the caller
 * can clear the overlay.
 */
export class OverlayManager {
  private readonly files = new Map<string, OverlayPayload["results"][number]>();

  /**
   * Store the messages of this scan. A full scan starts from an empty table, so
   * the entry of a file that is no longer on disk also goes away.
   */
  upsert(payload: OverlayPayload, full = false): OverlayPayload | undefined {
    if (full) {
      this.files.clear();
    }
    for (const result of payload.results) {
      const filePath = normalizePath(result.filePath);
      if (result.messages.length === 0) {
        this.files.delete(filePath);
      } else {
        this.files.set(filePath, result);
      }
    }
    return this.snapshot();
  }

  /**
   * Drop the entry of a deleted file. A prefix match also drops every entry
   * below a deleted directory.
   */
  remove(target: string): OverlayPayload | undefined {
    const path = normalizePath(target);
    const prefix = `${path}/`;
    for (const key of this.files.keys()) {
      if (key === path || key.startsWith(prefix)) {
        this.files.delete(key);
      }
    }
    return this.snapshot();
  }

  snapshot(): OverlayPayload | undefined {
    if (this.files.size === 0) {
      return;
    }
    return { results: [...this.files.values()] };
  }
}

export interface LinterAdapters {
  emit?: EmitFn;
  /**
   * Sink for an ESLint start failure. Without it, the rejection stays unhandled
   * until the first lint and can stop the process.
   */
  onError?: (error: unknown) => void;
  onOverlayPayload?: OverlayPayloadSink;
}

export function createLinter(
  resolved: ResolvedOptions,
  adapters?: LinterAdapters,
  root?: string,
): Linter {
  const { plugin, eslint } = resolved;
  const includePatterns = [plugin.include].flat().filter(Boolean);
  const excludePatterns = [plugin.exclude].flat().filter(Boolean);
  if (includePatterns.length === 0) {
    const noop = async () => {
      // No files can match, so there is nothing to do.
    };
    return {
      invalidate: noop,
      lint: noop,
      lintAll: noop,
      remove: noop,
    };
  }
  const filter = createFilter(
    includePatterns,
    excludePatterns,
    root === undefined ? undefined : { resolve: root },
  );
  const projectFiles =
    root !== undefined && eslint.cwd !== undefined
      ? includePatterns.map((pattern) => normalizePath(resolve(root, pattern)))
      : includePatterns;
  let eslintInstance: ESLintInstance;
  let formatter: ESLintFormatter;
  let outputFixes: ESLintOutputFixes;

  // Eager initialization: starts at construction, awaited before each lint.
  const ready = initializeESLint(plugin, eslint, root).then((result) => {
    ({ eslintInstance, formatter, outputFixes } = result);
  });
  // Handle the rejection from the start. `ready` stays rejected for the lints
  // that await it, so the caller still gets the error.
  ready.catch((error) => {
    if (adapters?.onError) {
      adapters.onError(error);
    } else {
      console.error(error);
    }
  });

  const overlayManager = adapters?.onOverlayPayload
    ? new OverlayManager()
    : undefined;

  const lintFiles = async (
    files: FilterPattern,
    context?: Vite.Rolldown.PluginContext,
    full = false,
  ) => {
    const patterns = [files].flat().filter((pattern) => pattern.length > 0);
    if (patterns.length === 0) {
      return;
    }
    await ready;
    // `exclude` never reaches ESLint.
    // Drop an excluded result before a fix runs: an excluded file must not be
    // reported and must not be rewritten.
    const lintResults = (await eslintInstance.lintFiles(patterns)).filter(
      (result) => filter(result.filePath),
    );
    // A file scan with no result changes nothing. A full scan with no result
    // continues, because it must clear the overlay table.
    if (lintResults.length === 0 && !full) {
      return;
    }
    if (eslint.fix) {
      await outputFixes(lintResults);
    }
    const { results, textType } = filterResults(lintResults, plugin);
    // Update the overlay for every file in this scan. A file that no longer
    // reports must lose its old entry, even when another file still reports.
    // A full scan replaces the table, so the entry of a deleted file goes away.
    if (overlayManager && adapters?.onOverlayPayload) {
      const visible = new Set(results.map((result) => result.filePath));
      adapters.onOverlayPayload(
        overlayManager.upsert(
          {
            results: [
              ...buildOverlayPayload(results, plugin).results,
              ...lintResults
                .filter((result) => !visible.has(result.filePath))
                .map((result) => ({ filePath: result.filePath, messages: [] })),
            ],
          },
          full,
        ),
      );
    }
    // No problem left in these files: nothing to report.
    if (results.length === 0) {
      return;
    }
    return report(results, formatter, textType, context, adapters?.emit);
  };

  let lintAllPromise: Promise<void> | undefined;
  const lintAll = (context?: Vite.Rolldown.PluginContext) => {
    if (plugin.lintDirtyOnly) {
      return lintFiles(projectFiles, context, true);
    }
    lintAllPromise ??= lintFiles(projectFiles, context, true);
    return lintAllPromise;
  };

  return {
    invalidate: (id) => {
      if (filter(id)) {
        lintAllPromise = undefined;
      }
    },
    lint: async (id, context) => {
      if (!filter(id)) {
        return;
      }
      await ready;
      if (await shouldIgnoreModule(id, filter, eslintInstance)) {
        return;
      }
      if (plugin.lintDirtyOnly) {
        return lintFiles(getFilePath(id), context);
      }
      return lintAll(context);
    },
    lintAll,
    remove: (id) => {
      if (!(overlayManager && adapters?.onOverlayPayload)) {
        return;
      }
      adapters.onOverlayPayload(overlayManager.remove(id));
    },
  };
}
