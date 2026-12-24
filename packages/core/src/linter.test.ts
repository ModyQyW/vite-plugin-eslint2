import { describe, expect, it, vi } from "vitest";
import { ESLINT_SEVERITY } from "./constants";
import {
  buildOverlayPayload,
  filterResults,
  OverlayManager,
  shouldIgnoreModule,
} from "./linter";
import type {
  ESLintLintResults,
  OverlayPayload,
  SeverityOptions,
} from "./types";

describe("shouldIgnoreModule", () => {
  it("ignores virtual modules", async () => {
    const filter = () => true;
    const eslintInstance = { isPathIgnored: vi.fn() };
    // null-byte prefixed (\0-prefixed) modules
    expect(await shouldIgnoreModule("\0virtual:foo", filter as never)).toBe(
      true,
    );
    // virtual: scheme
    expect(await shouldIgnoreModule("virtual:foo", filter as never)).toBe(true);
    // no slash (e.g. bare names resolved as virtual)
    expect(await shouldIgnoreModule("bare-id", filter as never)).toBe(true);
    // virtual modules should not even consult eslint
    expect(eslintInstance.isPathIgnored).not.toHaveBeenCalled();
  });

  it("ignores paths excluded by the filter", async () => {
    const filter = () => false;
    expect(
      await shouldIgnoreModule("/src/foo.ts", filter as never, undefined),
    ).toBe(true);
  });

  it("ignores .vue/.svelte ?type=style submodules", async () => {
    const filter = () => true;
    expect(
      await shouldIgnoreModule(
        "/src/App.vue?type=style",
        filter as never,
        undefined,
      ),
    ).toBe(true);
    expect(
      await shouldIgnoreModule(
        "/src/Comp.svelte?type=style",
        filter as never,
        undefined,
      ),
    ).toBe(true);
  });

  it("does not ignore normal .ts files when eslint does not ignore them", async () => {
    const filter = () => true;
    const eslintInstance = { isPathIgnored: vi.fn().mockResolvedValue(false) };
    expect(
      await shouldIgnoreModule(
        "/src/foo.ts",
        filter as never,
        eslintInstance as never,
      ),
    ).toBe(false);
    expect(eslintInstance.isPathIgnored).toHaveBeenCalledWith("/src/foo.ts");
  });
});

const baseOptions: SeverityOptions = {
  emitError: true,
  emitWarning: true,
  emitErrorAsWarning: false,
  emitWarningAsError: false,
};

const makeResult = (overrides: Partial<ESLintLintResults[number]> = {}) =>
  ({
    filePath: "/src/foo.ts",
    messages: [],
    suppressedMessages: [],
    errorCount: 0,
    fatalErrorCount: 0,
    warningCount: 0,
    fixableErrorCount: 0,
    fixableWarningCount: 0,
    ...overrides,
  }) as ESLintLintResults[number];

// Minimal LintMessage with the fields filterResults actually inspects.
const errorMsg = {
  severity: ESLINT_SEVERITY.ERROR,
  message: "e",
  line: 1,
  column: 1,
  ruleId: "test/no-error",
} as ESLintLintResults[number]["messages"][number];
const warningMsg = {
  severity: ESLINT_SEVERITY.WARNING,
  message: "w",
  line: 1,
  column: 1,
  ruleId: "test/no-warn",
} as ESLintLintResults[number]["messages"][number];

describe("filterResults", () => {
  it("filters out error-only results when emitError is false", () => {
    const results: ESLintLintResults = [
      makeResult({ messages: [errorMsg], errorCount: 1 }),
    ];
    const { results: filtered } = filterResults(results, {
      ...baseOptions,
      emitError: false,
    });
    // removing errors drops errorCount to 0, so filterESLintLintResults drops it
    expect(filtered).toHaveLength(0);
  });

  it("filters out warning-only results when emitWarning is false", () => {
    const results: ESLintLintResults = [
      makeResult({ messages: [warningMsg], warningCount: 1 }),
    ];
    const { results: filtered } = filterResults(results, {
      ...baseOptions,
      emitWarning: false,
    });
    expect(filtered).toHaveLength(0);
  });

  it("returns textType 'error' when results have errors", () => {
    const results: ESLintLintResults = [
      makeResult({ messages: [errorMsg], errorCount: 1 }),
    ];
    const { textType } = filterResults(results, baseOptions);
    expect(textType).toBe("error");
  });

  it("returns textType 'warning' when emitErrorAsWarning flips errors", () => {
    const results: ESLintLintResults = [
      makeResult({ messages: [errorMsg], errorCount: 1 }),
    ];
    const { textType } = filterResults(results, {
      ...baseOptions,
      emitErrorAsWarning: true,
    });
    expect(textType).toBe("warning");
  });

  it("returns textType 'warning' for warning-only results", () => {
    const results: ESLintLintResults = [
      makeResult({ messages: [warningMsg], warningCount: 1 }),
    ];
    const { textType } = filterResults(results, baseOptions);
    expect(textType).toBe("warning");
  });

  it("returns textType 'error' when emitWarningAsError flips warnings", () => {
    const results: ESLintLintResults = [
      makeResult({ messages: [warningMsg], warningCount: 1 }),
    ];
    const { textType } = filterResults(results, {
      ...baseOptions,
      emitWarningAsError: true,
    });
    expect(textType).toBe("error");
  });

  it("uses promoted warnings when both severity flips are on", () => {
    const results: ESLintLintResults = [
      makeResult({
        messages: [errorMsg, warningMsg],
        errorCount: 1,
        warningCount: 1,
      }),
    ];
    const { textType } = filterResults(results, {
      ...baseOptions,
      emitErrorAsWarning: true,
      emitWarningAsError: true,
    });
    expect(textType).toBe("error");
  });

  it("keeps flipped errors as warnings when both flips are on", () => {
    const results: ESLintLintResults = [
      makeResult({ messages: [errorMsg], errorCount: 1 }),
    ];
    const { textType } = filterResults(results, {
      ...baseOptions,
      emitErrorAsWarning: true,
      emitWarningAsError: true,
    });
    expect(textType).toBe("warning");
  });
});

describe("buildOverlayPayload", () => {
  it("keeps the severity of each message in a mixed batch", () => {
    const results: ESLintLintResults = [
      makeResult({
        filePath: "/src/a.ts",
        messages: [errorMsg, warningMsg],
        errorCount: 1,
        warningCount: 1,
      }),
    ];
    const payload = buildOverlayPayload(results, baseOptions);
    expect(
      payload.results[0].messages.map((message) => message.severity),
    ).toEqual(["error", "warning"]);
  });

  it("maps emitErrorAsWarning to warning severity", () => {
    const results: ESLintLintResults = [
      makeResult({
        filePath: "/src/a.ts",
        messages: [errorMsg],
        errorCount: 1,
      }),
    ];
    const payload = buildOverlayPayload(results, {
      ...baseOptions,
      emitErrorAsWarning: true,
    });
    expect(payload.results[0].messages[0].severity).toBe("warning");
  });

  it("maps emitWarningAsError to error severity", () => {
    const results: ESLintLintResults = [
      makeResult({
        filePath: "/src/a.ts",
        messages: [warningMsg],
        warningCount: 1,
      }),
    ];
    const payload = buildOverlayPayload(results, {
      ...baseOptions,
      emitWarningAsError: true,
    });
    expect(payload.results[0].messages[0].severity).toBe("error");
  });

  it("preserves filePath, ruleId, message, line, column", () => {
    const results: ESLintLintResults = [
      makeResult({
        filePath: "/src/a.ts",
        messages: [
          {
            severity: ESLINT_SEVERITY.ERROR,
            message: "no-undef",
            line: 12,
            column: 3,
            ruleId: "no-undef",
          } as ESLintLintResults[number]["messages"][number],
        ],
        errorCount: 1,
      }),
    ];
    const payload = buildOverlayPayload(results, baseOptions);
    const [firstResult] = payload.results;
    const [msg] = firstResult.messages;
    expect(msg).toMatchObject({
      line: 12,
      column: 3,
      severity: "error",
      ruleId: "no-undef",
      message: "no-undef",
    });
    expect(firstResult.filePath).toBe("/src/a.ts");
  });
});

describe("OverlayManager", () => {
  it("accumulates results across files", () => {
    const mgr = new OverlayManager();
    const first = mgr.upsert({
      results: [
        {
          filePath: "/src/a.ts",
          messages: [
            {
              line: 1,
              column: 1,
              severity: "error",
              ruleId: "x",
              message: "e",
            },
          ],
        },
      ],
    });
    expect(first?.results).toHaveLength(1);
    const second = mgr.upsert({
      results: [
        {
          filePath: "/src/b.ts",
          messages: [
            {
              line: 2,
              column: 1,
              severity: "warning",
              ruleId: "y",
              message: "w",
            },
          ],
        },
      ],
    });
    expect(second?.results).toHaveLength(2);
  });

  it("replaces a file's entry on re-lint", () => {
    const mgr = new OverlayManager();
    mgr.upsert({
      results: [
        {
          filePath: "/src/a.ts",
          messages: [
            {
              line: 1,
              column: 1,
              severity: "error",
              ruleId: "x",
              message: "e",
            },
          ],
        },
      ],
    });
    const updated = mgr.upsert({
      results: [
        {
          filePath: "/src/a.ts",
          messages: [
            {
              line: 5,
              column: 2,
              severity: "error",
              ruleId: "z",
              message: "new",
            },
          ],
        },
      ],
    });
    expect(updated?.results).toHaveLength(1);
    expect(updated?.results[0].messages[0].message).toBe("new");
  });

  it("drops a file when its messages become empty and returns undefined when all clear", () => {
    const mgr = new OverlayManager();
    mgr.upsert({
      results: [
        {
          filePath: "/src/a.ts",
          messages: [
            {
              line: 1,
              column: 1,
              severity: "error",
              ruleId: "x",
              message: "e",
            },
          ],
        },
      ],
    });
    const cleared = mgr.upsert({
      results: [{ filePath: "/src/a.ts", messages: [] }],
    });
    expect(cleared).toBeUndefined();
  });

  it("snapshot returns undefined when empty", () => {
    const mgr = new OverlayManager();
    expect(mgr.snapshot()).toBeUndefined();
  });

  it("snapshot returns the accumulated payload", () => {
    const mgr = new OverlayManager();
    mgr.upsert({
      results: [
        {
          filePath: "/src/a.ts",
          messages: [
            {
              line: 1,
              column: 1,
              severity: "error",
              ruleId: "x",
              message: "e",
            },
          ],
        },
      ],
    });
    const snap = mgr.snapshot() as OverlayPayload;
    expect(snap.results).toHaveLength(1);
  });

  it("starts from an empty table on a full scan", () => {
    const mgr = new OverlayManager();
    const message = {
      line: 1,
      column: 1,
      severity: "error" as const,
      ruleId: "x",
      message: "e",
    };
    mgr.upsert({
      results: [
        { filePath: "/src/a.ts", messages: [message] },
        { filePath: "/src/b.ts", messages: [message] },
      ],
    });
    // `/src/b.ts` is gone from disk, so a full scan does not report it.
    const next = mgr.upsert(
      { results: [{ filePath: "/src/a.ts", messages: [message] }] },
      true,
    );
    expect(next?.results.map((result) => result.filePath)).toEqual([
      "/src/a.ts",
    ]);
  });

  it("drops a deleted file and a deleted directory", () => {
    const mgr = new OverlayManager();
    const message = {
      line: 1,
      column: 1,
      severity: "error" as const,
      ruleId: "x",
      message: "e",
    };
    mgr.upsert({
      results: [
        { filePath: "/src/a.ts", messages: [message] },
        { filePath: "/src/sub/b.ts", messages: [message] },
        { filePath: "/other/c.ts", messages: [message] },
      ],
    });
    expect(
      mgr.remove("/src/sub").payload?.results.map((result) => result.filePath),
    ).toEqual(["/src/a.ts", "/other/c.ts"]);
    expect(
      mgr.remove("/src/a.ts").payload?.results.map((result) => result.filePath),
    ).toEqual(["/other/c.ts"]);
    expect(mgr.remove("/other")).toEqual({
      changed: true,
      payload: undefined,
    });
    expect(mgr.remove("/missing")).toEqual({
      changed: false,
      payload: undefined,
    });
  });
});
