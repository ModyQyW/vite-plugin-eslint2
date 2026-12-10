---
description: Install vite-plugin-eslint2, check the Node.js floor, and add the plugin to vite.config.ts.
---

# Getting Started

## Overview

`vite-plugin-eslint2` runs ESLint inside Vite. It supports Vite v8 and ESLint v10.

The plugin needs Node.js `^20.19.0 || >=22.12.0`, the same range as Vite 8. ESLint v10 needs Node.js `^20.19.0 || ^22.13.0 || >=24`. Node.js latest LTS is always recommended.

> For Nuxt projects, use [@nuxt/eslint](https://github.com/nuxt/eslint).

> You may also want the [Vite Stylelint plugin](https://github.com/ModyQyW/vite-plugin-stylelint).

## Install

```sh
npm install vite-plugin-eslint2 -D
```

`vite-plugin-eslint2` does not install or configure ESLint for you.

```sh
npm install eslint@^10 -D
```

## Usage

```typescript
// vite.config.ts
import { defineConfig } from "vite";
import eslint from "vite-plugin-eslint2";

export default defineConfig({
  plugins: [eslint()],
});
```

## Acknowledge

Initially forked from [gxmari007/vite-plugin-eslint](https://github.com/gxmari007/vite-plugin-eslint).

## Contributors

This project was created by [ModyQyW](https://github.com/ModyQyW).

Thanks to [all contributors](https://github.com/ModyQyW/vite-plugin-eslint2/graphs/contributors) for their contributions!

## Sponsors

If this package is helpful to you, please consider [sponsoring](https://github.com/ModyQyW/sponsors). It keeps the project developed and maintained.

<p align="center">
  <a
    href="https://cdn.jsdelivr.net/gh/ModyQyW/sponsors/sponsorkit/sponsors.svg"
  >
    <img
      src="https://cdn.jsdelivr.net/gh/ModyQyW/sponsors/sponsorkit/sponsors.svg"
    >
  </a>
</p>
