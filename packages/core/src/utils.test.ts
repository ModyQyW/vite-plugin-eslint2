import { resolve } from "node:path";
import { createFilter, normalizePath } from "vite";
import { describe, expect, it } from "vitest";
import { getOptions, toRootFilterRegExps } from "./utils";

const root = "/repo/apps/web";

// The hook filter must accept exactly the ids that the linter filter accepts.
const ids = [
  "/repo/apps/web/src/a.ts",
  "/repo/apps/web/src/nested/b.ts",
  "/repo/apps/web/node_modules/x/src/a.ts",
  "/repo/apps/shared/a.ts",
  "/repo/apps/web/mysrc/a.ts",
  "/repo/apps/web/node_modules",
  "/other/src/a.ts",
];

const hookFilter = (patterns: string | string[]) => {
  const regexps = toRootFilterRegExps(patterns, root);
  return (id: string) => regexps.some((regexp) => regexp.test(id));
};

describe("getOptions", () => {
  it("keeps plugin options out of the ESLint constructor options", () => {
    const { plugin, eslint } = getOptions({
      cache: false,
      fix: true,
      include: "src/**/*.ts",
      lintInWorker: true,
    });

    expect(plugin.include).toBe("src/**/*.ts");
    expect(plugin.lintInWorker).toBe(true);
    expect(eslint).toEqual({ cache: false, fix: true });
  });
});

describe("toRootFilterRegExps", () => {
  it.each([
    ["src/**/*.ts"],
    ["./src/**/*.ts"],
    ["../shared/**/*.ts"],
    ["**/src/*.ts"],
    ["/repo/apps/shared/*.ts"],
    ["node_modules"],
    ["../"],
    [""],
  ])("selects the same ids as createFilter for %j", (pattern) => {
    const linterFilter = createFilter(pattern, null, { resolve: root });
    const accepted = ids.filter((id) => linterFilter(id));
    expect(ids.filter(hookFilter(pattern))).toEqual(accepted);
  });

  it("does not select a dependency file for a source pattern", () => {
    expect(
      hookFilter("src/**/*.ts")("/repo/apps/web/node_modules/x/src/a.ts"),
    ).toBe(false);
  });

  it("escapes glob syntax in the root", () => {
    // `resolve` adds the drive letter on Windows.
    const base = normalizePath(resolve("/repo"));
    const [regexp] = toRootFilterRegExps("src/*.ts", `${base}/(app)`);
    expect(regexp?.test(`${base}/(app)/src/a.ts`)).toBe(true);
    expect(regexp?.test(`${base}/app/src/a.ts`)).toBe(false);
  });
});
