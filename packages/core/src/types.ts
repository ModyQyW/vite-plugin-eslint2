import type { CreateFilter } from "@rollup/pluginutils";
import type * as ESLint from "eslint";

export type FilterPattern = string | string[];
export type Filter = ReturnType<CreateFilter>;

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
   * The panel follows the current results. A file that no longer reports a problem leaves the panel. A deleted file also leaves the panel.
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
   * 面板跟随当前结果。文件不再报告问题后，面板会移除该文件。文件被删除后，面板也会移除它。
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
   * Report errors as warnings. Handy while prototyping.
   *
   * 把错误当警告输出。写原型的时候有用。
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
   * Report warnings as errors.
   *
   * 把警告当错误输出。
   *
   * @default false
   */
  emitWarningAsError: boolean;
  /**
   * Which ESLint to lint with. Loaded through [dynamic import](https://javascript.info/modules-dynamic-imports), so read [server.fs](https://vite.dev/config/server-options#server-fs-allow) first.
   *
   * For the flat config system in ESLint v8, set this to `'eslint/use-at-your-own-risk'`. Put a flat config file in the project root. If your config lives elsewhere, set the `ESLINT_USE_FLAT_CONFIG` environment variable to true. Pass `overrideConfigFile` as well.
   *
   * See [Flat config rollout plans](https://eslint.org/blog/2023/10/flat-config-rollout-plans/) and [Configuration Files (New)](https://eslint.org/docs/latest/use/configure/configuration-files-new).
   *
   * ESLint v10.0.0 and newer only read flat config and no longer provide `'eslint/use-at-your-own-risk'`.
   *
   * 用哪个 ESLint 校验。底层是[动态导入](https://javascript.info/modules-dynamic-imports)，请先看 [server.fs](https://cn.vitejs.dev/config/server-options#server-fs-allow)。
   *
   * 想在 ESLint v8 里用平面配置，把它设成 `'eslint/use-at-your-own-risk'`。在项目根目录放一个平面配置文件。配置文件在别处的话，把 `ESLINT_USE_FLAT_CONFIG` 环境变量设成 true。还要传 `overrideConfigFile`。
   *
   * 见 [Flat config rollout plans](https://eslint.org/blog/2023/10/flat-config-rollout-plans/) 和 [Configuration Files (New)](https://eslint.org/docs/latest/use/configure/configuration-files-new)。
   *
   * ESLint v10.0.0 起只认平面配置，不再提供 `'eslint/use-at-your-own-risk'`。
   *
   * @default "eslint"
   */
  eslintPath: string;
  /**
   * The files you do not want linted. You rarely need to change it, unless `include` and `exclude` overlap.
   *
   * Virtual modules are always ignored, so you do not need to list them here.
   *
   * Patterns resolve against `process.cwd()`.
   *
   * Patterns use [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7) syntax.
   *
   * With `lintOnStart` on or `lintDirtyOnly` off, the value is not passed to ESLint; put the patterns into `include` instead. It still decides which results get reported and fixed.
   *
   * 不要校验的文件。除非 `include` 和 `exclude` 的范围有重合，一般不用改。
   *
   * 虚拟模块一律忽略，这里不用管。
   *
   * 模式按 `process.cwd()` 解析。
   *
   * 模式使用 [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7) 语法。
   *
   * 打开 `lintOnStart` 或关掉 `lintDirtyOnly` 后，这个值不会传给 ESLint，把模式写进 `include` 里。它照样决定哪些结果会上报、会被修复。
   */
  exclude: FilterPattern;
  /**
   * Name or path of a formatter, [loaded](https://eslint.org/docs/developer-guide/nodejs-api#-eslintloadformatternameorpath) to turn results into a human- or machine-readable string.
   *
   * 格式化器的名称或路径，用来[加载格式化器](https://eslint.org/docs/developer-guide/nodejs-api#-eslintloadformatternameorpath)，把校验结果转成人类或机器能读的字符串。
   *
   * @default "stylish"
   */
  formatter: string;
  /**
   * The files you want linted. You rarely need to change it, unless `include` and `exclude` overlap.
   *
   * Patterns resolve against `process.cwd()`. ESLint finds its config file and resolves relative patterns from `cwd`, which defaults to `process.cwd()`.
   *
   * How the value is used depends on which hooks run:
   *
   * - The plugin selects modules with [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7).
   * - Full-project scans pass the patterns to ESLint's [lintFiles](https://eslint.org/docs/latest/integrate/nodejs-api#-eslintlintfilespatterns), so the patterns must also work with your ESLint version.
   * - In every mode, the plugin filters results before reporting or writing fixes.
   *
   * Do not start a pattern with `!`. Negated patterns are not supported here; use `exclude`.
   *
   * 要校验的文件。除非 `include` 和 `exclude` 的范围有重合，一般不用改。
   *
   * 模式按 `process.cwd()` 解析。ESLint 从 `cwd` 查找配置文件、解析相对模式，`cwd` 默认就是 `process.cwd()`。
   *
   * 这个值怎么用，取决于哪个钩子在跑：
   *
   * - 插件用 [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7) 筛选模块。
   * - 全项目扫描把模式交给 ESLint 的 [lintFiles](https://eslint.org/docs/latest/integrate/nodejs-api#-eslintlintfilespatterns)，因此模式也必须兼容你使用的 ESLint 版本。
   * - 无论哪种模式，插件都会在上报或写入修复前过滤结果。
   *
   * 不要在模式开头使用 `!`。这里不支持否定模式，请改用 `exclude`。
   */
  include: FilterPattern;
  /**
   * Outside `buildStart`, lint only the files that changed and are not matched by `exclude`.
   *
   * When off, lint the entire project once per build. In dev, the first matching transform after a matching file changes scans again. Results that match `exclude` are dropped before fixes run.
   *
   * `buildStart` 之外，只校验改过、且没有被 `exclude` 匹配到的文件。
   *
   * 关掉后，每次构建只扫描一次全项目。开发模式下，匹配的文件变化后，第一次匹配的 transform 会重新扫描。匹配 `exclude` 的结果会在应用修复前丢弃。
   *
   * @default true
   */
  lintDirtyOnly: boolean;
  /**
   * Lint in a [worker thread](https://nodejs.org/api/worker_threads.html#portpostmessagevalue-transferlist).
   *
   * Vite builds faster this way. The trade-off: no error overlay, and the build is not stopped even when the terminal shows errors.
   *
   * The build waits for the worker to finish its lint jobs before it stops the worker. The wait is limited to 120 s. After that, the plugin stops the worker and warns that results can be missing.
   *
   * [@nabla/vite-plugin-eslint](https://github.com/nabla/vite-plugin-eslint) and [vite-plugin-checker](https://github.com/fi3ework/vite-plugin-checker) work along the same lines. The former lints in a worker only. The latter shows errors and warnings in the browser.
   *
   * 在 [worker](https://nodejs.org/api/worker_threads.html#portpostmessagevalue-transferlist) 里校验。
   *
   * 这样 Vite 构建更快，代价是没有错误遮罩，终端里报错时构建也不会停。
   *
   * 构建收尾时会等 worker 跑完手头的校验任务再停掉它，最多等 120 秒。超过这个时间，插件会停掉 worker，并警告说可能有结果缺失。
   *
   * [@nabla/vite-plugin-eslint](https://github.com/nabla/vite-plugin-eslint) 和 [vite-plugin-checker](https://github.com/fi3ework/vite-plugin-checker) 是同样的思路。前者只能在 worker 里校验。后者能把错误和警告显示在浏览器里。
   *
   * @default false
   */
  lintInWorker: boolean;
  /**
   * Lint the files matched by `include` once, in `buildStart`, to catch problems early.
   *
   * Without a warm cache and with `lintInWorker` off, this makes the first Vite startup noticeably slower.
   *
   * 在 `buildStart` 里按 `include` 校验一遍，早点发现问题。
   *
   * 没有缓存又没开 `lintInWorker` 时，Vite 第一次启动会明显变慢。
   *
   * @default false
   */
  lintOnStart: boolean;
  /**
   * Run ESLint under `test` mode. See [Command Line Interface](https://vite.dev/guide/#command-line-interface) and [Configuring Vitest](https://vitest.dev/guide/#configuring-vitest).
   *
   * 在 `test` 模式下运行 ESLint。见[命令行界面](https://cn.vitejs.dev/guide/#command-line-interface)和[配置 Vitest](https://cn.vitest.dev/guide/)。
   *
   * @default false
   */
  test: boolean;
}
export type ESLintPluginUserOptions = Partial<ESLintPluginOptions>;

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
  | { type: "invalidate" | "lint" | "remove"; id: string };

export type WorkerResponse =
  | { type: "error"; message: string }
  | { type: "flushed" }
  | { type: "overlay-payload"; payload: OverlayPayload | undefined };

export type ESLintInstance = ESLint.ESLint;
export type ESLintConstructorOptions = ESLint.ESLint.Options;
export type ESLintFormatter = ESLint.ESLint.Formatter;
export type ESLintOutputFixes = typeof ESLint.ESLint.outputFixes;
export type ESLintLintResult = ESLint.ESLint.LintResult;
export type ESLintLintResults = ESLintLintResult[];

export type TextType = "error" | "warning" | "plugin";
