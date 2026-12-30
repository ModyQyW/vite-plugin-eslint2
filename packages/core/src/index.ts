import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { createDebug } from "obug";
import type * as Vite from "vite";
import { composePreambleCode } from "./client/preamble";
import {
  PLUGIN_NAME,
  RUNTIME_CLIENT_RUNTIME_PATH,
  WS_OVERLAY_EVENT,
  WS_RUNTIME_LOADED_EVENT,
} from "./constants";
import type { EmitFn, Linter } from "./linter";
import { createLinter } from "./linter";
import { deserializeError } from "./serialized-error";
import type {
  CustomOverlayOptions,
  ESLintPluginUserOptions,
  OverlayPayload,
  WorkerRequest,
  WorkerResponse,
} from "./types";
import { getOptions, toRootFilterRegExps } from "./utils";

const debug = createDebug(PLUGIN_NAME);
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ext = extname(__filename);

// How long to wait before deciding the environment has no DOM. `lintOnStart` lints
// in buildStart, before the browser asks for index.html, so a push can arrive
// before the runtime pings. 2s covers a normal page load plus the WebSocket
// round-trip; no ping by then means mini-program or SSR.
const OVERLAY_DEGRADE_GRACE_MS = 2000;

// The runtime ships as a standalone browser ESM bundle, which this file reads and
// inlines so the plugin serves nothing extra. tsdown's entry key fixes the output
// name at `dist/client-runtime.js`, whatever loads the plugin afterwards.
const RUNTIME_DIST_FILENAME = "client-runtime.js";
const RUNTIME_DIST_PATH = resolve(__dirname, RUNTIME_DIST_FILENAME);
let cachedRuntimeCode: string | undefined;
const getRuntimeCode = (): string => {
  if (cachedRuntimeCode) {
    return cachedRuntimeCode;
  }
  if (existsSync(RUNTIME_DIST_PATH)) {
    cachedRuntimeCode = `${readFileSync(RUNTIME_DIST_PATH, "utf-8")}\n`;
    return cachedRuntimeCode;
  }
  throw new Error(
    `[${PLUGIN_NAME}] custom overlay runtime bundle not found at ${RUNTIME_DIST_PATH}. ` +
      "Run the build before using customOverlay.",
  );
};

const wrapVirtualPrefix = (id: string) => `\0${id}`;

// Workers get a piped stdout, so picocolors and chalk see no TTY and turn color
// off when they load. Forward the parent's color support: honor NO_COLOR and
// FORCE_COLOR when the user set them, and force color on when the parent is a TTY.
const getWorkerEnv = () => {
  if (
    !(process.env.NO_COLOR || process.env.FORCE_COLOR !== undefined) &&
    process.stdout.isTTY
  ) {
    return { ...process.env, FORCE_COLOR: "1" };
  }
  return { ...process.env };
};

// How long `buildEnd` waits for the worker to finish its lint queue. A lint or a
// formatter that never settles must not stop the build from closing.
const WORKER_FLUSH_TIMEOUT_MS = 120_000;

// `buildEnd` must not stop the worker while it still runs lint jobs, or their
// results are lost. Send a flush message, wait for the reply, then stop it.
// Resolves `false` when the wait reaches `WORKER_FLUSH_TIMEOUT_MS`.
// `Promise.withResolvers` needs Node 22; the published package also supports Node 20.19.
const flushWorker = (target: Worker) =>
  new Promise<boolean>((finish) => {
    const settle = (flushed: boolean) => {
      clearTimeout(timer);
      target.off("message", onMessage);
      target.off("error", onStop);
      target.off("exit", onStop);
      finish(flushed);
    };
    const onStop = () => settle(true);
    const onMessage = (message: WorkerResponse) => {
      if (message.type === "flushed") {
        settle(true);
      }
    };
    const timer = setTimeout(() => settle(false), WORKER_FLUSH_TIMEOUT_MS);
    target.on("message", onMessage);
    target.once("error", onStop);
    target.once("exit", onStop);
    target.postMessage({ type: "flush" } satisfies WorkerRequest);
  });

export default function ESLintPlugin(
  userOptions: ESLintPluginUserOptions = {},
): Vite.Plugin {
  const resolvedOptions = getOptions(userOptions);
  const options = resolvedOptions.plugin;
  const customOverlayEnabled = options.customOverlay !== false;

  let worker: Worker | undefined;
  let linter: Linter;
  // Vite logger captured in configResolved; reused by the worker path's emit.
  let logger: Vite.Logger | undefined;
  // Dev server captured in configureServer, used by the worker path to push
  // overlay payloads. Late-bound because the worker's buildStart can run before
  // configureServer finishes.
  let devServerRef: Vite.ViteDevServer | undefined;
  // Captured in configResolved; the custom overlay only applies in serve.
  let resolvedCommand: "serve" | "build" | undefined;
  // Captured in configResolved; prefixes the custom overlay runtime import.
  let resolvedBase = "/";
  // Captured in configResolved; include/exclude and ESLint resolve against it.
  let resolvedRoot: string | undefined;
  // Build watch keeps one ESLint instance and worker alive between rebuilds.
  let isWatchMode = false;
  // The `transform` hook filter. Vite and Rolldown read it after
  // `configResolved`, so that hook can replace the patterns for the Vite root.
  // Until then, the patterns resolve against `process.cwd()`, as the linter does
  // without a root.
  const transformIdFilter: { include?: RegExp[]; exclude?: RegExp[] } = {};
  const setTransformIdFilter = (root: string) => {
    transformIdFilter.include = toRootFilterRegExps(options.include, root);
    transformIdFilter.exclude = toRootFilterRegExps(options.exclude, root);
  };
  setTransformIdFilter(process.cwd());

  // Overlay handshake state, scoped per plugin instance.
  let runtimeLoaded = false;
  // Set when an HTML entry is served. The degrade timer waits for it, because a
  // browser that opens after `vite dev` starts is not a DOM-less environment.
  let pageServed = false;
  let degraded = false;
  let warnedDegraded = false;
  // Buffered payload pushed before the runtime pinged; replayed on ping.
  let pendingPayload: OverlayPayload | undefined;
  // Timer for the lazy degrade decision; cleared once the runtime pings.
  let degradeTimer: ReturnType<typeof setTimeout> | undefined;

  // No ping within the grace window after an HTML entry is served means the
  // runtime cannot load (CSP, script error, DOM-less SSR). Warn once and stop
  // pushing; a ping that arrives later resumes pushes.
  const scheduleDegrade = () => {
    if (runtimeLoaded || degraded || degradeTimer) {
      return;
    }
    degradeTimer = setTimeout(() => {
      degradeTimer = undefined;
      if (runtimeLoaded) {
        return;
      }
      degraded = true;
      if (!warnedDegraded) {
        warnedDegraded = true;
        logger?.warn(
          `[${PLUGIN_NAME}] custom overlay runtime did not load after index.html was served. ` +
            "Check the browser console for a blocked or failed script. " +
            "Falling back to terminal-only output. Set customOverlay: false to silence this.",
        );
      }
    }, OVERLAY_DEGRADE_GRACE_MS);
  };

  const pushOverlay = (
    server: Vite.ViteDevServer,
    payload: OverlayPayload | undefined,
  ) => {
    if (!customOverlayEnabled) {
      return;
    }
    pendingPayload = payload;
    if (degraded) {
      return;
    }
    if (runtimeLoaded) {
      server.ws.send(WS_OVERLAY_EVENT, payload);
      return;
    }
    if (pageServed) {
      scheduleDegrade();
    }
  };

  // A payload can arrive before `configureServer` runs. Keep it until the
  // runtime asks for it.
  const routeOverlayPayload = (payload: OverlayPayload | undefined) => {
    if (devServerRef) {
      pushOverlay(devServerRef, payload);
    } else {
      pendingPayload = payload;
    }
  };

  // serve + customOverlay: print ESLint's formatted output to the terminal as it
  // is. `stylish` already emits ANSI codes, and Vite's logger would wrap them in
  // another color layer, so console.log keeps the original coloring. The overlay
  // renders the structured payload in the browser, so the terminal needs nothing
  // else. context.error/warn stays untouched here: calling it would bring back the
  // native overlay that customOverlay replaces, and print the text twice.
  const makeEmit =
    (): EmitFn =>
    ({ formattedText }) => {
      console.log("");
      console.log(formattedText);
    };

  // Vite's logger prints only the message string, so append the cause chain
  // here or a wrapped ESLint start failure hides the useful part.
  const formatErrorMessage = (error: Error): string => {
    const parts = [error.message];
    const seen = new Set<unknown>([error]);
    let cause: unknown = error.cause;
    while (cause !== undefined && parts.length < 5 && !seen.has(cause)) {
      seen.add(cause);
      parts.push(cause instanceof Error ? cause.message : String(cause));
      cause = cause instanceof Error ? cause.cause : undefined;
    }
    return parts.join(": ");
  };

  const stopWorker = async () => {
    const currentWorker = worker;
    if (!currentWorker) {
      return;
    }
    worker = undefined;
    await currentWorker.terminate();
  };

  // ESLint start failures must reach the terminal even when no lint runs yet.
  const reportError = (error: unknown) => {
    const normalized =
      error instanceof Error ? error : new Error(String(error));
    const message = `[${PLUGIN_NAME}] ${formatErrorMessage(normalized)}`;
    if (logger) {
      logger.error(message, { error: normalized });
    } else {
      console.error(message, normalized);
    }
  };

  const plugin: Vite.Plugin = {
    name: PLUGIN_NAME,
    apply(config, { command }) {
      debug("==== apply hook ====");
      if (config.mode === "test" || process.env.VITEST) {
        return options.test;
      }
      const shouldApply =
        (command === "serve" && options.dev) ||
        (command === "build" && options.build);
      debug(`should apply this plugin: ${shouldApply}`);
      return shouldApply;
    },
    configResolved(config) {
      // Resolve the logger, command and root early so hooks can use them. Vite
      // 8's Environment type has no `command` field; capture it from the config.
      ({ logger, command: resolvedCommand, root: resolvedRoot } = config);
      resolvedBase = config.base || "/";
      const build = config.build as Vite.BuildOptions | undefined;
      isWatchMode = config.command === "build" && Boolean(build?.watch);
      setTransformIdFilter(config.root);
    },
    configureServer(server) {
      devServerRef = server;
      // A deleted file must also leave the overlay, so the handler runs in both
      // modes. Only the scan cache needs an invalidation.
      server.watcher.on("all", (event, file) => {
        const removed = event === "unlink" || event === "unlinkDir";
        if (options.lintInWorker) {
          worker?.postMessage(
            removed
              ? ({ type: "remove", id: file } satisfies WorkerRequest)
              : ({ type: "invalidate", id: file } satisfies WorkerRequest),
          );
          return;
        }
        if (removed) {
          linter?.remove(file);
        } else {
          linter?.invalidate(file);
        }
      });
      if (!customOverlayEnabled) {
        return;
      }
      // Listen for the runtime-loaded ping; gate pushes on it.
      server.ws.on(WS_RUNTIME_LOADED_EVENT, () => {
        runtimeLoaded = true;
        // A ping proves a browser exists; resume pushes after an early degrade.
        degraded = false;
        if (degradeTimer) {
          clearTimeout(degradeTimer);
          degradeTimer = undefined;
        }
        if (pendingPayload !== undefined) {
          server.ws.send(WS_OVERLAY_EVENT, pendingPayload);
        }
      });
    },
    async buildStart() {
      debug("==== buildStart hook ====");
      // initialize worker
      if (options.lintInWorker) {
        let currentWorker = worker;
        if (!currentWorker || currentWorker.threadId === -1) {
          debug("Initialize worker");
          currentWorker = new Worker(resolve(__dirname, `worker${ext}`), {
            workerData: { options: resolvedOptions, root: resolvedRoot },
            env: getWorkerEnv(),
          });
          worker = currentWorker;
          currentWorker.on("message", (message: WorkerResponse) => {
            if (message.type === "error") {
              reportError(deserializeError(message.error));
              return;
            }
            // The runtime can load after this message. `routeOverlayPayload`
            // keeps the payload and the degrade warning in one place.
            if (message.type === "overlay-payload") {
              routeOverlayPayload(message.payload);
            }
          });
          currentWorker.on("error", (error) => {
            reportError(error);
            if (worker === currentWorker) {
              worker = undefined;
            }
          });
          currentWorker.on("exit", () => {
            if (worker === currentWorker) {
              worker = undefined;
            }
          });
        }
        currentWorker.postMessage({ type: "reset" } satisfies WorkerRequest);
        return;
      }
      // initialize linter
      if (linter) {
        linter.reset();
      } else {
        debug("Initial ESLint");
        // serve + customOverlay: swap in the logger emit adapter so the native
        // overlay is replaced. Build mode keeps native context.error, no adapter.
        const useCustomOverlayInServe =
          customOverlayEnabled && resolvedCommand === "serve";
        linter = createLinter(
          resolvedOptions,
          {
            emit: useCustomOverlayInServe ? makeEmit() : undefined,
            onOverlayPayload: useCustomOverlayInServe
              ? routeOverlayPayload
              : undefined,
            onError: reportError,
          },
          resolvedRoot,
        );
      }
      // lint on start if needed
      if (options.lintOnStart) {
        debug("Lint on start");
        await linter.lintAll(this);
      }
    },
    resolveId(id) {
      if (id === RUNTIME_CLIENT_RUNTIME_PATH) {
        return wrapVirtualPrefix(id);
      }
    },
    load(id) {
      if (id === wrapVirtualPrefix(RUNTIME_CLIENT_RUNTIME_PATH)) {
        return getRuntimeCode();
      }
    },
    transformIndexHtml() {
      // Only inject in serve (dev). Build mode produces static output and the
      // overlay is a dev feedback tool; build keeps native context.error.
      if (options.customOverlay === false) {
        return;
      }
      if (resolvedCommand !== "serve") {
        return;
      }
      // The runtime loads only after a page is served; start the degrade window here.
      pageServed = true;
      scheduleDegrade();
      return [
        {
          tag: "script",
          attrs: { type: "module" },
          children: composePreambleCode({
            base: resolvedBase,
            overlayConfig: options.customOverlay as
              | false
              | true
              | CustomOverlayOptions,
          }),
        },
      ];
    },
    // The hook filter keeps the transform hook in Rust: the JavaScript side runs
    // only for a matching module.
    transform: {
      filter: { id: transformIdFilter },
      async handler(_, id) {
        debug("==== transform hook ====");
        // worker
        if (options.lintInWorker) {
          worker?.postMessage({ type: "lint", id } satisfies WorkerRequest);
          return;
        }
        return await linter.lint(id, this);
      },
    },
    async buildEnd() {
      debug("==== buildEnd hook ====");
      const currentWorker = worker;
      if (!currentWorker) {
        return;
      }
      if (currentWorker.threadId === -1) {
        if (worker === currentWorker) {
          worker = undefined;
        }
        return;
      }
      if (await flushWorker(currentWorker)) {
        return;
      }
      logger?.warn(
        `[${PLUGIN_NAME}] the lint worker did not finish within ${WORKER_FLUSH_TIMEOUT_MS / 1000} s. ` +
          "The plugin stopped it. Some lint results can be missing.",
      );
      if (worker === currentWorker) {
        worker = undefined;
      }
      await currentWorker.terminate();
    },
    async closeBundle() {
      // Stop the degrade timer when the server closes.
      if (degradeTimer) {
        clearTimeout(degradeTimer);
        degradeTimer = undefined;
      }
      if (!isWatchMode) {
        await stopWorker();
      }
    },
  };
  return Object.assign(plugin, {
    async closeWatcher() {
      if (degradeTimer) {
        clearTimeout(degradeTimer);
        degradeTimer = undefined;
      }
      await stopWorker();
    },
  });
}

export type {
  CustomOverlayOptions,
  ESLintPluginOptions,
  ESLintPluginUserOptions,
  FilterPattern,
  ThemeKey,
} from "./types";
