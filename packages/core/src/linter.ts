import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import pico from "picocolors";
import { createFilter, normalizePath } from "vite";
import { createBatchScheduler } from "./batch-scheduler";
import {
  COLOR_MAPPING,
  ESLINT_SEVERITY,
  LINT_BATCH_WINDOW_MS,
  PLUGIN_NAME,
} from "./constants";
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
import { normalizePatterns } from "./utils";

// The linter uses only the logging methods of Vite's PluginContext.
// This small interface lets serve buildStart pass a logger adapter that does not throw during startup.
export interface LinterContext {
  error: (text: string) => void;
  warn: (text: string) => void;
}

// `context` arrives per call instead of being captured, because Vite runs transform
// hooks concurrently: a shared context would be overwritten between concurrent
// lints and emit to the wrong module's PluginContext. Adapters pass `this` at call
// time; the worker passes nothing and emits to stdout.
export interface Linter {
  invalidate: (id: string) => void;
  lint: (id: string, context?: LinterContext) => Promise<void>;
  lintAll: (context?: LinterContext) => Promise<void>;
  lintMany: (ids: string[]) => Promise<void>;
  /** Drop the overlay entry and scan cache of a deleted file or directory. */
  remove: (id: string) => void;
  /** Forget scan caches at the start of a new build. */
  reset: () => void;
}

/**
 * What the linter calls to write a formatted lint message. A callback, not an
 * import, keeps the linter free of Vite server dependencies and unit-testable.
 */
export type EmitFn = (params: {
  formattedText: string;
  textType: TextType;
  // Present in non-worker serve/build paths; absent in worker (stdout-only).
  context?: LinterContext;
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

const matchesPath = (key: string, path: string) =>
  key === path || key.startsWith(`${path}/`);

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

const log = (text: string, textType: TextType, context?: LinterContext) => {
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
  context: LinterContext | undefined,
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
   * below a deleted directory. `changed` tells the caller whether it must push
   * the new payload.
   */
  remove(target: string): {
    changed: boolean;
    payload: OverlayPayload | undefined;
  } {
    const path = normalizePath(target);
    let changed = false;
    for (const key of this.files.keys()) {
      if (matchesPath(key, path)) {
        this.files.delete(key);
        changed = true;
      }
    }
    return { changed, payload: changed ? this.snapshot() : undefined };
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
  const includePatterns = normalizePatterns(plugin.include);
  const excludePatterns = normalizePatterns(plugin.exclude);
  if (includePatterns.length === 0) {
    const noop = async () => {
      // No files can match, so there is nothing to do.
    };
    return {
      invalidate: noop,
      lint: noop,
      lintAll: noop,
      lintMany: noop,
      remove: noop,
      reset: noop,
    };
  }
  const filter = createFilter(
    includePatterns,
    excludePatterns,
    root === undefined ? undefined : { resolve: root },
  );
  const projectFiles =
    root !== undefined && eslint.cwd !== undefined
      ? includePatterns.map((pattern) =>
          isAbsolute(pattern) || pattern.startsWith("**")
            ? normalizePath(pattern)
            : normalizePath(resolve(root, pattern)),
        )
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
  // Files whose latest lint result was already reported by the current scan.
  // A full scan replaces this set; a file change drops the affected entries.
  const scannedFiles = new Set<string>();
  let scanEpoch = 0;
  let changeSeq = 0;
  let activeScans = 0;
  const staleTargets = new Map<string, number>();

  const markStale = (id: string) => {
    if (activeScans === 0) {
      return;
    }
    changeSeq += 1;
    const [target = ""] = normalizePath(id).split("?");
    if (target) {
      staleTargets.set(target, changeSeq);
    }
  };

  const isPendingLint = (id: string) =>
    filter(id) && !scannedFiles.has(normalizePath(getFilePath(id)));

  const forgetScannedPath = (target: string) => {
    if (scannedFiles.size === 0) {
      return;
    }
    const [path = ""] = normalizePath(target).split("?");
    for (const key of scannedFiles) {
      if (matchesPath(key, path)) {
        scannedFiles.delete(key);
      }
    }
  };

  const pushOverlay = (
    lintResults: ESLintLintResults,
    results: ESLintLintResults,
    full: boolean,
  ) => {
    if (!(overlayManager && adapters?.onOverlayPayload)) {
      return;
    }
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
  };

  const reportByFile = async (
    lintResults: ESLintLintResults,
    callsByFile: Map<string, PendingLintCall[]>,
  ): Promise<Map<string, unknown>> => {
    const errorsByFile = new Map<string, unknown>();
    await Promise.all(
      lintResults.map(async (result) => {
        const file = filterResults([result], plugin);
        if (file.results.length === 0) {
          return;
        }
        const filePath = normalizePath(result.filePath);
        try {
          await report(
            file.results,
            formatter,
            file.textType,
            callsByFile.get(filePath)?.[0]?.context,
            adapters?.emit,
          );
        } catch (error) {
          errorsByFile.set(filePath, error);
        }
      }),
    );
    return errorsByFile;
  };

  const rememberScanned = (
    lintResults: ESLintLintResults,
    full: boolean,
    errorsByFile?: Map<string, unknown>,
  ) => {
    if (full) {
      scannedFiles.clear();
    }
    for (const result of lintResults) {
      const filePath = normalizePath(result.filePath);
      if (errorsByFile?.has(filePath)) {
        continue;
      }
      scannedFiles.add(filePath);
    }
  };

  const lintFiles = async (
    files: FilterPattern,
    context?: LinterContext,
    full = false,
    callsByFile?: Map<string, PendingLintCall[]>,
  ): Promise<Map<string, unknown>> => {
    const patterns = normalizePatterns(files);
    if (patterns.length === 0) {
      return new Map();
    }
    const startEpoch = scanEpoch;
    const startSeq = changeSeq;
    activeScans += 1;
    try {
      await ready;
      // `exclude` never reaches ESLint.
      // Drop an excluded result before a fix runs: an excluded file must not be
      // reported and must not be rewritten.
      const lintResults = (await eslintInstance.lintFiles(patterns)).filter(
        (result) => filter(result.filePath),
      );
      if (scanEpoch !== startEpoch) {
        return new Map();
      }
      const isStaleDuringScan = (filePath: string) => {
        if (changeSeq === startSeq) {
          return false;
        }
        for (const [target, seq] of staleTargets) {
          if (seq > startSeq && matchesPath(filePath, target)) {
            return true;
          }
        }
        return false;
      };
      const freshResults = lintResults.filter(
        (result) => !isStaleDuringScan(normalizePath(result.filePath)),
      );
      const applyFull = full && changeSeq === startSeq;
      // A file scan with no result changes nothing. A full scan with no result
      // continues, because it must clear the overlay table and the scan cache.
      if (freshResults.length === 0 && !applyFull) {
        return new Map();
      }
      if (eslint.fix) {
        await outputFixes(freshResults);
      }
      const { results, textType } = filterResults(freshResults, plugin);
      // Update the overlay for every file in this scan. A file that no longer
      // reports must lose its old entry, even when another file still reports.
      // A full scan replaces the table, so the entry of a deleted file goes away.
      pushOverlay(freshResults, results, applyFull);
      if (callsByFile) {
        // A batch from concurrent transform hooks reports each file through the
        // PluginContext of the module that requested it.
        const errorsByFile = await reportByFile(freshResults, callsByFile);
        rememberScanned(freshResults, applyFull, errorsByFile);
        return errorsByFile;
      }
      if (results.length > 0) {
        await report(results, formatter, textType, context, adapters?.emit);
      }
      rememberScanned(freshResults, applyFull);
      return new Map();
    } finally {
      activeScans -= 1;
      if (activeScans === 0) {
        staleTargets.clear();
      }
    }
  };

  let lintAllPromise: Promise<void> | undefined;
  const lintAll = (context?: LinterContext): Promise<void> => {
    if (plugin.lintDirtyOnly) {
      return lintFiles(projectFiles, context, true).then(() => undefined);
    }
    if (!lintAllPromise) {
      const pending = lintFiles(projectFiles, context, true).then(
        () => undefined,
        (error: unknown) => {
          if (lintAllPromise === pending) {
            lintAllPromise = undefined;
          }
          throw error;
        },
      );
      lintAllPromise = pending;
    }
    return lintAllPromise;
  };

  interface PendingLintCall {
    context?: LinterContext;
    id: string;
    reject: (error: unknown) => void;
    resolve: () => void;
  }
  const pendingLints: PendingLintCall[] = [];

  const isIgnored = (id: string) =>
    shouldIgnoreModule(id, filter, eslintInstance);

  const partitionIgnored = async <T>(
    items: T[],
    getId: (item: T) => string,
  ) => {
    const checks = await Promise.all(
      items.map(async (item) => ({
        item,
        ignored: await isIgnored(getId(item)),
      })),
    );
    const ignored: T[] = [];
    const kept: T[] = [];
    for (const check of checks) {
      (check.ignored ? ignored : kept).push(check.item);
    }
    return { ignored, kept };
  };

  const groupLintCalls = (calls: PendingLintCall[]) => {
    const files: string[] = [];
    const callsByFile = new Map<string, PendingLintCall[]>();
    for (const call of calls) {
      const filePath = normalizePath(getFilePath(call.id));
      const existing = callsByFile.get(filePath);
      if (existing) {
        existing.push(call);
        continue;
      }
      callsByFile.set(filePath, [call]);
      files.push(filePath);
    }
    return { callsByFile, files };
  };

  const settleLintBatch = (
    callsByFile: Map<string, PendingLintCall[]>,
    errorsByFile: Map<string, unknown>,
  ) => {
    for (const [filePath, group] of callsByFile) {
      const hasError = errorsByFile.has(filePath);
      const error = errorsByFile.get(filePath);
      for (const call of group) {
        if (hasError) {
          call.reject(error);
        } else {
          call.resolve();
        }
      }
    }
  };

  const runLintBatch = async (calls: PendingLintCall[]) => {
    const active = calls.filter((call) => {
      if (isPendingLint(call.id)) {
        return true;
      }
      call.resolve();
      return false;
    });
    if (active.length === 0) {
      return;
    }
    let unsettled = active;
    try {
      await ready;
      const { ignored, kept } = await partitionIgnored(
        active,
        (call) => call.id,
      );
      for (const call of ignored) {
        call.resolve();
      }
      unsettled = kept;
      const { callsByFile, files } = groupLintCalls(kept);
      if (files.length === 0) {
        return;
      }
      const errorsByFile = await lintFiles(
        files,
        undefined,
        false,
        callsByFile,
      );
      settleLintBatch(callsByFile, errorsByFile);
    } catch (error) {
      for (const call of unsettled) {
        call.reject(error);
      }
    }
  };

  const flushPendingLints = () => {
    if (pendingLints.length === 0) {
      return;
    }
    const calls = pendingLints.splice(0);
    void runLintBatch(calls);
  };
  const lintBatchScheduler = createBatchScheduler(
    LINT_BATCH_WINDOW_MS,
    flushPendingLints,
  );

  const lintMany = async (ids: string[]) => {
    const candidates = ids.filter(isPendingLint);
    if (candidates.length === 0) {
      return;
    }
    await ready;
    const { kept } = await partitionIgnored(candidates, (id) => id);
    if (!plugin.lintDirtyOnly) {
      if (kept.length > 0) {
        await lintAll();
      }
      return;
    }
    const files = [
      ...new Set(kept.map((id) => normalizePath(getFilePath(id)))),
    ];
    if (files.length === 0) {
      return;
    }
    await lintFiles(files, undefined, false);
  };

  return {
    invalidate: (id) => {
      markStale(id);
      forgetScannedPath(id);
      if (filter(id)) {
        lintAllPromise = undefined;
      }
    },
    lint: (id, context) => {
      if (!isPendingLint(id)) {
        return Promise.resolve();
      }
      if (!plugin.lintDirtyOnly) {
        return (async () => {
          await ready;
          if (await isIgnored(id)) {
            return;
          }
          await lintAll(context);
        })();
      }
      return new Promise<void>((resolveLint, rejectLint) => {
        pendingLints.push({
          id,
          context,
          resolve: resolveLint,
          reject: rejectLint,
        });
        lintBatchScheduler.schedule();
      });
    },
    lintAll,
    lintMany,
    remove: (id) => {
      markStale(id);
      forgetScannedPath(id);
      lintAllPromise = undefined;
      if (!(overlayManager && adapters?.onOverlayPayload)) {
        return;
      }
      const removed = overlayManager.remove(id);
      if (removed.changed) {
        adapters.onOverlayPayload(removed.payload);
      }
    },
    reset: () => {
      scanEpoch += 1;
      lintAllPromise = undefined;
      scannedFiles.clear();
    },
  };
}
