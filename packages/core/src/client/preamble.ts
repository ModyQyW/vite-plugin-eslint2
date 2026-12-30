import { RUNTIME_CLIENT_RUNTIME_PATH } from "../constants";
import type { CustomOverlayOptions } from "../types";

const TRAILING_SLASH = /\/$/u;

/**
 * Build the inline script that starts the custom overlay.
 *
 * The script imports the runtime virtual module that `resolveId` and `load` serve.
 * The script passes the JSON-serialized config to `inject()`.
 * Escape `<` as `\u003c` so a config value cannot close the `<script>` element.
 */
export const composePreambleCode = ({
  base = "/",
  overlayConfig,
}: {
  base?: string;
  overlayConfig: false | true | CustomOverlayOptions;
}): string => {
  const prefix = base.startsWith("/") ? base.replace(TRAILING_SLASH, "") : "";
  const runtimePath = JSON.stringify(
    `${prefix}${RUNTIME_CLIENT_RUNTIME_PATH}`,
  ).replace(/</gu, "\\u003c");
  const serialized = JSON.stringify(overlayConfig).replace(/</gu, "\\u003c");
  return `
import { inject } from ${runtimePath};
inject({ overlayConfig: ${serialized} });
`;
};
