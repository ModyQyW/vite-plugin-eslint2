import { execFileSync } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { ConfigEnv, Plugin, UserConfig } from "vite";
import { build, createLogger, createServer, normalizePath } from "vite";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { WS_OVERLAY_EVENT, WS_RUNTIME_LOADED_EVENT } from "./constants";
import type ESLintPluginFactory from "./index";
import { makeCountingESLintSource } from "./test-fixtures";

// The worker path loads `worker.mjs` from next to the built entry, so these tests
// run the built package. `beforeAll` rebuilds it to keep dist in step with src.
const coreRoot = path.resolve(import.meta.dirname, "..");
const distEntry = path.join(coreRoot, "dist", "index.mjs");
const RUNTIME_IMPORT_RE = /from\s+"(?<path>[^"]+vite-plugin-eslint2-runtime)"/u;
const NON_CLONEABLE_OVERRIDE_RE =
  /lintInWorker cannot pass non-cloneable option\(s\): overrideConfig/u;

const countingESLintSource = makeCountingESLintSource({
  initLog: "init.log",
  lintLog: "lint.log",
});

let ESLintPlugin: typeof ESLintPluginFactory;
const createdDirs: string[] = [];

beforeAll(async () => {
  execFileSync("pnpm", ["exec", "tsdown"], {
    cwd: coreRoot,
    shell: process.platform === "win32",
    stdio: "ignore",
  });
  // Built here, so a static import cannot work.
  const module = (await import(pathToFileURL(distEntry).href)) as {
    default: typeof ESLintPluginFactory;
  };
  ESLintPlugin = module.default;
}, 120_000);

// These hooks are plain functions here. The test calls them in a chosen order
// and checks the result, without a full Vite server.
interface CallablePlugin {
  buildEnd?: () => Promise<void>;
  buildStart?: () => Promise<void>;
  closeBundle?: () => void;
  configResolved?: (config: unknown) => void;
  configureServer?: (server: unknown) => void;
  transform?: { handler: (code: unknown, id: string) => Promise<void> };
  transformIndexHtml?: () => unknown;
}

const fakeServer = () => {
  const sent: { event: string; payload: unknown }[] = [];
  const handlers = new Map<string, (...args: unknown[]) => void>();
  const server = {
    watcher: {
      on: (event: string, handler: (...args: unknown[]) => void) => {
        handlers.set(`watcher:${event}`, handler);
      },
    },
    ws: {
      on: (event: string, handler: (...args: unknown[]) => void) => {
        handlers.set(event, handler);
      },
      send: (event: string, payload: unknown) => {
        sent.push({ event, payload });
      },
    },
  };
  return { handlers, sent, server };
};

const makeProject = async (files: Record<string, string>) => {
  // Vite module ids use the real path. On macOS `tmpdir()` is a symlink under `/var`.
  const dir = await mkdtemp(
    path.join(await realpath(tmpdir()), "vite-plugin-eslint2-index-"),
  );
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

type BuildWatcher = Extract<Awaited<ReturnType<typeof build>>, { on: unknown }>;

const makeNextBuild = (watcher: BuildWatcher) => () => {
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  watcher.on("event", function onEvent(event) {
    if (event.code === "BUNDLE_END" || event.code === "ERROR") {
      watcher.off("event", onEvent);
      if (event.code === "ERROR") {
        reject(event.error);
      } else {
        resolve();
      }
    }
  });
  return promise;
};

afterEach(async () => {
  await Promise.all(
    createdDirs.map((dir) => rm(dir, { force: true, recursive: true })),
  );
  createdDirs.length = 0;
});

describe("plugin creation", () => {
  it("accepts an empty include pattern", () => {
    // `picomatch.makeRe` throws on an empty string.
    expect(() =>
      ESLintPlugin({ include: ["", "src/**/*.js"], test: true }),
    ).not.toThrow();
  });

  it("decides apply from process.env.VITEST, not config.mode", () => {
    const applyPlugin = (plugin: Plugin, command: ConfigEnv["command"]) => {
      const hook = plugin.apply;
      if (typeof hook !== "function") {
        throw new Error("apply hook is not a function");
      }
      const config: UserConfig = { mode: "test" };
      const env: ConfigEnv = { command, mode: "test" };
      return hook(config, env);
    };
    const original = process.env.VITEST;
    try {
      delete process.env.VITEST;
      expect(applyPlugin(ESLintPlugin({}), "serve")).toBe(true);
      expect(applyPlugin(ESLintPlugin({ build: true }), "build")).toBe(true);
      expect(applyPlugin(ESLintPlugin({}), "build")).toBe(false);

      process.env.VITEST = "true";
      expect(applyPlugin(ESLintPlugin({}), "serve")).toBe(false);
      expect(applyPlugin(ESLintPlugin({ test: true }), "serve")).toBe(true);
    } finally {
      if (original === undefined) {
        delete process.env.VITEST;
      } else {
        process.env.VITEST = original;
      }
    }
  });
});

describe("Vite build", () => {
  it("lints files Vite's root-relative exclude does not match", async () => {
    // Resolving this exclude from cwd would silently skip the entry.
    const root = await realpath(
      await makeProject({
        "eslint.config.mjs":
          "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
        "src/generated/a.js": "const unused = 1;\nexport const a = 1;\n",
      }),
    );
    // From this cwd `generated/**` matches the entry; from the root it matches nothing.
    const cwd = vi
      .spyOn(process, "cwd")
      .mockReturnValue(path.join(root, "src"));
    try {
      await expect(
        build({
          build: {
            rolldownOptions: { input: path.join(root, "src/generated/a.js") },
            write: false,
          },
          configFile: false,
          logLevel: "silent",
          plugins: [
            ESLintPlugin({
              build: true,
              cache: false,
              exclude: "generated/**",
              test: true,
            }),
          ],
          root,
        }),
      ).rejects.toThrow("no-unused-vars");
    } finally {
      cwd.mockRestore();
    }
  });

  it("reuses the linter across watch rebuilds and resets scan caches", async ({
    onTestFinished,
  }) => {
    const root = await makeProject({
      "eslint.mjs": countingESLintSource,
      "src/a.js": "export const a = 1;\n",
    });
    const entry = path.join(root, "src/a.js");
    const watcher = await build({
      build: { rolldownOptions: { input: entry }, watch: {} },
      configFile: false,
      logLevel: "silent",
      plugins: [
        ESLintPlugin({
          build: true,
          cache: false,
          cwd: root,
          eslintPath: path.join(root, "eslint.mjs"),
          include: ["src/**/*.js"],
          lintDirtyOnly: false,
          test: true,
        }),
      ],
      root,
    });
    if (!("on" in watcher)) {
      throw new Error("Vite did not start build watch mode");
    }
    onTestFinished(() => watcher.close());

    const nextBuild = makeNextBuild(watcher);

    await nextBuild();
    expect(
      (await readFile(path.join(root, "init.log"), "utf8")).trim().split("\n"),
    ).toHaveLength(1);
    const firstLints = (await readFile(path.join(root, "lint.log"), "utf8"))
      .trim()
      .split("\n");
    expect(firstLints).toHaveLength(1);

    const rebuilt = nextBuild();
    await writeFile(entry, "export const b = 2;\n");
    await rebuilt;

    expect(
      (await readFile(path.join(root, "init.log"), "utf8")).trim().split("\n"),
    ).toHaveLength(1);
    const nextLints = (await readFile(path.join(root, "lint.log"), "utf8"))
      .trim()
      .split("\n");
    expect(nextLints.length).toBeGreaterThan(firstLints.length);
  });

  it("lints an include pattern outside the root", async () => {
    const base = await realpath(
      await makeProject({
        "eslint.config.mjs":
          "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
        "apps/shared/a.js": "const unused = 1;\nexport const a = 1;\n",
      }),
    );
    await expect(
      build({
        build: {
          rolldownOptions: { input: path.join(base, "apps/shared/a.js") },
          write: false,
        },
        configFile: false,
        logLevel: "silent",
        plugins: [
          ESLintPlugin({
            build: true,
            cache: false,
            // ESLint must see the file, so its cwd is the common parent.
            cwd: base,
            include: "../shared/**/*.js",
            test: true,
          }),
        ],
        root: path.join(base, "apps/web"),
      }),
    ).rejects.toThrow("no-unused-vars");
  });
});

describe("worker lifecycle", () => {
  it("flushes one full-project scan per watch build", async ({
    onTestFinished,
  }) => {
    const root = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
      "formatter.mjs": [
        'import { appendFileSync } from "node:fs";',
        "export default (results) => {",
        '  appendFileSync(new URL("./lint.log", import.meta.url), JSON.stringify(results.flatMap((result) => result.messages.map((message) => message.message))) + "\\n");',
        '  return "";',
        "};",
      ].join("\n"),
      "src/a.js": 'import "./b.js";\nconst first = 1;\n',
      "src/b.js": "const second = 1;\n",
    });
    const entry = path.join(root, "src/a.js");
    const capture = path.join(root, "lint.log");
    const watcher = await build({
      build: { rolldownOptions: { input: entry }, watch: {} },
      configFile: false,
      logLevel: "silent",
      plugins: [
        ESLintPlugin({
          build: true,
          cache: false,
          formatter: path.join(root, "formatter.mjs"),
          lintDirtyOnly: false,
          lintInWorker: true,
          test: true,
        }),
      ],
      root,
    });
    if (!("on" in watcher)) {
      throw new Error("Vite did not start build watch mode");
    }
    onTestFinished(() => watcher.close());

    const nextBuild = makeNextBuild(watcher);

    await nextBuild();
    const firstBuild = (await readFile(capture, "utf8")).trim().split("\n");
    expect(firstBuild).toEqual([expect.stringContaining("'first'")]);
    expect(firstBuild[0]).toContain("'second'");

    const rebuilt = nextBuild();
    await writeFile(entry, 'import "./b.js";\nconst third = 1;\n');
    await rebuilt;
    expect((await readFile(capture, "utf8")).trim().split("\n")).toEqual([
      ...firstBuild,
      expect.stringContaining("'third'"),
    ]);
  });

  it("reuses one worker and ESLint instance across watch rebuilds", async ({
    onTestFinished,
  }) => {
    const root = await makeProject({
      "eslint.mjs": countingESLintSource,
      "src/a.js": "export const a = 1;\n",
    });
    const entry = path.join(root, "src/a.js");
    const watcher = await build({
      build: { rolldownOptions: { input: entry }, watch: {} },
      configFile: false,
      logLevel: "silent",
      plugins: [
        ESLintPlugin({
          build: true,
          cache: false,
          eslintPath: path.join(root, "eslint.mjs"),
          include: ["src/**/*.js"],
          lintInWorker: true,
          test: true,
        }),
      ],
      root,
    });
    if (!("on" in watcher)) {
      throw new Error("Vite did not start build watch mode");
    }
    onTestFinished(() => watcher.close());

    const nextBuild = makeNextBuild(watcher);

    await nextBuild();
    expect(
      (await readFile(path.join(root, "init.log"), "utf8")).trim().split("\n"),
    ).toHaveLength(1);
    const firstLints = (await readFile(path.join(root, "lint.log"), "utf8"))
      .trim()
      .split("\n");
    expect(firstLints).toHaveLength(1);

    const rebuilt = nextBuild();
    await writeFile(entry, "export const b = 2;\n");
    await rebuilt;

    expect(
      (await readFile(path.join(root, "init.log"), "utf8")).trim().split("\n"),
    ).toHaveLength(1);
    const nextLints = (await readFile(path.join(root, "lint.log"), "utf8"))
      .trim()
      .split("\n");
    expect(nextLints.length).toBeGreaterThan(firstLints.length);
  });

  it("reports a worker ESLint start failure through the logger", async () => {
    const dir = await makeProject({
      "src/a.js": 'import "./b.js";\nconst unusedA = 1;\n',
      "src/b.js": "const unusedB = 1;\n",
    });
    const logger = createLogger("silent");
    const errors = vi.spyOn(logger, "error");
    await build({
      build: {
        rolldownOptions: { input: path.join(dir, "src/a.js") },
        write: false,
      },
      configFile: false,
      customLogger: logger,
      plugins: [
        ESLintPlugin({
          build: true,
          eslintPath: path.join(dir, "missing-eslint.mjs"),
          lintInWorker: true,
          test: true,
        }),
      ],
      root: dir,
    });

    // The start failure rejects every lint with the same error. Report it once,
    // and keep the underlying cause visible.
    const startFailures = errors.mock.calls.filter(([message]) =>
      String(message).includes("Failed to initialize ESLint"),
    );
    expect(startFailures).toHaveLength(1);
    expect(String(startFailures[0]?.[0])).toContain("missing-eslint.mjs");
  });

  it("stops the worker when a non-watch build fails", async () => {
    const root = await makeProject({
      "eslint.mjs": countingESLintSource,
      "src/a.js": 'import "./missing.js";\nexport const a = 1;\n',
    });
    const countMessagePorts = () =>
      process
        .getActiveResourcesInfo()
        .filter((resource) => resource === "MessagePort").length;
    const baselinePorts = countMessagePorts();

    await expect(
      build({
        build: {
          rolldownOptions: { input: path.join(root, "src/a.js") },
          write: false,
        },
        configFile: false,
        logLevel: "silent",
        plugins: [
          ESLintPlugin({
            build: true,
            cache: false,
            eslintPath: path.join(root, "eslint.mjs"),
            lintInWorker: true,
            test: true,
          }),
        ],
        root,
      }),
    ).rejects.toThrow();

    await vi.waitFor(() => {
      expect(countMessagePorts()).toBe(baselinePorts);
    });
  });

  it("rejects non-cloneable options with a clear option name", async () => {
    const root = await makeProject({
      "src/a.js": "export const a = 1;\n",
    });
    await expect(
      build({
        build: {
          rolldownOptions: { input: path.join(root, "src/a.js") },
          write: false,
        },
        configFile: false,
        logLevel: "silent",
        plugins: [
          ESLintPlugin({
            build: true,
            cache: false,
            lintInWorker: true,
            overrideConfig: {
              plugins: {
                custom: {
                  rules: {
                    demo: {
                      create: () => ({}),
                    },
                  },
                },
              },
            },
            test: true,
          }),
        ],
        root,
      }),
    ).rejects.toThrow(NON_CLONEABLE_OVERRIDE_RE);
  });

  it("reports an unexpected worker exit once and recreates the worker", async () => {
    const root = await makeProject({
      "src/a.js": "export const a = 1;\n",
      "flaky-eslint.mjs": `import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const exitedMarker = fileURLToPath(new URL("./exited-once.txt", import.meta.url));
const lintMarker = fileURLToPath(new URL("./linted-once.txt", import.meta.url));

if (!existsSync(exitedMarker)) {
  writeFileSync(exitedMarker, "1");
  process.exit(1);
}

export class ESLint {
  async isPathIgnored() { return false; }
  async lintFiles() {
    writeFileSync(lintMarker, "1");
    return [];
  }
  async loadFormatter() { return { format: async () => "" }; }
  static async outputFixes() {}
}
`,
    });
    const error = vi.fn();
    const warn = vi.fn();
    const plugin = ESLintPlugin({
      build: true,
      cache: false,
      eslintPath: "./flaky-eslint.mjs",
      lintInWorker: true,
      test: true,
    }) as unknown as CallablePlugin;
    plugin.configResolved?.({
      command: "build",
      logger: { error, warn },
      root,
    });
    await plugin.buildStart?.();
    await vi.waitFor(() => {
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining("exited unexpectedly with code 1"),
        expect.anything(),
      );
    });

    await plugin.transform?.handler(
      "",
      normalizePath(path.join(root, "src/a.js")),
    );
    await plugin.buildEnd?.();

    expect(
      error.mock.calls.filter(([message]) =>
        String(message).includes("exited unexpectedly"),
      ),
    ).toHaveLength(1);
    expect(warn).not.toHaveBeenCalled();
    expect(await readFile(path.join(root, "linted-once.txt"), "utf8")).toBe(
      "1",
    );
  });

  it("warns when a serve worker does not flush within 10 s", async () => {
    const root = await makeProject({
      "src/a.js": "export const a = 1;\n",
      "hanging-eslint.mjs": `export class ESLint {
  async isPathIgnored() { return false; }
  lintFiles() { return new Promise(() => {}); }
  async loadFormatter() { return { format: async () => "" }; }
  static async outputFixes() {}
}
`,
    });
    const warn = vi.fn();
    const plugin = ESLintPlugin({
      cache: false,
      dev: true,
      eslintPath: "./hanging-eslint.mjs",
      lintInWorker: true,
      test: true,
    }) as unknown as CallablePlugin;
    plugin.configResolved?.({
      command: "serve",
      logger: { warn },
      root,
    });
    await plugin.buildStart?.();
    await plugin.transform?.handler(
      "",
      normalizePath(path.join(root, "src/a.js")),
    );

    vi.useFakeTimers();
    let ending: Promise<void> | undefined;
    try {
      ending = plugin.buildEnd?.();
      await vi.advanceTimersByTimeAsync(10_000);
    } finally {
      vi.useRealTimers();
    }
    await ending;

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("did not finish within 10 s"),
    );
  });

  it("does not emit overlay payloads from the worker in build mode", async () => {
    const root = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
      "formatter.mjs": "export default () => '';\n",
      "src/a.js": "const unused = 1;\n",
    });
    const plugin = ESLintPlugin({
      build: true,
      cache: false,
      customOverlay: true,
      formatter: "./formatter.mjs",
      lintInWorker: true,
      test: true,
    }) as unknown as CallablePlugin;
    const { handlers, sent, server } = fakeServer();
    plugin.configResolved?.({
      base: "/",
      command: "build",
      logger: createLogger("silent"),
      root,
    });
    plugin.configureServer?.(server);
    handlers.get(WS_RUNTIME_LOADED_EVENT)?.();
    await plugin.buildStart?.();
    await plugin.transform?.handler(
      "",
      normalizePath(path.join(root, "src/a.js")),
    );
    await plugin.buildEnd?.();
    expect(sent).toEqual([]);
  });
});

describe("main thread", () => {
  it("logs lint errors at serve startup without rejecting createServer", async ({
    onTestFinished,
  }) => {
    const dir = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
      "src/a.js": "const unusedValue = 1;\n",
    });
    const logger = createLogger("silent");
    const errors = vi.spyOn(logger, "error");
    const server = await createServer({
      configFile: false,
      customLogger: logger,
      plugins: [
        ESLintPlugin({
          cache: false,
          lintOnStart: true,
          test: true,
        }),
      ],
      root: dir,
      server: { middlewareMode: true, ws: false },
    });
    onTestFinished(() => server.close());

    expect(
      errors.mock.calls.some(([message]) =>
        String(message).includes("no-unused-vars"),
      ),
    ).toBe(true);
  });

  it("reports a missing eslintPath once when lintOnStart is true in serve", async ({
    onTestFinished,
  }) => {
    const dir = await makeProject({ "src/a.js": "export const a = 1;\n" });
    const logger = createLogger("silent");
    const errors = vi.spyOn(logger, "error");
    const server = await createServer({
      configFile: false,
      customLogger: logger,
      plugins: [
        ESLintPlugin({
          eslintPath: path.join(dir, "missing-eslint.mjs"),
          lintOnStart: true,
          test: true,
        }),
      ],
      root: dir,
      server: { middlewareMode: true, ws: false },
    });
    onTestFinished(() => server.close());

    const startFailures = errors.mock.calls.filter(([message]) =>
      String(message).includes("Failed to initialize ESLint"),
    );
    expect(startFailures).toHaveLength(1);
  });

  it("reports an ESLint start failure before the first lint", async ({
    onTestFinished,
  }) => {
    const dir = await makeProject({ "src/a.js": "export const a = 1;\n" });
    const logger = createLogger("silent");
    const errors = vi.spyOn(logger, "error");
    const server = await createServer({
      configFile: false,
      customLogger: logger,
      plugins: [
        ESLintPlugin({
          eslintPath: path.join(dir, "missing-eslint.mjs"),
          test: true,
        }),
      ],
      root: dir,
      server: { middlewareMode: true, ws: false },
    });
    onTestFinished(() => server.close());

    await vi.waitFor(() => {
      expect(errors).toHaveBeenCalledWith(
        expect.stringContaining("Failed to initialize ESLint"),
        expect.anything(),
      );
    });
  });
});

describe("custom overlay", () => {
  it("keeps a payload that arrives before the dev server", async () => {
    const root = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
      "formatter.mjs": 'export default () => "";\n',
      "src/a.js": "const unusedValue = 1;\n",
    });
    const plugin = ESLintPlugin({
      cache: false,
      customOverlay: true,
      formatter: path.join(root, "formatter.mjs"),
      lintOnStart: true,
      test: true,
    }) as unknown as CallablePlugin;
    plugin.configResolved?.({
      command: "serve",
      logger: createLogger("silent"),
      root,
    });

    // A lint can finish before `configureServer` runs.
    await plugin.buildStart?.();

    const sent: { event: string; payload: unknown }[] = [];
    const handlers = new Map<string, () => void>();
    plugin.configureServer?.({
      watcher: { on: () => undefined },
      ws: {
        on: (event: string, handler: () => void) => {
          handlers.set(event, handler);
        },
        send: (event: string, payload: unknown) => {
          sent.push({ event, payload });
        },
      },
    });

    handlers.get(WS_RUNTIME_LOADED_EVENT)?.();

    expect(sent).toEqual([
      {
        event: WS_OVERLAY_EVENT,
        payload: {
          results: [expect.objectContaining({ filePath: expect.any(String) })],
        },
      },
    ]);
  });

  it.each([
    ["hmr", { hmr: false }],
    ["ws", { ws: false }],
  ])(
    "disables the overlay and warns when server.%s is false",
    (_, serverOptions) => {
      const warn = vi.fn();
      const plugin = ESLintPlugin({
        customOverlay: true,
        test: true,
      }) as unknown as CallablePlugin;
      plugin.configResolved?.({
        command: "serve",
        logger: { warn },
        root: "/tmp",
        server: serverOptions,
      });
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining("customOverlay needs Vite's WebSocket"),
      );
      expect(plugin.transformIndexHtml?.()).toBeUndefined();
    },
  );

  it("stops the degrade warning when the server closes early", () => {
    vi.useFakeTimers();
    try {
      const warn = vi.fn();
      const plugin = ESLintPlugin({
        customOverlay: true,
        test: true,
      }) as unknown as CallablePlugin;
      plugin.configResolved?.({
        command: "serve",
        logger: { warn },
        root: "/tmp",
      });
      plugin.transformIndexHtml?.();
      plugin.closeBundle?.();
      vi.advanceTimersByTime(3000);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("drops the overlay entry of a deleted file", async () => {
    const root = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
      "formatter.mjs": 'export default () => "";\n',
      "src/a.js": "const unusedValue = 1;\n",
    });
    const plugin = ESLintPlugin({
      cache: false,
      customOverlay: true,
      formatter: path.join(root, "formatter.mjs"),
      test: true,
    }) as unknown as CallablePlugin;
    plugin.configResolved?.({
      command: "serve",
      logger: createLogger("silent"),
      root,
    });
    await plugin.buildStart?.();

    const sent: { event: string; payload: unknown }[] = [];
    const handlers = new Map<string, (...args: unknown[]) => void>();
    plugin.configureServer?.({
      watcher: {
        on: (event: string, handler: (...args: unknown[]) => void) => {
          handlers.set(`watcher:${event}`, handler);
        },
      },
      ws: {
        on: (event: string, handler: (...args: unknown[]) => void) => {
          handlers.set(event, handler);
        },
        send: (event: string, payload: unknown) => {
          sent.push({ event, payload });
        },
      },
    });
    handlers.get(WS_RUNTIME_LOADED_EVENT)?.();

    const file = normalizePath(path.join(root, "src/a.js"));
    // The hook filter keeps the hook an object; `configResolved` fills it in.
    await plugin.transform?.handler("", file);
    expect(sent.at(-1)?.payload).toBeDefined();

    handlers.get("watcher:all")?.("unlink", file);
    expect(sent.at(-1)?.payload).toBeUndefined();
  });

  it("loads the runtime under a non-root Vite base", async ({
    onTestFinished,
  }) => {
    const root = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
      "index.html":
        '<!doctype html><html><head></head><body><script type="module" src="/src/a.js"></script></body></html>',
      "src/a.js": "export const a = 1;\n",
    });
    const server = await createServer({
      base: "/app/",
      configFile: false,
      logLevel: "silent",
      plugins: [
        ESLintPlugin({
          cache: false,
          customOverlay: true,
          test: true,
        }),
      ],
      root,
      server: { port: 0 },
    });
    onTestFinished(() => server.close());
    await server.listen();

    const url = server.resolvedUrls?.local[0];
    if (!url) {
      throw new Error("server did not report a local URL");
    }
    const html = await (await fetch(url)).text();
    const match = html.match(RUNTIME_IMPORT_RE);
    const runtimeImportPath = match?.groups?.path;
    expect(runtimeImportPath).toBe("/app/@vite-plugin-eslint2-runtime");

    const runtimeResponse = await fetch(new URL(runtimeImportPath ?? "", url));
    expect(runtimeResponse.status).toBe(200);
    expect(await runtimeResponse.text()).toContain("createHotContext");
  });
});

describe("batch isolation and dev lifecycle", () => {
  it("isolates errors per file in concurrent transform batches", async ({
    onTestFinished,
  }) => {
    const root = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
      "src/bad.js": "const unusedFirst = 1;\nexport const bad = 1;\n",
      "src/bad2.js": "const unusedSecond = 2;\nexport const bad2 = 2;\n",
      "src/good.js": "export const good = 3;\n",
    });
    const server = await createServer({
      configFile: false,
      logLevel: "silent",
      plugins: [ESLintPlugin({ cache: false, test: true })],
      root,
      server: { middlewareMode: true, ws: false },
    });
    onTestFinished(() => server.close());

    const [badResult, bad2Result, goodResult] = await Promise.allSettled([
      server.transformRequest("/src/bad.js"),
      server.transformRequest("/src/bad2.js"),
      server.transformRequest("/src/good.js"),
    ]);

    expect(goodResult.status).toBe("fulfilled");
    expect(badResult.status).toBe("rejected");
    expect(bad2Result.status).toBe("rejected");
    if (badResult.status === "rejected") {
      expect(badResult.reason.message).toContain("unusedFirst");
      expect(badResult.reason.message).not.toContain("unusedSecond");
    }
    if (bad2Result.status === "rejected") {
      expect(bad2Result.reason.message).toContain("unusedSecond");
      expect(bad2Result.reason.message).not.toContain("unusedFirst");
    }
  });

  it("resets the full scan cache when a failing file is deleted in lintDirtyOnly: false", async ({
    onTestFinished,
  }) => {
    const root = await makeProject({
      "eslint.config.mjs":
        "export default [{ rules: { 'no-unused-vars': 'error' } }];\n",
      "src/bad.js": "const unused = 1;\nexport const bad = 1;\n",
      "src/good.js": "export const good = 2;\n",
    });
    const server = await createServer({
      configFile: false,
      logLevel: "silent",
      plugins: [
        ESLintPlugin({ cache: false, lintDirtyOnly: false, test: true }),
      ],
      root,
      server: { middlewareMode: true, ws: false },
    });
    onTestFinished(() => server.close());

    await expect(server.transformRequest("/src/good.js")).rejects.toThrow(
      "unused",
    );

    const badPath = path.join(root, "src/bad.js");
    await rm(badPath);
    server.watcher.emit("all", "unlink", badPath);

    await expect(server.transformRequest("/src/good.js")).resolves.toBeTruthy();
  });

  it("stops the worker when a dev server with build.watch closes", async () => {
    const root = await makeProject({
      "eslint.mjs": countingESLintSource,
      "src/good.js": "export const good = 1;\n",
    });
    const countMessagePorts = () =>
      process
        .getActiveResourcesInfo()
        .filter((resource) => resource === "MessagePort").length;
    const baselinePorts = countMessagePorts();

    const server = await createServer({
      build: { watch: {} },
      configFile: false,
      logLevel: "silent",
      plugins: [
        ESLintPlugin({
          cache: false,
          eslintPath: path.join(root, "eslint.mjs"),
          lintInWorker: true,
          test: true,
        }),
      ],
      root,
      server: { middlewareMode: true, ws: false },
    });

    await server.transformRequest("/src/good.js");
    expect(countMessagePorts()).toBeGreaterThan(baselinePorts);

    await server.close();
    await vi.waitFor(() => {
      expect(countMessagePorts()).toBe(baselinePorts);
    });
  });
});
