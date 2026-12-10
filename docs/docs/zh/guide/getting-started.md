---
description: 安装 vite-plugin-eslint2，确认 Node.js 下限，再把插件加到 vite.config.ts 里。
---

# 起步

## 总览

`vite-plugin-eslint2` 在 Vite 里跑 ESLint。支持 Vite v8 和 ESLint v10。

插件本身要求 Node.js `^20.19.0 || >=22.12.0`，与 Vite 8 相同。ESLint v10 要求 Node.js `^20.19.0 || ^22.13.0 || >=24`。建议总是使用 Node.js 最新 LTS 版本。

> Nuxt 项目请用 [@nuxt/eslint](https://github.com/nuxt/eslint)。

> 你可能还需要 [Vite Stylelint 插件](https://github.com/ModyQyW/vite-plugin-stylelint)。

## 安装

```sh
npm install vite-plugin-eslint2 -D
```

`vite-plugin-eslint2` 不会替你安装和配置 ESLint。

```sh
npm install eslint@^10 -D
```

## 使用

```typescript
// vite.config.ts
import { defineConfig } from "vite";
import eslint from "vite-plugin-eslint2";

export default defineConfig({
  plugins: [eslint()],
});
```

## 致谢

最初从 [gxmari007/vite-plugin-eslint](https://github.com/gxmari007/vite-plugin-eslint) 分叉出来。

## 贡献者们

该项目由 [ModyQyW](https://github.com/ModyQyW) 创建。

感谢 [所有贡献者](https://github.com/ModyQyW/vite-plugin-eslint2/graphs/contributors) 的付出！

## 赞助

如果这个包对你有所帮助，请考虑 [赞助](https://github.com/ModyQyW/sponsors) 支持，这能让项目持续开发和维护。

<p align="center">
  <a
    href="https://cdn.jsdelivr.net/gh/ModyQyW/sponsors/sponsorkit/sponsors.svg"
  >
    <img
      src="https://cdn.jsdelivr.net/gh/ModyQyW/sponsors/sponsorkit/sponsors.svg"
    >
  </a>
</p>
