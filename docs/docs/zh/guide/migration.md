# 迁移

本页包含两个来源包。先在 `package.json` 里找到你用的包，然后只读对应的章节。

| `package.json` 里的包         | 与 `vite-plugin-eslint2` 的关系                  | 章节                                                                      |
| ----------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------- |
| `vite-plugin-eslint`          | 另一个项目。`vite-plugin-eslint2` 从它分叉而来。 | [从 vite-plugin-eslint 迁移](#从-vite-plugin-eslint-迁移)                 |
| `@modyqyw/vite-plugin-eslint` | 本项目的旧名称，最后一个版本是 v3.1.6。          | [从 @modyqyw/vite-plugin-eslint 迁移](#从-modyqywvite-plugin-eslint-迁移) |

两个章节都迁移到当前的 `vite-plugin-eslint2`。它要求 Vite 8、ESLint 10 和 Node.js `^20.19.0 || >=22.12.0`，并且只提供 ESM。各版本的范围见[版本兼容](./compatibility)。

## 从 vite-plugin-eslint 迁移

[gxmari007/vite-plugin-eslint](https://github.com/gxmari007/vite-plugin-eslint) 从 v1.8.1（2022 年 8 月）之后没有再发布。它的选项和行为与 `vite-plugin-eslint2` 有多处不同。

### 1. 升级宿主工具

先升级 Node.js、Vite 和 ESLint。`vite-plugin-eslint` 1.8.1 声明的是 `vite >=2` 和 `eslint >=7`，不会拦住你，但 `vite-plugin-eslint2` 在 Vite 7 或 ESLint 9 下无法加载。

ESLint 10 只读取 flat config（`eslint.config.js`）。继续之前，先把 `.eslintrc*` 文件迁移到 flat config。见 ESLint 的[迁移指南](https://eslint.org/docs/latest/use/configure/migration-guide)。

### 2. 替换包

```sh
npm uninstall vite-plugin-eslint
npm install vite-plugin-eslint2 -D
```

```diff
- import eslint from 'vite-plugin-eslint'
+ import eslint from 'vite-plugin-eslint2'
```

不要安装 `@types/eslint`。ESLint 10 自带类型声明。

### 3. 替换去掉的选项

| `vite-plugin-eslint` | `vite-plugin-eslint2`                                               |
| -------------------- | ------------------------------------------------------------------- |
| `failOnError`        | 错误默认会中止构建。要让构建继续，设置 `emitErrorAsWarning: true`。 |
| `failOnWarning`      | 警告默认不会中止构建。要中止构建，设置 `emitWarningAsError: true`。 |

### 4. 修改函数形式的 `formatter`

`formatter` 只接受字符串：格式化器的名称，或格式化器模块的路径。把格式化函数放进单独的模块，然后传入它的路径。

### 5. 确认变化的默认值

| 选项            | `vite-plugin-eslint`                                                        | `vite-plugin-eslint2`                     |
| --------------- | --------------------------------------------------------------------------- | ----------------------------------------- |
| `cache`         | ESLint 的默认值 `false`                                                     | `true`                                    |
| `cacheLocation` | Vite `cacheDir` 里的 `.eslintcache`                                         | ESLint `cwd` 里的 `.eslintcache`          |
| `include`       | `['**/*.js', '**/*.jsx', '**/*.ts', '**/*.tsx', '**/*.vue', '**/*.svelte']` | `['src/**/*.{js,jsx,ts,tsx,vue,svelte}']` |
| `exclude`       | `['**/node_modules/**']`                                                    | `['node_modules', 'virtual:']`            |

源码不在 `src` 里时，设置 `include`。把 `.eslintcache` 加进 `.gitignore`。

### 6. 确认插件运行的时机

`vite-plugin-eslint` 在每个命令里都运行。`vite-plugin-eslint2` 只在你打开的命令里运行：

| 命令         | `vite-plugin-eslint` | `vite-plugin-eslint2`                |
| ------------ | -------------------- | ------------------------------------ |
| `vite dev`   | 运行                 | 运行。选项 `dev`，默认 `true`。      |
| `vite build` | 运行                 | 不运行。选项 `build`，默认 `false`。 |
| Vitest       | 运行                 | 不运行。选项 `test`，默认 `false`。  |

要像 `vite-plugin-eslint` 一样在 `vite build` 时校验，设置 `build: true`。

`vite-plugin-eslint2` 还会跳过虚拟模块：以 `virtual:` 或 `\0` 开头的 ID，以及不含 `/` 的 ID。删掉你为它们加的模式。

### 7. 了解新增选项

下面的选项在 `vite-plugin-eslint` 里没有。它们的默认值保持简单行为，你可以以后再加。每个选项的说明见[选项配置](./options)。

`test`、`dev`、`build`、`lintInWorker`、`lintDirtyOnly`、`emitErrorAsWarning`、`emitWarningAsError`、`customOverlay`。

## 从 @modyqyw/vite-plugin-eslint 迁移

`@modyqyw/vite-plugin-eslint` 是本项目的旧名称，这个名称下的最后一个版本是 v3.1.6。下一个版本 v3.2.0 开始使用新名称，版本号继续沿用。改名时选项和默认值都没有变化。

### 1. 升级宿主工具

| 工具   | `@modyqyw/vite-plugin-eslint` 3.1.6 | `vite-plugin-eslint2` 6.x |
| ------ | ----------------------------------- | ------------------------- |
| Vite   | `^2` 到 `^4`                        | `^8`                      |
| ESLint | `^7` 到 `^8`                        | `^10`                     |
| Node   | `>=14.18`                           | `^20.19.0 \|\| >=22.12.0` |

ESLint 10 只读取 flat config（`eslint.config.js`）。继续之前，先把 `.eslintrc*` 文件迁移到 flat config。见 ESLint 的[迁移指南](https://eslint.org/docs/latest/use/configure/migration-guide)。

### 2. 替换包

```sh
npm uninstall @modyqyw/vite-plugin-eslint @types/eslint
npm install vite-plugin-eslint2 -D
```

```diff
- import eslint from '@modyqyw/vite-plugin-eslint'
+ import eslint from 'vite-plugin-eslint2'
```

ESLint 10 自带类型声明，不再需要 `@types/eslint`。

### 3. 按大版本步骤操作

原有选项仍然可用，但 3.x 之后的大版本改了一些行为。按[升级](./upgrade)页面完成 4.0、5.0 和 6.0 的步骤。6.0 的步骤包含只提供 ESM 和新的模式解析方式。

### 4. 了解新增选项

下面的选项在 v3.1.6 之后加入。除 `test` 外，它们的默认值都保持 v3.1.6 的行为。

| 选项            | 引入   | 默认值  | 说明                                                                                                 |
| --------------- | ------ | ------- | ---------------------------------------------------------------------------------------------------- |
| `lintDirtyOnly` | v4.0.0 | `true`  | `buildStart` 之外只校验改过的文件，与 v3.1.6 相同。                                                  |
| `test`          | v4.1.0 | `false` | v3.1.6 在 Vitest 里会运行，因为 Vitest 用 `serve` 命令启动 Vite。要保留这一行为，设置 `test: true`。 |
| `customOverlay` | v5.3.0 | `false` | 在浏览器里显示校验结果的遮罩层。                                                                     |

## 迁移之后

```ts
// vite.config.ts
import { defineConfig } from "vite";
import eslint from "vite-plugin-eslint2";

export default defineConfig({
  plugins: [eslint()],
});
```

日常开发可以从这个配置开始：

```ts
export default defineConfig({
  plugins: [
    eslint({
      fix: true,
      lintInWorker: true,
      lintOnStart: true,
    }),
  ],
});
```
