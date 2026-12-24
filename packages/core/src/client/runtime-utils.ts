import type { CustomOverlayOptions } from "../types";

// The panel is position: fixed, so percentages resolve against the viewport and
// not :host. Use explicit offsets: badge (about 48px with its margin) plus a gap.
export const POSITION_STYLES = {
  tl: { host: "top:0;left:0;", panel: "top:56px;left:16px;" },
  tr: { host: "top:0;right:0;", panel: "top:56px;right:16px;" },
  bl: { host: "bottom:0;left:0;", panel: "bottom:56px;left:16px;" },
  br: { host: "bottom:0;right:0;", panel: "bottom:56px;right:16px;" },
} satisfies Record<
  NonNullable<CustomOverlayOptions["position"]>,
  { host: string; panel: string }
>;

export type OverlayPosition = keyof typeof POSITION_STYLES;

export interface OverlayRuntimeConfig {
  initialIsOpen: boolean | "error";
  position: OverlayPosition;
  theme: CustomOverlayOptions["theme"];
  zIndex: number;
}

export const escapeHtml = (s: string): string =>
  s
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/"/gu, "&quot;");

// `false` and `true` both become an empty object, so the property reads below
// stay type-safe. JavaScript callers can pass values the types do not allow.
export const normalizeConfig = (
  overlayConfig: false | true | CustomOverlayOptions,
): OverlayRuntimeConfig => {
  const cfg: CustomOverlayOptions =
    overlayConfig && typeof overlayConfig === "object" ? overlayConfig : {};
  const { initialIsOpen, position, theme, zIndex } = cfg;
  return {
    initialIsOpen:
      initialIsOpen === true ||
      initialIsOpen === false ||
      initialIsOpen === "error"
        ? initialIsOpen
        : "error",
    position:
      typeof position === "string" &&
      Object.keys(POSITION_STYLES).includes(position)
        ? position
        : "br",
    theme: theme && typeof theme === "object" ? theme : undefined,
    zIndex:
      typeof zIndex === "number" && Number.isFinite(zIndex) ? zIndex : 99_998,
  };
};
