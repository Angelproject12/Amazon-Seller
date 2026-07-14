---
name: Vanilla JS app inside a react-vite artifact
description: How to satisfy a "no React/Vue/Angular, plain HTML/CSS/JS only" requirement when the only web artifact type available is react-vite.
---

The workspace's `createArtifact` only offers `react-vite` (plus expo/openscad/slides/video-js) for web apps — there is no plain-static-site artifact type. When a user explicitly requires plain HTML/CSS/vanilla JS with no frontend framework:

- Still create a `react-vite` artifact (it provides the workflow, port binding, `BASE_PATH`/`PORT` wiring, and proxy routing).
- Delete the scaffold's React entry files (`src/App.tsx`, `src/main.tsx`, `src/components`, `src/hooks`, `src/lib`, `src/pages`, `src/index.css`) and do not import React anywhere.
- Rewrite `index.html` to load `<script type="module" src="/src/script.js">` directly instead of a React entry point, and link a plain CSS file.
- Vite still processes plain `.js`/`.css` as ES modules (supports `import.meta.env.BASE_URL`, etc.) even with zero React usage — it works fine purely as a bundler/dev server.
- Leave `vite.config.ts`'s `react()`/`tailwindcss()` plugins in place; they're inert if unused and not worth the risk of editing.
- Static JSON data files (e.g. reference/lookup tables) belong in `public/<name>.json` so they're served as-is and fetchable at `${import.meta.env.BASE_URL}<name>.json`.

**Why:** Users sometimes have real constraints (embed elsewhere, avoid framework overhead, match an existing plain-JS codebase) that conflict with the platform's artifact type list. This approach honors the constraint in the actual delivered code while still using the environment's routing/workflow infrastructure.
