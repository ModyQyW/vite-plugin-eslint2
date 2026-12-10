---
pageType: home
title: vite-plugin-eslint2
titleSuffix: ESLint for Vite (Vite 8, ESLint 10)
description: vite-plugin-eslint2 runs ESLint inside Vite with a browser overlay, worker linting and auto-fix. Works with Vite 8 and ESLint 10.

hero:
  name: vite-plugin-eslint2
  text: ESLint plugin for Vite
  tagline: Integrate ESLint into Vite in minutes! 🚀
  actions:
    - theme: brand
      text: Get Started →
      link: /guide/getting-started
    - theme: alt
      text: Why & Why not?
      link: /guide/why
    - theme: alt
      text: View on GitHub
      link: https://github.com/ModyQyW/vite-plugin-eslint2
    - theme: alt
      text: "Ask AI 🤖"
      link: https://deepwiki.com/ModyQyW/vite-plugin-eslint2
  image:
    src: /vite-plugin-eslint2.svg
    alt: vite-plugin-eslint2

features:
  - title: Vite 8, ESLint 10
    icon: 🚀
    details: The plugin needs the same Node.js range as Vite 8. ESLint 10 needs Node.js ^20.19.0 || ^22.13.0 || >=24. Node.js latest LTS is always recommended.
    link: /guide/getting-started
  - title: Lint off the main thread
    icon: 🧵
    details: Turn on lintInWorker and ESLint runs in a worker, so the dev server keeps responding and results print to the console.
    link: /guide/options
  - title: An overlay you can read
    icon: 🎨
    details: customOverlay renders errors and warnings in a Shadow DOM panel instead of pasting ANSI-colored terminal output into Vite's native overlay.
    link: /guide/options
---
