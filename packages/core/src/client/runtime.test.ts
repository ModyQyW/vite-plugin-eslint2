// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OverlayPayload } from "../types";
import { inject } from "./runtime";
import { escapeHtml, normalizeConfig } from "./runtime-utils";

const OVERLAY_TAG = "vite-plugin-eslint2-overlay";

type OverlayElement = HTMLElement & {
  setPayload: (payload: OverlayPayload | undefined) => void;
};

const makePayload = (
  severity: "error" | "warning" = "error",
  message = "problem",
  filePath = "/src/a.ts",
): OverlayPayload => ({
  results: [
    {
      filePath,
      messages: [
        {
          line: 1,
          column: 1,
          severity,
          ruleId: "test/rule",
          message,
        },
      ],
    },
  ],
});

const mountOverlay = () => {
  inject({ overlayConfig: true });
  const element = document.querySelector(OVERLAY_TAG) as OverlayElement | null;
  if (!element) {
    throw new Error("overlay was not mounted");
  }
  return element;
};

const shadowPart = <T extends Element>(
  element: OverlayElement,
  selector: string,
) => element.shadowRoot?.querySelector(selector) as T | null;

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("runtime helpers", () => {
  it("escapes HTML in rendered text", () => {
    expect(escapeHtml(`<script>"x" & 'y'</script>`)).toBe(
      "&lt;script&gt;&quot;x&quot; &amp; 'y'&lt;/script&gt;",
    );
  });

  it("falls back for invalid JavaScript configs", () => {
    expect(normalizeConfig(null as never)).toEqual({
      initialIsOpen: "error",
      position: "br",
      theme: undefined,
      zIndex: 99_998,
    });
    expect(
      normalizeConfig({
        initialIsOpen: "invalid",
        position: "invalid",
        theme: "invalid",
        zIndex: Number.NaN,
      } as never),
    ).toEqual({
      initialIsOpen: "error",
      position: "br",
      theme: undefined,
      zIndex: 99_998,
    });
  });

  it("keeps valid custom config", () => {
    const theme = { "--vite-plugin-eslint2-bg": "#000" };
    expect(
      normalizeConfig({
        initialIsOpen: true,
        position: "tl",
        theme,
        zIndex: 10,
      }),
    ).toEqual({
      initialIsOpen: true,
      position: "tl",
      theme,
      zIndex: 10,
    });
  });
});

describe("overlay runtime", () => {
  it("does nothing when document is unavailable", () => {
    vi.stubGlobal("document", undefined);
    expect(() => inject({ overlayConfig: true })).not.toThrow();
  });

  it("escapes file paths, rule ids, and messages", () => {
    const element = mountOverlay();
    element.setPayload({
      results: [
        {
          filePath: "<img src=x onerror=1>",
          messages: [
            {
              line: 1,
              column: 1,
              severity: "error",
              ruleId: "<b>",
              message: "<script>alert(1)</script>",
            },
          ],
        },
      ],
    });

    const html = element.shadowRoot?.innerHTML ?? "";
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;img src=x onerror=1&gt;");
  });

  it("opens errors by default and clears when the payload clears", () => {
    const element = mountOverlay();
    const badge = shadowPart<HTMLButtonElement>(element, ".badge");
    const panel = shadowPart<HTMLDivElement>(element, ".panel");
    if (!(badge && panel)) {
      throw new Error("overlay shell is missing");
    }

    element.setPayload(makePayload("warning"));
    expect(panel.classList.contains("open")).toBe(false);
    expect(badge.getAttribute("aria-expanded")).toBe("false");

    element.setPayload(makePayload("error"));
    expect(panel.classList.contains("open")).toBe(true);
    expect(badge.getAttribute("aria-expanded")).toBe("true");
    expect(badge.textContent).toContain("ESLint 1 error");

    element.setPayload(undefined);
    expect(panel.classList.contains("open")).toBe(false);
    expect(badge.textContent?.trim()).toBe("ESLint");
  });

  it("keeps a user's close click across payload updates", () => {
    const element = mountOverlay();
    const badge = shadowPart<HTMLButtonElement>(element, ".badge");
    const panel = shadowPart<HTMLDivElement>(element, ".panel");
    if (!(badge && panel)) {
      throw new Error("overlay shell is missing");
    }
    element.setPayload(makePayload("error"));
    expect(panel.classList.contains("open")).toBe(true);

    badge.click();
    expect(panel.classList.contains("open")).toBe(false);
    element.setPayload(makePayload("error", "still broken"));
    expect(panel.classList.contains("open")).toBe(false);
  });

  it("respects custom initialIsOpen states", () => {
    inject({ overlayConfig: { initialIsOpen: false } });
    const closed = document.querySelector(OVERLAY_TAG) as OverlayElement;
    closed.setPayload(makePayload("error"));
    expect(
      shadowPart<HTMLDivElement>(closed, ".panel")?.classList.contains("open"),
    ).toBe(false);

    document.body.innerHTML = "";
    inject({ overlayConfig: { initialIsOpen: true } });
    const open = document.querySelector(OVERLAY_TAG) as OverlayElement;
    open.setPayload(makePayload("warning"));
    expect(
      shadowPart<HTMLDivElement>(open, ".panel")?.classList.contains("open"),
    ).toBe(true);
  });

  it("keeps panel scroll position across payload updates", () => {
    inject({ overlayConfig: { initialIsOpen: true } });
    const element = document.querySelector(OVERLAY_TAG) as OverlayElement;
    const messages = Array.from({ length: 50 }, (_, index) => ({
      line: index + 1,
      column: 1,
      severity: "error" as const,
      ruleId: "test/rule",
      message: `message ${index}`,
    }));
    element.setPayload({
      results: [{ filePath: "/src/a.ts", messages }],
    });
    const panel = shadowPart<HTMLDivElement>(element, ".panel");
    if (!panel) {
      throw new Error("overlay panel is missing");
    }
    let proto = Object.getPrototypeOf(panel) as object | null;
    let htmlDescriptor: PropertyDescriptor | undefined;
    while (proto) {
      htmlDescriptor = Object.getOwnPropertyDescriptor(proto, "innerHTML");
      if (htmlDescriptor) {
        break;
      }
      proto = Object.getPrototypeOf(proto) as object | null;
    }
    const getHtml = htmlDescriptor?.get;
    const setHtml = htmlDescriptor?.set;
    if (!(getHtml && setHtml)) {
      throw new Error("overlay panel has no innerHTML accessor");
    }
    // Browsers reset scrollTop when innerHTML replaces the content.
    Object.defineProperty(panel, "innerHTML", {
      configurable: true,
      get: () => getHtml.call(panel),
      set: (value: string) => {
        setHtml.call(panel, value);
        panel.scrollTop = 0;
      },
    });
    panel.scrollTop = 120;

    element.setPayload({
      results: [{ filePath: "/src/a.ts", messages: messages.slice(0, 40) }],
    });

    expect(panel.scrollTop).toBe(120);
  });

  it("disables the badge when clean and ignores clicks without breaking initialIsOpen", () => {
    const element = mountOverlay();
    const badge = shadowPart<HTMLButtonElement>(element, ".badge");
    const panel = shadowPart<HTMLDivElement>(element, ".panel");
    if (!(badge && panel)) {
      throw new Error("overlay shell is missing");
    }

    expect(badge.disabled).toBe(true);
    badge.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(panel.classList.contains("open")).toBe(false);

    element.setPayload(makePayload("warning"));
    expect(badge.disabled).toBe(false);
    expect(panel.classList.contains("open")).toBe(false);

    element.setPayload(makePayload("error"));
    expect(panel.classList.contains("open")).toBe(true);
  });

  it("applies only valid string theme vars without interpolating into style", () => {
    inject({
      overlayConfig: {
        theme: {
          "--vite-plugin-eslint2-bg": undefined,
          "--vite-plugin-eslint2-error": "</style><script>alert(1)</script>",
          "--vite-plugin-eslint2-text": "#eeeeee",
        },
      },
    });
    const element = document.querySelector(OVERLAY_TAG) as OverlayElement;
    const style = element.shadowRoot?.querySelector("style");
    const root = element.shadowRoot?.querySelector(
      ".root",
    ) as HTMLDivElement | null;
    expect(style?.textContent).not.toContain("undefined");
    expect(style?.textContent).not.toContain("<script>");
    expect(root?.style.getPropertyValue("--vite-plugin-eslint2-bg")).toBe("");
    expect(root?.style.getPropertyValue("--vite-plugin-eslint2-text")).toBe(
      "#eeeeee",
    );
    expect(element.shadowRoot?.querySelector("script")).toBeNull();
  });

  it("closes an open panel on Escape and cleans up the keydown listener on disconnect", () => {
    const element = mountOverlay();
    const badge = shadowPart<HTMLButtonElement>(element, ".badge");
    const panel = shadowPart<HTMLDivElement>(element, ".panel");
    if (!(badge && panel)) {
      throw new Error("overlay shell is missing");
    }

    element.setPayload(makePayload("error"));
    expect(panel.classList.contains("open")).toBe(true);

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(panel.classList.contains("open")).toBe(false);
    expect(badge.getAttribute("aria-expanded")).toBe("false");

    // Subsequent error updates stay closed after Escape.
    element.setPayload(makePayload("error", "still broken"));
    expect(panel.classList.contains("open")).toBe(false);

    const removeListener = vi.spyOn(document, "removeEventListener");
    element.remove();
    expect(removeListener).toHaveBeenCalledWith(
      "keydown",
      expect.any(Function),
    );
  });
});
