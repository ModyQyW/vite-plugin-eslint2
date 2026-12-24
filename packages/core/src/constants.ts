import type { Colors } from "picocolors/types";
import type { TextType } from "./types";

export const ESLINT_SEVERITY = {
  ERROR: 2,
  WARNING: 1,
} as const;

export const PLUGIN_NAME = "vite:eslint2";

// WebSocket event names for the custom overlay.
// Client → server: the runtime-loaded ping, sent once when the runtime loads.
// Server → client: the overlay payload, pushed after each lint.
export const WS_RUNTIME_LOADED_EVENT = "vite:eslint2:runtime-loaded";
export const WS_OVERLAY_EVENT = "vite:eslint2:overlay";

// Virtual module ID for the custom overlay runtime.
export const RUNTIME_CLIENT_RUNTIME_PATH = "/@vite-plugin-eslint2-runtime";

// Short window that lets concurrent transform ids arrive before one lint call.
export const LINT_BATCH_WINDOW_MS = 10;

export const COLOR_MAPPING: Record<
  TextType,
  keyof Omit<Colors, "isColorSupported">
> = {
  error: "red",
  warning: "yellow",
  plugin: "magenta",
};
