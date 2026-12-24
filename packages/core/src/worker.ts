import { parentPort, workerData } from "node:worker_threads";
import { createDebug } from "obug";
import { PLUGIN_NAME } from "./constants";
import type { OverlayPayloadSink } from "./linter";
import { createLinter } from "./linter";
import { serializeError } from "./serialized-error";
import type {
  ResolvedOptions,
  WorkerRequest,
  WorkerResponse,
} from "./types";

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

debug("==== worker start ====");
if (plugin.lintOnStart) {
  debug("Lint on start");
  enqueue(() => linter.lintAll());
}

parentPort?.on("message", (message: WorkerRequest) => {
  if (message.type === "flush") {
    queue.then(() =>
      parentPort?.postMessage({ type: "flushed" } satisfies WorkerResponse),
    );
    return;
  }
  const { id } = message;
  if (message.type === "invalidate") {
    enqueue(() => linter.invalidate(id));
    return;
  }
  if (message.type === "remove") {
    enqueue(() => linter.remove(id));
    return;
  }
  debug(`lint ${id}`);
  enqueue(() => linter.lint(id));
});
