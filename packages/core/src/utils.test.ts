import { resolve } from "node:path";
import { createFilter, normalizePath } from "vite";
import { describe, expect, it } from "vitest";
import { getOptions, toRootFilterRegExps } from "./utils";

// `resolve` adds the drive letter on Windows; Vite's `createFilter` and
// `toRootFilterRegExps` both resolve `root` the same way.
const repoBase = normalizePath(resolve("/repo"));
const root = `${repoBase}/apps/web`;

// The hook filter must accept exactly the ids that the linter filter accepts.
const ids = [
  `${root}/src/a.ts`,
  `${root}/src/nested/b.ts`,
  `${root}/node_modules/x/src/a.ts`,
  `${repoBase}/apps/shared/a.ts`,
  `${root}/mysrc/a.ts`,
  `${root}/node_modules`,
  `${normalizePath(resolve("/other"))}/src/a.ts`,
];

const hookFilter = (patterns: string | string[]) => {
  const regexps = toRootFilterRegExps(patterns, root);
  return (id: string) => regexps.some((regexp) => regexp.test(id));
};

const matchesAny = (patterns: string | string[], id: string) =>
  toRootFilterRegExps(patterns, root).some((regexp) => regexp.test(id));

describe("getOptions", () => {
  it("keeps plugin options out of the ESLint constructor options", () => {
    const { plugin, eslint } = getOptions({
      cache: false,
      fix: true,
      include: "src/**/*.ts",
      lintInWorker: true,
    });

    expect(plugin.include).toEqual(["src/**/*.ts"]);
    expect(plugin.lintInWorker).toBe(true);
    expect(eslint).toEqual({ cache: false, fix: true });
  });

  it("excludes nested node_modules with the default exclude", () => {
    const { plugin } = getOptions({});

    expect(plugin.exclude).toEqual(["**/node_modules/**"]);
    const linterFilter = createFilter("**/*.ts", plugin.exclude, {
      resolve: root,
    });
    expect(linterFilter(`${root}/node_modules/pkg/a.ts`)).toBe(false);
    expect(matchesAny(plugin.exclude, `${root}/node_modules/pkg/a.ts`)).toBe(
      true,
    );
  });

  it("drops empty include patterns", () => {
    const { plugin } = getOptions({ include: ["", "src/**/*.ts", ""] });

    expect(plugin.include).toEqual(["src/**/*.ts"]);
  });
});

describe("toRootFilterRegExps", () => {
  it.each([
    ["src/**/*.ts"],
    ["./src/**/*.ts"],
    ["../shared/**/*.ts"],
    ["**/src/*.ts"],
    [`${repoBase}/apps/shared/*.ts`],
    ["node_modules"],
    ["../"],
    [""],
  ])("selects the same ids as createFilter for %j", (pattern) => {
    const linterFilter = createFilter(pattern, null, { resolve: root });
    const accepted = ids.filter((id) => linterFilter(id));
    expect(ids.filter(hookFilter(pattern))).toEqual(accepted);
  });

  it("matches attribute-suffixed ids like createFilter", () => {
    const base = `${root}/src/a.ts`;
    const attributes = encodeURIComponent(JSON.stringify({ type: "json" }));
    const attributed = `${base}?attributes=${attributes}`;
    const linterFilter = createFilter("src/**/*.ts", null, { resolve: root });
    expect(linterFilter(attributed)).toBe(true);
    expect(hookFilter("src/**/*.ts")(attributed)).toBe(true);

    const queried = `${base}?foo=1&attributes=${attributes}`;
    const queriedFilter = createFilter("src/**/*.ts?foo=1", null, {
      resolve: root,
    });
    expect(queriedFilter(queried)).toBe(true);
    expect(hookFilter("src/**/*.ts?foo=1")(queried)).toBe(true);
  });

  it("rejects malformed attribute suffixes like createFilter", () => {
    const base = `${root}/src/a.ts`;
    const linterFilter = createFilter("src/**/*.ts", null, { resolve: root });
    const malformed = [
      `${base}?attributes={}`,
      `${base}?attributes={not-json}`,
      `${base}?attributes=%7B%7D`,
      `${base}?attributes=%7Bnot-json%7D`,
      `${base}?attributes=%7b%22type%22%3a%22json%22%7d`,
      `${base}?raw`,
      `${base}?attributes=%7B%22a%22%3A%22b%22%7D&foo=1`,
    ];
    for (const id of malformed) {
      expect(linterFilter(id)).toBe(false);
      expect(hookFilter("src/**/*.ts")(id)).toBe(false);
    }
    expect(linterFilter(`\0${base}`)).toBe(false);
    expect(hookFilter("src/**/*.ts")(`\0${base}`)).toBe(false);
  });

  it("matches nothing for an empty pattern list", () => {
    expect(matchesAny([], `${root}/src/a.ts`)).toBe(false);
    expect(matchesAny("", `${root}/src/a.ts`)).toBe(false);
  });

  it("does not select a dependency file for a source pattern", () => {
    expect(hookFilter("src/**/*.ts")(`${root}/node_modules/x/src/a.ts`)).toBe(
      false,
    );
  });

  it("escapes glob syntax in the root", () => {
    const wildcardRoot = `${repoBase}/[app]{1}+`;
    const [regexp] = toRootFilterRegExps("src/*.ts", wildcardRoot);
    expect(regexp?.test(`${wildcardRoot}/src/a.ts`)).toBe(true);
    expect(regexp?.test(`${repoBase}/app1/src/a.ts`)).toBe(false);
  });
});
