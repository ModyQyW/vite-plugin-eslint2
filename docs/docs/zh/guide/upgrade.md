# 升级

## 升级到 6.0

6.0 是大版本。它去掉 CommonJS 产物，要求 Vite 8 和 ESLint 10，`include` 和 `exclude` 改为按 Vite root 解析。

### 1. 确认版本要求

| 工具   | 版本                      |
| ------ | ------------------------- |
| Node   | `^20.19.0 \|\| >=22.12.0` |
| Vite   | `^8.0.0`                  |
| ESLint | `^10.0.0`                 |

按这个顺序升级：Node、Vite、ESLint、插件。完整表格见[版本兼容](./compatibility)。

```sh
npm install vite-plugin-eslint2@^6 -D
```

### 2. 卸载 `@types/eslint`

ESLint 10 自带类型声明。装着 `@types/eslint` 会遮蔽它自带的类型。

```sh
npm uninstall @types/eslint
```

### 3. 把 `require` 换成 `import`

包不再提供 CommonJS 入口。

- `vite.config.ts` 和 `vite.config.mjs` 不用改。
- CommonJS 配置（`vite.config.cjs`）要改成 `vite.config.mjs`，或者在项目里设置 `"type": "module"`。
- 用 `require("vite-plugin-eslint2")` 加载插件的工具会报 `ERR_REQUIRE_ESM`，要改成 `import`。

### 4. 检查 `include` 和 `exclude`

这两个选项现在按 Vite root 解析。更早的版本按工作目录解析相对模式。

如果某个脚本从别的目录启动 Vite，`src/**/*.ts` 会匹配 `vite.config.ts` 旁边的文件，而不是工作目录旁边的文件。想要新行为就保留模式，否则传绝对模式。

全量扫描会把按 root 解析后的模式传给 `eslint.lintFiles`，所以这些模式也要能被你的 ESLint 配置接受。

### 5. 检查传给 ESLint 的选项

ESLint 10 使用 flat config。`overrideConfig` 接收 flat config 对象，`overrideConfigFile` 接收 flat config 文件。插件原样传递这两个选项。

### 默认值

5.x 到 6.0.0 没有默认值变化。v6.0.1 把 `exclude` 的默认值改为 `['**/node_modules/**']`，会排除嵌套的 `node_modules` 目录；设置 `exclude: ['node_modules', 'virtual:']` 可以保留 6.0.0 的默认值。[选项配置](./options)记录了每个选项及其变化。

## 升级到 5.0

### 去掉 `chokidar`

5.0.0 去掉了 `chokidar` 选项，没有替代项：4.x 里 `chokidar: true` 会为 `include` 里的模式另起一个 watcher，5.x 只用 Vite 自己的钩子校验。

删掉这个选项。如果当时是为了先全量扫一遍，改设 `lintOnStart: true`。

### 确认 Node 版本

5.0.0 要求 `node >=18`。这个下限从 4.3.1 开始，所以只对 4.3.1 之前的版本是新要求，它们接受 `node >=14.18`。

## 升级到 4.0

4.0.0 重写了插件内部实现。选项和默认值与 3.x 相同，另外新增 `lintDirtyOnly`（默认 `true`），保持 3.x 的行为。

3.0.0 到 3.3.0 无需其他操作。包名在 3.2.0 改变；替换旧包名见[迁移](./migration#从-modyqywvite-plugin-eslint-迁移)。
