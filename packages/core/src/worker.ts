import { parentPort, workerData } from "node:worker_threads";
import { createDebug } from "obug";
import { createBatchScheduler } from "./batch-scheduler";
import { LINT_BATCH_WINDOW_MS, PLUGIN_NAME } from "./constants";
import type { OverlayPayloadSink } from "./linter";
import { createLinter } from "./linter";
import { serializeError } from "./serialized-error";
import type { ResolvedOptions, WorkerRequest, WorkerResponse } from "./types";

const debug = createDebug(`${PLUGIN_NAME}:worker`);

const options = workerData.options as ResolvedOptions;
const { plugin } = options;
const root = workerData.root as string | undefined;

// Errors reach the main thread, which owns the logger. A failed ESLint start
// rejects every later lint with the same error object. Send that error one time.
let lastError: unknown;
const postError = (error: unknown) => {
  if (error === lastError) {
    return;
  }
  lastError = error;
  parentPort?.postMessage({
    type: "error",
    error: serializeError(error),
  } satisfies WorkerResponse);
};

// With the custom overlay on, the structured payload goes to the main thread over
// parentPort, which pushes it to the browser. The terminal keeps using stdout
// because no `emit` adapter is passed here, so `report` falls back to `log()`.
const onOverlayPayload: OverlayPayloadSink | undefined = plugin.customOverlay
  ? (payload) =>
      parentPort?.postMessage({
        type: "overlay-payload",
        payload,
      } satisfies WorkerResponse)
  : undefined;

// Worker emits to stdout only: no Vite PluginContext here.
const linter = createLinter(
  options,
  { onOverlayPayload, onError: postError },
  root,
);

// Lint jobs run one at a time. The main thread sends a flush message in
// `buildEnd` and stops the worker only after the reply, so no result is lost.
let queue = Promise.resolve();
const enqueue = (task: () => void | Promise<void>) => {
  queue = queue.then(task).catch(postError);
};

// Coalesce transform ids that arrive in one short window, so the batch reaches
// ESLint as one lintFiles call.
const pendingLintIds = new Set<string>();
const lintBatchScheduler = createBatchScheduler(LINT_BATCH_WINDOW_MS, () => {
  if (pendingLintIds.size === 0) {
    return;
  }
  const ids = [...pendingLintIds];
  pendingLintIds.clear();
  enqueue(() => linter.lintMany(ids));
});

debug("==== worker start ====");

type NonLintRequest = Exclude<WorkerRequest, { type: "lint" }>;
type HandlerMap = Partial<{
  [K in NonLintRequest["type"]]: (
    message: Extract<NonLintRequest, { type: K }>,
  ) => void;
}>;

const handlers: HandlerMap = {
  flush: () => {
    queue.then(() =>
      parentPort?.postMessage({ type: "flushed" } satisfies WorkerResponse),
    );
  },
  reset: () => {
    enqueue(async () => {
      linter.reset();
      if (plugin.lintOnStart) {
        debug("Lint on start");
        await linter.lintAll();
      }
    });
  },
  invalidate: ({ id }) => {
    enqueue(() => linter.invalidate(id));
  },
  remove: ({ id }) => {
    enqueue(() => linter.remove(id));
  },
};

const dispatch = <K extends NonLintRequest["type"]>(
  message: Extract<NonLintRequest, { type: K }>,
) => {
  handlers[message.type]?.(message);
};

parentPort?.on("message", (message: WorkerRequest) => {
  if (message.type === "lint") {
    pendingLintIds.add(message.id);
    lintBatchScheduler.schedule();
    return;
  }
  // Keep message order: finish the pending lint batch before invalidating,
  // resetting, flushing, or removing anything.
  lintBatchScheduler.flush();
  dispatch(message);
});
