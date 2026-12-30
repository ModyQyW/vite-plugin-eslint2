import type * as ESLint from "eslint";
import type { SerializedError } from "./serialized-error";

export type FilterPattern = string | string[];
export type Filter = (id: string) => boolean;

export interface ESLintPluginOptions extends ESLint.ESLint.Options {
  /**
   * Run ESLint under the `build` command. See [Command Line Interface](https://vite.dev/guide/#command-line-interface).
   *
   * 在 `build` 命令下运行 ESLint。见[命令行界面](https://cn.vitejs.dev/guide/#command-line-interface)。
   *
   * @default false
   */
  build: boolean;
  /**
   * Turn on ESLint's cache. ESLint disables it, the plugin enables it for speed.
   *
   * 是否启用 ESLint 的缓存。ESLint 默认关闭，插件默认打开，为了快一些。
   *
   * @default true
   */
  cache: boolean;
  /**
   * Use the plugin's own overlay instead of Vite's native error overlay.
   *
   * The native overlay pastes ESLint's ANSI-colored `stylish` output in verbatim. The colors are lost, or the escape codes show up.
   *
   * The custom overlay renders structured results instead. It also works with `lintInWorker`, which the native overlay does not.
   *
   * Environments without a DOM entry (mini-programs, SSR, headless tests) do not load the runtime. No overlay appears in these environments. If the server returns an HTML entry and the runtime does not ping within the grace window, the plugin warns one time. It then writes to the terminal only.
   *
   * The panel follows the current results. A file that no longer reports a problem leaves the panel. A deleted file also leaves the panel. The panel keeps its scroll position when results update.
   *
   * The runtime requires Vite's WebSocket. If `server.hmr` or `server.ws` is `false`, the plugin logs one warning and uses Vite's native overlay or terminal output.
   *
   * - `false`: keep Vite's native overlay. No overlay in worker mode.
   * - `true`: custom overlay, default styling.
   * - `{...}`: custom overlay with the styling you pass.
   *
   * Only applies under `serve`. In `build` mode the native `context.error` blocking behaviour stays.
   *
   * 用插件自己的遮罩层代替 Vite 原生错误遮罩。
   *
   * 原生遮罩把 ESLint 带 ANSI 颜色的 `stylish` 输出原样贴上去。浏览器里颜色没了，或者直接露出转义字符。
   *
   * 自定义遮罩渲染结构化结果。它还能配合 `lintInWorker` 使用，原生遮罩做不到。
   *
   * 没有 DOM 入口的环境（小程序、SSR、无头测试）不会加载运行时，也就没有遮罩层。如果服务端返回了 HTML 入口，但运行时在宽限期内没有 ping，插件会警告一次，然后只往终端输出。
   *
   * 面板跟随当前结果。文件不再报告问题后，面板会移除该文件。文件被删除后，面板也会移除它。结果更新时保留面板的滚动位置。
   *
   * 运行时依赖 Vite WebSocket。如果 `server.hmr` 或 `server.ws` 为 `false`，插件输出一次警告，改用 Vite 原生遮罩或终端输出。
   *
   * - `false`：保留 Vite 原生遮罩。worker 模式下没有遮罩。
   * - `true`：自定义遮罩，默认样式。
   * - `{...}`：自定义遮罩，样式按你传的来。
   *
   * 只在 `serve` 下生效。`build` 模式里仍然是原生 `context.error` 的阻塞行为。
   *
   * @default false
   */
  customOverlay: false | true | CustomOverlayOptions;
  /**
   * Run ESLint under the `serve` command. See [Command Line Interface](https://vite.dev/guide/#command-line-interface).
   *
   * 在 `serve` 命令下运行 ESLint。见[命令行界面](https://cn.vitejs.dev/guide/#command-line-interface)。
   *
   * @default true
   */
  dev: boolean;
  /**
   * Report errors.
   *
   * 输出错误。
   *
   * @default true
   */
  emitError: boolean;
  /**
   * Report errors as warnings. Handy while prototyping. This flips the output channel only; the formatter still prints the original severity. When `emitWarningAsError` is on too, a promoted warning still counts as an error for the output channel.
   *
   * 把错误当警告输出。写原型的时候有用。只翻转输出通道，格式化器仍打印原始级别。同时打开 `emitWarningAsError` 时，被提升的警告仍会让输出通道按错误处理。
   *
   * @default false
   */
  emitErrorAsWarning: boolean;
  /**
   * Report warnings.
   *
   * 输出警告。
   *
   * @default true
   */
  emitWarning: boolean;
  /**
   * Report warnings as errors. This flips the output channel only; the formatter still prints the original severity. When `emitErrorAsWarning` is on too, an error that was not flipped still counts as an error for the output channel.
   *
   * 把警告当错误输出。只翻转输出通道，格式化器仍打印原始级别。同时打开 `emitErrorAsWarning` 时，没有被翻转的错误仍会让输出通道按错误处理。
   *
   * @default false
   */
  emitWarningAsError: boolean;
  /**
   * Which ESLint to lint with. Loaded in Node.js through [dynamic import](https://javascript.info/modules-dynamic-imports).
   *
   * Point it at another module that exports the same API to lint with a wrapped ESLint. It must export `ESLint` or `loadESLint`.
   *
   * A bare package name or `file:` URL is used as is. Relative and absolute paths resolve against the Vite root.
   *
   * 指向另一个导出同样 API 的模块，就能用包装过的 ESLint 校验。该模块要导出 `ESLint` 或 `loadESLint`。在 Node.js 中通过[动态导入](https://javascript.info/modules-dynamic-imports)加载。
   *
   * 裸包名和 `file:` URL 原样使用。相对路径和绝对路径按 Vite 的 root 解析。
   *
   * @default "eslint"
   */
  eslintPath: string;
  /**
   * The files you do not want linted. You rarely need to change it, unless `include` and `exclude` overlap.
   *
   * Virtual modules are always ignored, so you do not need to list them here.
   *
   * Patterns resolve against Vite's root.
   *
   * Patterns use [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7) syntax and match the complete path. To exclude a directory, write `dist/**`; a bare directory name such as `dist` matches only that path.
   *
   * With `lintOnStart` on or `lintDirtyOnly` off, the value is not passed to ESLint; put the patterns into `include` instead. It still decides which results get reported and fixed.
   *
   * 不要校验的文件。除非 `include` 和 `exclude` 的范围有重合，一般不用改。
   *
   * 虚拟模块一律忽略，这里不用管。
   *
   * 模式按 Vite 的 root 解析。
   *
   * 模式使用 [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7) 语法，匹配完整路径。要排除目录，请写 `dist/**`；只写目录名 `dist` 只匹配这个路径本身。
   *
   * 打开 `lintOnStart` 或关掉 `lintDirtyOnly` 后，这个值不会传给 ESLint，把模式写进 `include` 里。它照样决定哪些结果会上报、会被修复。
   *
   * @default ["**\/node_modules/**"]
   */
  exclude: FilterPattern;
  /**
   * Name or path of a formatter, [loaded](https://eslint.org/docs/latest/integrate/nodejs-api#-eslintloadformatternameorpath) to turn results into a human- or machine-readable string.
   *
   * 格式化器的名称或路径，用来[加载格式化器](https://eslint.org/docs/latest/integrate/nodejs-api#-eslintloadformatternameorpath)，把校验结果转成人类或机器能读的字符串。
   *
   * @default "stylish"
   */
  formatter: string;
  /**
   * The files you want linted. You rarely need to change it, unless `include` and `exclude` overlap.
   *
   * Patterns resolve against Vite's root. ESLint runs with `cwd` set to that root unless you set `cwd` yourself.
   *
   * How the value is used depends on which hooks run:
   *
   * - The plugin selects modules with [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7).
   * - Full-project scans pass the root-resolved patterns to ESLint's [lintFiles](https://eslint.org/docs/latest/integrate/nodejs-api#-eslintlintfilespatterns), so the patterns must also work with your ESLint version.
   * - In every mode, the plugin filters results before reporting or writing fixes.
   *
   * Do not start a pattern with `!`. Negated patterns are not supported here; use `exclude`.
   *
   * Empty strings are ignored. If no pattern remains, the plugin lints nothing, even with `lintOnStart` on or `lintDirtyOnly` off.
   *
   * 要校验的文件。除非 `include` 和 `exclude` 的范围有重合，一般不用改。
   *
   * 模式按 Vite 的 root 解析。ESLint 的 `cwd` 默认就是这个 root，除非你自己设了 `cwd`。
   *
   * 这个值怎么用，取决于哪个钩子在跑：
   *
   * - 插件用 [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7) 筛选模块。
   * - 全项目扫描把按 Vite root 解析的模式交给 ESLint 的 [lintFiles](https://eslint.org/docs/latest/integrate/nodejs-api#-eslintlintfilespatterns)，因此模式也必须兼容你使用的 ESLint 版本。
   * - 无论哪种模式，插件都会在上报或写入修复前过滤结果。
   *
   * 不要在模式开头使用 `!`。这里不支持否定模式，请改用 `exclude`。
   *
   * 空字符串会被忽略。如果最后没有任何模式，插件不校验任何文件，即使打开了 `lintOnStart` 或关掉了 `lintDirtyOnly`。
   *
   * @default ["src/**\/*.{js,jsx,ts,tsx,vue,svelte}"]
   */
  include: FilterPattern;
  /**
   * Outside `buildStart`, lint only the files that changed and are not matched by `exclude`.
   *
   * When off, lint the entire project once per build. In dev, the first matching transform after a matching file changes scans again. Results that match `exclude` are dropped before fixes run.
   *
   * Concurrent transforms are batched into one `lintFiles` call. With `lintOnStart` on, the full-scan results are reused until a file changes.
   *
   * `buildStart` 之外，只校验改过、且没有被 `exclude` 匹配到的文件。
   *
   * 关掉后，每次构建只扫描一次全项目。开发模式下，匹配的文件变化后，第一次匹配的 transform 会重新扫描。匹配 `exclude` 的结果会在应用修复前丢弃。
   *
   * 并发 transform 会合并成一次 `lintFiles` 调用。打开 `lintOnStart` 时，全量扫描的结果会一直复用，直到文件变化。
   *
   * @default true
   */
  lintDirtyOnly: boolean;
  /**
   * Lint in a [worker thread](https://nodejs.org/api/worker_threads.html#portpostmessagevalue-transferlist).
   *
   * Vite builds faster this way. The trade-off: no Vite native error overlay (set `customOverlay: true` for a browser overlay), and the build is not stopped even when the terminal shows errors.
   *
   * The plugin clones options into the worker. If an option contains a non-cloneable value (such as a function in `overrideConfig`), the plugin throws an error that names the blocked key.
   *
   * Concurrent transform ids batch into one `lintFiles` call. The plugin waits up to 120 s in `build` and 10 s in `serve` for pending worker jobs to finish. If the wait times out, the plugin stops the worker and logs a warning that results can be missing. In watch mode, the worker stays alive across rebuilds and stops when the watcher closes.
   *
   * [@nabla/vite-plugin-eslint](https://github.com/nabla/vite-plugin-eslint) and [vite-plugin-checker](https://github.com/fi3ework/vite-plugin-checker) work along the same lines. The former lints in a worker only. The latter shows errors and warnings in the browser.
   *
   * 在 [worker](https://nodejs.org/api/worker_threads.html#portpostmessagevalue-transferlist) 里校验。
   *
   * 这样 Vite 构建更快，代价是没有 Vite 原生错误遮罩（需要浏览器遮罩可开启 `customOverlay: true`），终端里报错时构建也不会停。
   *
   * 插件会把选项克隆到 worker 中。如果选项包含不可克隆的值（例如 `overrideConfig` 中的函数），插件会抛出包含受阻键名的错误。
   *
   * 短时间内到达的并发 transform ID 会合并成一次 `lintFiles` 调用。插件最多等待 worker 完成任务 120 秒（`build`）或 10 秒（`serve`）。超时后，插件停止 worker 并输出可能缺失结果的警告。watch 模式下，worker 在多次重建间保持存活，在 watcher 关闭时停止。
   *
   * [@nabla/vite-plugin-eslint](https://github.com/nabla/vite-plugin-eslint) 和 [vite-plugin-checker](https://github.com/fi3ework/vite-plugin-checker) 是同样的思路。前者只能在 worker 里校验。后者能把错误和警告显示在浏览器里。
   *
   * @default false
   */
  lintInWorker: boolean;
  /**
   * Lint the files matched by `include` once, in `buildStart`, to catch problems early. Runs in both `serve` and `build`.
   *
   * The scan results are reused by later transforms until a file changes, so each problem is reported once. With `fix: true`, the cache holds the post-fix results.
   *
   * In `serve`, the plugin logs lint errors and starts the dev server. In `build`, a lint error stops the build.
   *
   * Without a warm cache and with `lintInWorker` off, this makes the first Vite startup noticeably slower.
   *
   * 在 `buildStart` 里按 `include` 校验一遍，早点发现问题。`serve` 和 `build` 下都会运行。
   *
   * 后续 transform 会复用这次扫描的结果，直到文件变化，所以每个问题只输出一次。打开 `fix: true` 时，缓存的是修复后的结果。
   *
   * 在 `serve` 下，插件记录校验错误并继续启动开发服务器。在 `build` 下，校验错误会中断构建。
   *
   * 没有缓存又没开 `lintInWorker` 时，Vite 第一次启动会明显变慢。
   *
   * @default false
   */
  lintOnStart: boolean;
  /**
   * Run ESLint when Vitest runs Vite (`process.env.VITEST`). A plain `vite --mode test` command does not trigger this option. See [Configuring Vitest](https://vitest.dev/guide/#configuring-vitest).
   *
   * 在 Vitest 运行 Vite（`process.env.VITEST`）时运行 ESLint。普通 `vite --mode test` 不会触发此选项。见[配置 Vitest](https://cn.vitest.dev/guide/)。
   *
   * @default false
   */
  test: boolean;
}
export type ESLintPluginUserOptions = Partial<ESLintPluginOptions>;

/**
 * Options owned by the plugin after defaults are applied. `cache` stays out
 * because it is an ESLint constructor option.
 */
export type PluginOptions = Omit<
  ESLintPluginOptions,
  keyof ESLint.ESLint.Options
>;

/**
 * Normalized options: plugin behaviour and ESLint constructor options are kept
 * apart so no plugin key can leak into the ESLint constructor.
 */
export interface ResolvedOptions {
  eslint: ESLint.ESLint.Options;
  plugin: PluginOptions;
}

export type SeverityOptions = Pick<
  PluginOptions,
  "emitError" | "emitErrorAsWarning" | "emitWarning" | "emitWarningAsError"
>;

/**
 * Styling and behaviour options for the custom overlay.
 *
 * 自定义遮罩层的样式和行为配置。
 */
export interface CustomOverlayOptions {
  /**
   * Whether the panel starts open.
   * - `true`: always open.
   * - `false`: always collapsed.
   * - `"error"`: open only when there is at least one error.
   *
   * 面板是否默认展开。
   * - `true`：始终展开。
   * - `false`：始终折叠。
   * - `"error"`：至少有一个错误时才展开。
   *
   * @default "error"
   */
  initialIsOpen?: boolean | "error";
  /**
   * Corner of the viewport that holds the badge and panel.
   *
   * 徽标和面板放在视口的哪个角。
   *
   * @default "br"
   */
  position?: "tl" | "tr" | "bl" | "br";
  /**
   * Override the overlay's CSS variables. Keys are the predefined variable names, values are CSS values.
   *
   * 覆盖遮罩层的 CSS 变量。键是预定义的变量名，值是 CSS 值。
   */
  theme?: Partial<Record<ThemeKey, string>>;
  /**
   * The overlay's z-index. Configurable because design systems sometimes sit on high layers.
   *
   * 遮罩层的 z-index。设计系统有时会占用很高的层级，所以开放这个选项。
   *
   * @default 99998
   */
  zIndex?: number;
}

/**
 * Predefined CSS variable keys available to `CustomOverlayOptions.theme`.
 *
 * `CustomOverlayOptions.theme` 可用的预定义 CSS 变量键。
 */
export type ThemeKey =
  | "--vite-plugin-eslint2-bg"
  | "--vite-plugin-eslint2-panel-bg"
  | "--vite-plugin-eslint2-error"
  | "--vite-plugin-eslint2-warning"
  | "--vite-plugin-eslint2-text"
  | "--vite-plugin-eslint2-font-mono"
  | "--vite-plugin-eslint2-radius";

/**
 * Structured payload pushed from the server to the custom overlay runtime.
 * Deliberately separate from ESLint's `LintResult` so it stays stable across ESLint versions.
 *
 * 从服务端推给自定义遮罩层运行时的结构化数据。故意不沿用 ESLint 的 `LintResult`，这样换 ESLint 版本也不用改。
 */
export interface OverlayPayload {
  results: Array<{
    filePath: string;
    messages: Array<{
      line: number;
      column: number;
      severity: "error" | "warning";
      ruleId: string | null;
      message: string;
    }>;
  }>;
}

export type WorkerRequest =
  | { type: "flush" }
  | { type: "reset" }
  | { type: "invalidate"; id: string }
  | { type: "lint"; id: string }
  | { type: "remove"; id: string };

export type WorkerResponse =
  | { type: "error"; error: SerializedError }
  | { type: "flushed" }
  | { type: "overlay-payload"; payload: OverlayPayload | undefined };

export type ESLintInstance = ESLint.ESLint;
export type ESLintConstructorOptions = ESLint.ESLint.Options;
export type ESLintFormatter = ESLint.ESLint.Formatter;
export type ESLintOutputFixes = typeof ESLint.ESLint.outputFixes;
export type ESLintLintResult = ESLint.ESLint.LintResult;
export type ESLintLintResults = ESLintLintResult[];

export type TextType = "error" | "warning" | "plugin";
