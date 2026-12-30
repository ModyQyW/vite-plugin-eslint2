import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { normalizePath } from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { createLinter } from "./linter";
import { makeCountingESLintSource } from "./test-fixtures";
import type { OverlayPayload } from "./types";
import { getOptions } from "./utils";

// These tests run the installed ESLint for real, against a throwaway project.
// They are what catches an ESLint major changing the constructor, `lintFiles`
// or the shape of `LintMessage`; the unit tests only cover our own logic.
//
// Ids go through `normalizePath`, which is the form Vite hands to `transform`.
// `shouldIgnoreModule` treats an id without a `/` as a virtual module, so a raw
// Windows path would be skipped and the test would prove nothing.

const createdDirs: string[] = [];

const makeProject = async (files: Record<string, string>) => {
  const dir = await mkdtemp(path.join(tmpdir(), "vite-plugin-eslint2-"));
  createdDirs.push(dir);
  await Promise.all(
    Object.entries(files).map(async ([name, content]) => {
      const filePath = path.join(dir, name);
      await mkdir(path.dirname(filePath), { recursive: true });
      await writeFile(filePath, content);
    }),
  );
  return dir;
};

const baseProject = {
  "eslint.config.mjs":
    "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
  "src/a.js": "const unusedValue = 1;\n",
};

const countingESLintSource = makeCountingESLintSource({
  lintLog: "calls.log",
});

afterEach(async () => {
  await Promise.all(
    createdDirs.map((dir) => rm(dir, { recursive: true, force: true })),
  );
  createdDirs.length = 0;
});

describe("createLinter integration", () => {
  it("batches concurrent lint calls into one lintFiles call", async () => {
    const files: Record<string, string> = {
      "custom-eslint.mjs": countingESLintSource,
    };
    for (let index = 0; index < 10; index += 1) {
      files[`src/file-${index}.js`] = "export const value = 1;\n";
    }
    const dir = await makeProject(files);
    const linter = createLinter(
      getOptions({
        eslintPath: "./custom-eslint.mjs",
        include: ["src/**/*.js"],
      }),
      {},
      dir,
    );
    const ids = Array.from({ length: 10 }, (_, index) =>
      normalizePath(path.join(dir, `src/file-${index}.js`)),
    );

    await Promise.all(ids.map((id) => linter.lint(id)));

    const calls = (await readFile(path.join(dir, "calls.log"), "utf8"))
      .trim()
      .split("\n");
    expect(calls).toEqual(["10"]);
  });

  it("dedupes lintMany ids into one lintFiles call", async () => {
    const files: Record<string, string> = {
      "custom-eslint.mjs": countingESLintSource,
    };
    for (let index = 0; index < 10; index += 1) {
      files[`src/file-${index}.js`] = "export const value = 1;\n";
    }
    const dir = await makeProject(files);
    const linter = createLinter(
      getOptions({
        eslintPath: "./custom-eslint.mjs",
        include: ["src/**/*.js"],
      }),
      {},
      dir,
    );
    const ids = Array.from({ length: 10 }, (_, index) =>
      normalizePath(path.join(dir, `src/file-${index}.js`)),
    );

    await linter.lintMany([...ids, ...ids]);

    const calls = (await readFile(path.join(dir, "calls.log"), "utf8"))
      .trim()
      .split("\n");
    expect(calls).toEqual(["10"]);
  });

  it("pushes one overlay payload for a batch of files", async () => {
    const dir = await makeProject({
      "eslint.config.mjs": baseProject["eslint.config.mjs"],
      "src/a.js": "const unusedA = 1;\n",
      "src/b.js": "const unusedB = 1;\n",
    });
    const payloads: (OverlayPayload | undefined)[] = [];
    const linter = createLinter(
      getOptions({
        cache: false,
        cwd: dir,
        include: ["src/**/*.js"],
      }),
      {
        emit: () => {
          // Output is covered by the dedicated emit tests.
        },
        onOverlayPayload: (payload) => payloads.push(payload),
      },
      dir,
    );

    await Promise.all([
      linter.lint(normalizePath(path.join(dir, "src/a.js"))),
      linter.lint(normalizePath(path.join(dir, "src/b.js"))),
    ]);

    expect(payloads).toHaveLength(1);
    expect(payloads[0]?.results).toHaveLength(2);
  });

  it("does not push overlay payloads for untracked removals", async () => {
    const dir = await makeProject(baseProject);
    const payloads: (OverlayPayload | undefined)[] = [];
    const linter = createLinter(
      getOptions({
        cache: false,
        cwd: dir,
        include: ["src/**/*.js"],
      }),
      {
        emit: () => {
          // Output is covered by the dedicated emit tests.
        },
        onOverlayPayload: (payload) => payloads.push(payload),
      },
      dir,
    );
    const id = normalizePath(path.join(dir, "src/a.js"));

    await linter.lint(id);
    expect(payloads).toHaveLength(1);

    linter.remove(normalizePath(path.join(dir, "src/missing.js")));
    expect(payloads).toHaveLength(1);

    linter.remove(id);
    expect(payloads).toHaveLength(2);
    expect(payloads[1]).toBeUndefined();
  });

  it("reuses full-scan results for transforms until invalidated", async () => {
    const dir = await makeProject(baseProject);
    const emitted: string[] = [];
    const linter = createLinter(
      getOptions({
        cwd: dir,
        include: ["src/**/*.js"],
      }),
      { emit: ({ formattedText }) => emitted.push(formattedText) },
      dir,
    );
    const id = normalizePath(path.join(dir, "src/a.js"));

    await linter.lintAll();
    expect(emitted).toHaveLength(1);

    await linter.lint(id);
    expect(emitted).toHaveLength(1);

    await writeFile(id, "const changedValue = 1;\n");
    linter.invalidate(id);
    await linter.lint(id);

    expect(emitted).toHaveLength(2);
    expect(emitted[1]).toContain("changedValue");
  });

  it("caches post-fix results after a fixing full scan", async () => {
    const dir = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { 'no-console': 'error', semi: ['error', 'always'] } }];\n",
      "src/a.js": "console.log(1)\n",
    });
    const emitted: string[] = [];
    const linter = createLinter(
      getOptions({
        cwd: dir,
        fix: true,
        include: ["src/**/*.js"],
      }),
      { emit: ({ formattedText }) => emitted.push(formattedText) },
      dir,
    );
    const id = normalizePath(path.join(dir, "src/a.js"));

    await linter.lintAll();
    expect(await readFile(id, "utf8")).toBe("console.log(1);\n");
    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toContain("no-console");

    await linter.lint(id);
    expect(emitted).toHaveLength(1);
  });

  it("reports a real ESLint error through the emit adapter", async () => {
    const dir = await makeProject(baseProject);
    const emitted: string[] = [];
    const linter = createLinter(
      getOptions({
        cwd: dir,
        include: [normalizePath(path.join(dir, "src/**/*.js"))],
      }),
      { emit: ({ formattedText }) => emitted.push(formattedText) },
    );

    await linter.lint(normalizePath(path.join(dir, "src/a.js")));

    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toContain("no-unused-vars");
    expect(normalizePath(emitted[0])).toContain("src/a.js");
  });

  it("pushes a structured payload built from real ESLint results", async () => {
    const dir = await makeProject(baseProject);
    const payloads: (OverlayPayload | undefined)[] = [];
    const linter = createLinter(
      getOptions({
        cwd: dir,
        include: [normalizePath(path.join(dir, "src/**/*.js"))],
      }),
      {
        onOverlayPayload: (nextPayload) => payloads.push(nextPayload),
      },
    );

    await linter.lint(normalizePath(path.join(dir, "src/a.js")));

    const [payload] = payloads;
    expect(payload).toBeDefined();
    expect(payload?.results).toHaveLength(1);
    const [result] = payload?.results ?? [];
    expect(normalizePath(result?.filePath ?? "")).toBe(
      normalizePath(path.join(dir, "src/a.js")),
    );
    const [message] = result?.messages ?? [];
    expect(message).toMatchObject({
      line: 1,
      severity: "error",
      ruleId: "no-unused-vars",
    });
  });

  it("skips files outside include without consulting ESLint", async () => {
    const dir = await makeProject({
      ...baseProject,
      "other/b.js": "const anotherUnused = 1;\n",
    });
    const emitted: string[] = [];
    const linter = createLinter(
      getOptions({
        cwd: dir,
        include: [normalizePath(path.join(dir, "src/**/*.js"))],
      }),
      { emit: ({ formattedText }) => emitted.push(formattedText) },
    );

    await linter.lint(normalizePath(path.join(dir, "other/b.js")));

    expect(emitted).toHaveLength(0);
  });

  it("uses the Vite root for the default include and ESLint cwd", async () => {
    const dir = await makeProject(baseProject);
    const emitted: string[] = [];
    // The default include is relative. The test process runs from the repo root,
    // so only the root passed here can make it match.
    const linter = createLinter(
      getOptions({}),
      {
        emit: ({ formattedText }) => emitted.push(formattedText),
      },
      dir,
    );

    await linter.lint(normalizePath(path.join(dir, "src/a.js")));

    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toContain("no-unused-vars");
  });

  it("scans the Vite root while honoring an explicit ESLint cwd", async () => {
    const dir = await makeProject({
      "eslint.config.mjs": baseProject["eslint.config.mjs"],
      "app/src/a.js": baseProject["src/a.js"],
    });
    const emitted: string[] = [];
    const linter = createLinter(
      getOptions({
        cache: false,
        cwd: dir,
        overrideConfigFile: "eslint.config.mjs",
      }),
      { emit: ({ formattedText }) => emitted.push(formattedText) },
      path.join(dir, "app"),
    );

    await linter.lintAll();

    expect(emitted.join("\n")).toContain("no-unused-vars");
  });

  it("skips every kind of work for an empty include", async () => {
    const dir = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { semi: ['error', 'always'] } }];\n",
      "src/a.js": "const value = 1\nexport { value }\n",
    });
    const emitted: string[] = [];
    const errors: unknown[] = [];
    const linter = createLinter(
      getOptions({
        cwd: dir,
        fix: true,
        include: [],
      }),
      {
        emit: ({ formattedText }) => emitted.push(formattedText),
        onError: (error) => errors.push(error),
      },
      dir,
    );

    const id = normalizePath(path.join(dir, "src/a.js"));
    await linter.lint(id);
    await linter.lintAll();

    expect(emitted).toHaveLength(0);
    expect(errors).toHaveLength(0);
    expect(await readFile(id, "utf8")).toBe(
      "const value = 1\nexport { value }\n",
    );
  });

  it("resolves a relative eslintPath against the Vite root", async () => {
    const dir = await makeProject({
      "custom-eslint.mjs": [
        "export class ESLint {",
        "  async isPathIgnored() { return false; }",
        "  async lintFiles(files) {",
        "    const paths = Array.isArray(files) ? files : [files];",
        "    return paths.map((filePath) => ({",
        "      filePath,",
        "      messages: [{ line: 1, column: 1, severity: 2, ruleId: 'test/relative', message: 'relative eslintPath works' }],",
        "      suppressedMessages: [],",
        "      errorCount: 1,",
        "      fatalErrorCount: 0,",
        "      warningCount: 0,",
        "      fixableErrorCount: 0,",
        "      fixableWarningCount: 0,",
        "    }));",
        "  }",
        "  async loadFormatter() {",
        "    return { format: async (results) => results.flatMap((result) => result.messages.map((message) => message.message)).join('\\n') };",
        "  }",
        "  static async outputFixes() {}",
        "}",
      ].join("\n"),
      "src/a.js": "export const a = 1;\n",
    });
    const emitted: string[] = [];
    const errors: unknown[] = [];
    const linter = createLinter(
      getOptions({
        eslintPath: "./custom-eslint.mjs",
        include: ["src/**/*.js"],
      }),
      {
        emit: ({ formattedText }) => emitted.push(formattedText),
        onError: (error) => errors.push(error),
      },
      dir,
    );

    await linter.lint(normalizePath(path.join(dir, "src/a.js")));

    expect(errors).toEqual([]);
    expect(emitted.join("\n")).toContain("relative eslintPath works");
  });

  it("drops excluded results and does not fix excluded files", async () => {
    const dir = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { 'no-unused-vars': 'error', semi: ['error', 'always'] } }];\n",
      "src/a.js": "const unusedValue = 1;\n",
      "src/generated/g.js": "const old = 1\nexport const g = 1\n",
    });
    const emitted: string[] = [];
    const linter = createLinter(
      getOptions({
        cwd: dir,
        exclude: ["src/generated/**"],
        fix: true,
        include: ["src/**/*.js"],
        lintDirtyOnly: false,
      }),
      { emit: ({ formattedText }) => emitted.push(formattedText) },
      dir,
    );

    await linter.lint(normalizePath(path.join(dir, "src/a.js")));

    const output = emitted.join("\n");
    // The formatter prints absolute paths with the native separator.
    expect(normalizePath(output)).toContain("src/a.js");
    expect(output).not.toContain("generated");
    // A missing semicolon is fixable; `fix` must not rewrite the excluded file.
    expect(await readFile(path.join(dir, "src/generated/g.js"), "utf8")).toBe(
      "const old = 1\nexport const g = 1\n",
    );
  });

  it("reuses a full-project scan until an included file changes", async () => {
    const dir = await makeProject(baseProject);
    const emitted: string[] = [];
    const linter = createLinter(
      getOptions({
        cwd: dir,
        include: [normalizePath(path.join(dir, "src/**/*.js"))],
        lintDirtyOnly: false,
      }),
      { emit: ({ formattedText }) => emitted.push(formattedText) },
      dir,
    );

    const id = normalizePath(path.join(dir, "src/a.js"));
    await linter.lintAll();
    await linter.lint(id);
    await linter.lint(id);
    expect(emitted).toEqual([expect.stringContaining("unusedValue")]);

    await writeFile(id, "const changedValue = 1;\n");
    linter.invalidate(id);
    await linter.lint(id);
    expect(emitted).toEqual([
      expect.stringContaining("unusedValue"),
      expect.stringContaining("changedValue"),
    ]);
  });

  it("clears the overlay entry of a file that no longer reports", async () => {
    const dir = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
      "src/a.js": "const unusedA = 1;\n",
      "src/b.js": "const unusedB = 1;\n",
    });
    const payloads: (OverlayPayload | undefined)[] = [];
    const linter = createLinter(
      getOptions({
        cache: false,
        cwd: dir,
        include: [normalizePath(path.join(dir, "src/**/*.js"))],
        lintDirtyOnly: false,
      }),
      { onOverlayPayload: (payload) => payloads.push(payload) },
      dir,
    );

    await linter.lintAll();
    expect(payloads.at(-1)?.results).toHaveLength(2);

    const id = normalizePath(path.join(dir, "src/a.js"));
    await writeFile(id, "export const a = 1;\n");
    linter.invalidate(id);
    await linter.lint(id);

    expect(
      payloads.at(-1)?.results.map((result) => path.basename(result.filePath)),
    ).toEqual(["b.js"]);
  });

  it("drops the overlay entry of a deleted file on a full scan", async () => {
    const dir = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
      "src/a.js": "const unusedA = 1;\n",
      "src/b.js": "const unusedB = 1;\n",
    });
    const payloads: (OverlayPayload | undefined)[] = [];
    const linter = createLinter(
      getOptions({
        cache: false,
        cwd: dir,
        include: [normalizePath(path.join(dir, "src/**/*.js"))],
        lintDirtyOnly: false,
      }),
      { onOverlayPayload: (payload) => payloads.push(payload) },
      dir,
    );

    await linter.lintAll();
    expect(payloads.at(-1)?.results).toHaveLength(2);

    const id = normalizePath(path.join(dir, "src/b.js"));
    await rm(id);
    linter.invalidate(id);
    await linter.lintAll();

    expect(
      payloads.at(-1)?.results.map((result) => path.basename(result.filePath)),
    ).toEqual(["a.js"]);

    // A full scan with no result clears the table.
    const lastId = normalizePath(path.join(dir, "src/a.js"));
    await rm(lastId);
    linter.invalidate(lastId);
    await linter.lintAll();
    expect(payloads.at(-1)).toBeUndefined();
  });

  it("discards stale results when a file is invalidated during an in-flight lint", async () => {
    const dir = await makeProject({
      "slow-eslint.mjs": [
        'import { readFileSync } from "node:fs";',
        "let calls = 0;",
        "export class ESLint {",
        "  async isPathIgnored() { return false; }",
        "  async lintFiles(files) {",
        "    calls += 1;",
        "    const call = calls;",
        '    const content = readFileSync(files[0], "utf8");',
        "    if (call === 1) {",
        "      await new Promise((resolve) => setTimeout(resolve, 60));",
        "    }",
        "    return files.map((filePath) => ({",
        "      filePath,",
        '      messages: content.includes("bad")',
        '        ? [{ line: 1, column: 1, severity: 2, ruleId: "test/stale", message: "bad-" + call }]',
        "        : [],",
        "      suppressedMessages: [],",
        '      errorCount: content.includes("bad") ? 1 : 0,',
        "      fatalErrorCount: 0,",
        "      warningCount: 0,",
        "      fixableErrorCount: 0,",
        "      fixableWarningCount: 0,",
        "    }));",
        "  }",
        "  async loadFormatter() {",
        '    return { format: async (results) => results.flatMap((r) => r.messages.map((m) => m.message)).join("\\n") };',
        "  }",
        "  static async outputFixes() {}",
        "}",
      ].join("\n"),
      "src/a.js": "const bad = 1;\n",
    });
    const emitted: string[] = [];
    const payloads: (OverlayPayload | undefined)[] = [];
    const linter = createLinter(
      getOptions({
        cache: false,
        eslintPath: "./slow-eslint.mjs",
        include: ["src/**/*.js"],
      }),
      {
        emit: ({ formattedText }) => emitted.push(formattedText),
        onOverlayPayload: (payload) => payloads.push(payload),
      },
      dir,
    );
    const id = normalizePath(path.join(dir, "src/a.js"));

    const firstLint = linter.lint(id);
    await new Promise((resolve) => setTimeout(resolve, 25));
    await writeFile(id, "const bad2 = 2;\n");
    linter.invalidate(id);
    await firstLint;

    expect(emitted).toEqual([]);
    expect(payloads).toEqual([]);

    await linter.lint(id);
    expect(emitted).toEqual(["bad-2"]);
    expect(payloads).toHaveLength(1);
    expect(payloads[0]?.results[0]?.messages[0]?.message).toBe("bad-2");
  });

  it("discards stale results when a file is invalidated during an in-flight lintAll", async () => {
    const dir = await makeProject({
      "slow-eslint.mjs": [
        'import { readFileSync } from "node:fs";',
        'import { fileURLToPath } from "node:url";',
        "let calls = 0;",
        "export class ESLint {",
        "  async isPathIgnored() { return false; }",
        "  async lintFiles() {",
        "    calls += 1;",
        "    const call = calls;",
        '    const filePath = new URL("./src/a.js", import.meta.url);',
        '    const content = readFileSync(filePath, "utf8");',
        "    if (call === 1) {",
        "      await new Promise((resolve) => setTimeout(resolve, 60));",
        "    }",
        "    const absPath = fileURLToPath(filePath);",
        "    return [{",
        "      filePath: absPath,",
        '      messages: content.includes("bad")',
        '        ? [{ line: 1, column: 1, severity: 2, ruleId: "test/stale", message: "scan-" + call }]',
        "        : [],",
        "      suppressedMessages: [],",
        '      errorCount: content.includes("bad") ? 1 : 0,',
        "      fatalErrorCount: 0,",
        "      warningCount: 0,",
        "      fixableErrorCount: 0,",
        "      fixableWarningCount: 0,",
        "    }];",
        "  }",
        "  async loadFormatter() {",
        '    return { format: async (results) => results.flatMap((r) => r.messages.map((m) => m.message)).join("\\n") };',
        "  }",
        "  static async outputFixes() {}",
        "}",
      ].join("\n"),
      "src/a.js": "const bad = 1;\n",
    });
    const emitted: string[] = [];
    const payloads: (OverlayPayload | undefined)[] = [];
    const linter = createLinter(
      getOptions({
        cache: false,
        eslintPath: "./slow-eslint.mjs",
        include: ["src/**/*.js"],
        lintDirtyOnly: false,
      }),
      {
        emit: ({ formattedText }) => emitted.push(formattedText),
        onOverlayPayload: (payload) => payloads.push(payload),
      },
      dir,
    );
    const id = normalizePath(path.join(dir, "src/a.js"));

    const firstScan = linter.lintAll();
    await new Promise((resolve) => setTimeout(resolve, 25));
    await writeFile(id, "const bad2 = 2;\n");
    linter.invalidate(id);
    await firstScan;

    expect(emitted).toEqual([]);
    expect(payloads).toEqual([]);

    await linter.lint(id);
    expect(emitted).toEqual(["scan-2"]);
  });

  it("clears the cached full scan on remove and after a rejected scan", async () => {
    const dir = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
      "src/bad.js": "const unused = 1;\n",
      "src/good.js": "export const good = 1;\n",
    });
    const linter = createLinter(
      getOptions({
        cache: false,
        include: ["src/**/*.js"],
        lintDirtyOnly: false,
      }),
      {
        emit: ({ formattedText, textType }) => {
          if (textType === "error") {
            throw new Error(formattedText);
          }
        },
      },
      dir,
    );
    const badId = normalizePath(path.join(dir, "src/bad.js"));
    const goodId = normalizePath(path.join(dir, "src/good.js"));

    await expect(linter.lint(goodId)).rejects.toThrow("unused");

    await rm(badId);
    linter.remove(badId);
    await expect(linter.lint(goodId)).resolves.toBeUndefined();
  });

  it("keeps **-prefixed include patterns unprefixed when cwd differs from root", async () => {
    const dir = await makeProject({
      "apps/web/src/web.js": "export const web = 1;\n",
      "eslint.config.mjs":
        "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
      "packages/shared/src/shared.js": "const unusedShared = 1;\n",
    });
    const emitted: string[] = [];
    const linter = createLinter(
      getOptions({
        cache: false,
        cwd: dir,
        include: ["**/src/*.js"],
        lintDirtyOnly: false,
      }),
      { emit: ({ formattedText }) => emitted.push(formattedText) },
      path.join(dir, "apps/web"),
    );

    await linter.lintAll();

    expect(emitted.join("\n")).toContain("unusedShared");
  });
});
