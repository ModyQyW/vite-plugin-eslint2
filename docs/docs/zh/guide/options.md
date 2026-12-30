# 选项配置

你可以给插件传 ESLint [Node.js API 构造器选项](https://eslint.org/docs/latest/integrate/nodejs-api#-new-eslintoptions)，也可以传插件额外加的选项。

下面每个选项都注明引入的版本，以及之后改变默认值或含义的版本。3.2.0 之前的版本以 `@modyqyw/vite-plugin-eslint` 发布，改名后版本号继续沿用。

## 构造器选项

常用的几个列在下面，完整列表见上面的链接。

### `fix`

- 类型：`boolean`
- 默认值：`false`
- 引入：v1.0.0

自动修复问题。修复会在过滤结果之后写入，因此不会改写被排除的文件。打开 `lintOnStart` 时，扫描会在 transform 开始前写入修复。

### `cache`

- 类型：`boolean`
- ESLint 默认值：`false`
- 插件默认值：`true`
- 引入：v1.0.0

是否启用 ESLint 的缓存。ESLint 默认关闭，插件默认打开，为了快一些。

### `cacheLocation`

- 类型：`string`
- 默认值：`.eslintcache`
- 引入：v1.0.0
- 变化：v3.0.0，默认值改为 `.eslintcache`。更早的版本把缓存放在 Vite 的缓存目录里。

缓存文件的位置。

## 额外选项

下面是插件自己加的选项。

### `test`

- 类型：`boolean`
- 默认值：`false`
- 引入：v4.1.0

在 Vitest 运行 Vite（`process.env.VITEST`）时运行 ESLint。普通 `vite --mode test` 不会触发此选项。见[配置 Vitest](https://cn.vitest.dev/guide/)。

### `dev`

- 类型：`boolean`
- 默认值：`true`
- 引入：v2.1.0

是否在 `serve` 命令下运行 ESLint。见[命令行界面](https://cn.vitejs.dev/guide/#command-line-interface)。

### `build`

- 类型：`boolean`
- 默认值：`false`
- 引入：v2.1.0
- 变化：v3.0.0，默认值改为 `false`。

是否在 `build` 命令下运行 ESLint。见[命令行界面](https://cn.vitejs.dev/guide/#command-line-interface)。

### `include`

- 类型：`string | string[]`
- 默认值：`['src/**/*.{js,jsx,ts,tsx,vue,svelte}']`
- 引入：v1.0.0
- 变化：v2.0.0，只接受字符串，不再接受正则表达式。默认值改为 `src` 下的模式。
- 变化：v6.0.0，相对模式按 Vite root 解析。更早的版本按工作目录解析。

要校验的文件。除非 `include` 和 `exclude` 的范围有重合，一般不用改。

模式按 Vite 的 root 解析。ESLint 的 `cwd` 默认就是这个 root，除非你自己设了 `cwd`。

这个值怎么用，取决于哪个钩子在跑：

- 插件用 [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7) 筛选模块。
- 全项目扫描把按 Vite root 解析的模式交给 ESLint 的 [lintFiles](https://eslint.org/docs/latest/integrate/nodejs-api#-eslintlintfilespatterns)，因此模式也必须兼容你使用的 ESLint 版本。
- 无论哪种模式，插件都会在上报或写入修复前过滤结果。

不要在模式开头使用 `!`。`include` 不支持否定模式。要排除文件，请写进 `exclude`。

空字符串会被忽略。如果最后没有任何模式，插件不校验任何文件，即使打开了 `lintOnStart` 或关掉了 `lintDirtyOnly`。

### `exclude`

- 类型：`string | string[]`
- 默认值：`['**/node_modules/**']`
- 引入：v1.0.0
- 变化：v2.0.0，只接受字符串，不再接受正则表达式。默认值改为 `['node_modules', 'virtual:']`。
- 变化：v6.0.0，相对模式按 Vite root 解析。更早的版本按工作目录解析。
- 变化：v6.0.1，默认值改为 `['**/node_modules/**']`，会排除嵌套的 `node_modules` 目录。

不要校验的文件。除非 `include` 和 `exclude` 的范围有重合，一般不用改。

虚拟模块一律忽略，这里不用管。

模式按 Vite 的 root 解析。

模式使用 [Picomatch 4](https://github.com/micromatch/picomatch/tree/4.0.7) 语法。

模式匹配完整路径。要排除目录，请写 `dist/**`；只写目录名 `dist` 只匹配这个路径本身。

打开 `lintOnStart` 或关掉 `lintDirtyOnly` 后，这个值不会传给 ESLint，把模式写进 `include` 里。它照样决定哪些结果会上报、会被修复。

### `eslintPath`

- 类型：`string`
- 默认值：`"eslint"`
- 引入：v1.1.0

用哪个 ESLint 校验。底层在 Node.js 中通过[动态导入](https://javascript.info/modules-dynamic-imports)加载。

指向另一个导出同样 API 的模块，就能用包装过的 ESLint 校验。该模块要导出 `ESLint` 或 `loadESLint`。

裸包名和 `file:` URL 原样使用。相对路径和绝对路径按 Vite 的 root 解析。

### `formatter`

- 类型：`string`
- 默认值：`"stylish"`
- 引入：v1.0.0

格式化器的名称或路径，用来[加载格式化器](https://eslint.org/docs/latest/integrate/nodejs-api#-eslintloadformatternameorpath)，把校验结果转成人类或机器能读的字符串。

### `lintInWorker`

- 类型：`boolean`
- 默认值：`false`
- 引入：v3.1.0

在 [worker](https://nodejs.org/api/worker_threads.html#portpostmessagevalue-transferlist) 里校验。

这样 Vite 构建更快，代价是没有 Vite 原生错误遮罩（需要浏览器遮罩可开启 `customOverlay: true`），终端里报错时构建也不会停。

插件会把选项克隆到 worker 中。如果选项包含不可克隆的值（例如 `overrideConfig` 中的函数），插件会抛出包含受阻键名的错误。

短时间内到达的并发 transform ID 会合并成一次 `lintFiles` 调用。插件最多等待 worker 完成任务 120 秒（`build`）或 10 秒（`serve`）。超时后，插件停止 worker 并输出可能缺失结果的警告。watch 模式下，worker 在多次重建间保持存活，在 watcher 关闭时停止。

[@nabla/vite-plugin-eslint](https://github.com/nabla/vite-plugin-eslint) 和 [vite-plugin-checker](https://github.com/fi3ework/vite-plugin-checker) 是同样的思路。前者只能在 worker 里校验。后者能把错误和警告显示在浏览器里。

### `customOverlay`

- 类型：`false | true | CustomOverlayOptions`
- 默认值：`false`
- 引入：v5.3.0

用插件自己的遮罩层代替 Vite 原生错误遮罩。

原生遮罩把 ESLint 带 ANSI 颜色的 `stylish` 输出原样贴上去。浏览器里颜色没了，或者直接露出转义字符。

自定义遮罩渲染结构化结果。它还能配合 `lintInWorker` 使用，原生遮罩做不到。

- `false`：保留 Vite 原生遮罩。worker 模式下没有遮罩。
- `true`：自定义遮罩，默认样式。
- `{...}`：自定义遮罩，样式按你传的来。

只在 `serve` 下生效。`build` 模式里仍然是原生 `context.error` 的阻塞行为。

没有 DOM 入口的环境（小程序、SSR、无头测试）不会加载运行时，也就没有遮罩层。

如果服务端返回了 HTML 入口，但运行时在宽限期内没有 ping，插件会警告一次，然后只往终端输出。

面板跟随当前结果。文件不再报告问题后，面板会移除该文件。文件被删除后，面板也会移除它。结果更新时保留面板的滚动位置。

运行时依赖 Vite WebSocket。如果 `server.hmr` 或 `server.ws` 为 `false`，插件输出一次警告，改用 Vite 原生遮罩或终端输出。

```js
eslint({
  customOverlay: true,
});
// 或带样式
eslint({
  customOverlay: {
    position: "tl",
    initialIsOpen: true,
    zIndex: 99999,
    theme: {
      "--vite-plugin-eslint2-bg": "#1a1a2e",
      "--vite-plugin-eslint2-panel-bg": "#16213e",
      "--vite-plugin-eslint2-error": "#ff6b6b",
    },
  },
});
```

#### `customOverlay.position`

- 类型：`"tl" | "tr" | "bl" | "br"`
- 默认值：`"br"`
- 引入：v5.3.0

徽标和面板放在视口的哪个角。

#### `customOverlay.initialIsOpen`

- 类型：`boolean | "error"`
- 默认值：`"error"`
- 引入：v5.3.0

面板是否默认展开。`"error"` 表示至少有一个错误时才展开。

#### `customOverlay.zIndex`

- 类型：`number`
- 默认值：`99998`
- 引入：v5.3.0

遮罩层的 z-index。设计系统有时会占用很高的层级，所以开放这个选项。

#### `customOverlay.theme`

- 类型：`Partial<Record<ThemeKey, string>>`
- 引入：v5.3.0

覆盖遮罩层的 CSS 变量，键名是固定的：

- `--vite-plugin-eslint2-bg`
- `--vite-plugin-eslint2-panel-bg`
- `--vite-plugin-eslint2-error`
- `--vite-plugin-eslint2-warning`
- `--vite-plugin-eslint2-text`
- `--vite-plugin-eslint2-font-mono`
- `--vite-plugin-eslint2-radius`

### `lintOnStart`

- 类型：`boolean`
- 默认值：`false`
- 引入：v2.0.0

在 `buildStart` 里按 `include` 校验一遍，早点发现问题。`serve` 和 `build` 下都会运行。

后续 transform 会复用这次扫描的结果，直到文件变化，所以每个问题只输出一次。打开 `fix: true` 时，缓存的是修复后的结果。

在 `serve` 下，插件记录校验错误并继续启动开发服务器。在 `build` 下，校验错误会中断构建。

没有缓存又没开 `lintInWorker` 时，Vite 第一次启动会明显变慢。

### `lintDirtyOnly`

- 类型：`boolean`
- 默认值：`true`
- 引入：v4.0.0

`buildStart` 之外，只校验改过、且没有被 `exclude` 匹配到的文件。

关掉后，每次构建只扫描一次全项目。开发模式下，匹配的文件变化后，第一次匹配的 transform 会重新扫描。匹配 `exclude` 的结果会在应用修复前丢弃。

并发 transform 会合并成一次 `lintFiles` 调用。打开 `lintOnStart` 时，全量扫描的结果会一直复用，直到文件变化。

### `emitError`

- 类型：`boolean`
- 默认值：`true`
- 引入：v1.1.0

输出错误。

### `emitErrorAsWarning`

- 类型：`boolean`
- 默认值：`false`
- 引入：v1.2.0

把错误当警告输出。写原型的时候有用。只翻转输出通道，格式化器仍打印原始级别。同时打开 `emitWarningAsError` 时，被提升的警告仍会让输出通道按错误处理。

### `emitWarning`

- 类型：`boolean`
- 默认值：`true`
- 引入：v1.1.0

输出警告。

### `emitWarningAsError`

- 类型：`boolean`
- 默认值：`false`
- 引入：v1.2.0

把警告当错误输出。只翻转输出通道，格式化器仍打印原始级别。同时打开 `emitErrorAsWarning` 时，没有被翻转的错误仍会让输出通道按错误处理。
