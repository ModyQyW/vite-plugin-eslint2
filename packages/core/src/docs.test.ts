import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const docsRoot = resolve(import.meta.dirname, "../../../docs/docs");
const eslintOptions = ["fix", "cache", "cacheLocation"] as const;
const pluginOptions = [
  "test",
  "dev",
  "build",
  "include",
  "exclude",
  "eslintPath",
  "formatter",
  "lintInWorker",
  "lintOnStart",
  "lintDirtyOnly",
  "emitError",
  "emitErrorAsWarning",
  "emitWarning",
  "emitWarningAsError",
  "customOverlay",
] as const;
const expectedOptions = new Set([...eslintOptions, ...pluginOptions]);

const getOptionHeadings = (markdown: string) =>
  [...markdown.matchAll(/^### `(?<option>[^`]+)`$/gmu)].map(
    (match) => match.groups?.option ?? "",
  );

describe.each(["en", "zh"])("options docs (%s)", (locale) => {
  it("documents every plugin and forwarded ESLint option once", async () => {
    const markdown = await readFile(
      join(docsRoot, locale, "guide", "options.md"),
      "utf8",
    );
    const headings = getOptionHeadings(markdown);
    expect(new Set(headings)).toEqual(expectedOptions);
    expect(headings).toHaveLength(expectedOptions.size);
  });
});
