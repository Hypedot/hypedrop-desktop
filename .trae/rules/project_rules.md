# Project Rules — Hypedot / hypedrop-desktop

Read `AGENTS.md` and `docs/agent-workflow.md` first. If this file says something different, they win.

## Project Stack
- Electron + Vite + React + TypeScript desktop application.
- Product: Hypedot / hypedrop-desktop.

## Strict Branding
- Keep all product names, titles, modals, release notes, and UI copy strictly branded as **HypeDrop Studio** and **HypeDrop LIVE**.
- Never introduce third-party or legacy names.

## Architecture Map
- Main process entry & window setup: `src/main/index.ts`
  - Borderless fullscreen via `frame: false` + `screen.getPrimaryDisplay().workAreaSize` + `maximize()`.
- Main process IPC handlers: `src/main/` and `src/main/ipc/`
  - `auth.ts`, `obs.ts`, `recorder.ts`, `settings.ts`, `system.ts`, `updater.ts`, `mediaLibraryIpc.ts`, `clipUtilsIpc.ts`.
- Renderer shell & state: `src/renderer/src/App.tsx`
  - Centered layout using `w-full max-w-[1520px] mx-auto`.
- Renderer views & modals:
  - `src/renderer/src/views/HubViews.tsx`
  - `src/renderer/src/views/LiveStudioView.tsx`
  - `src/renderer/src/views/SettingsView.tsx`
  - `src/renderer/src/components/AppModals.tsx`

## Build & Git Discipline
- After renderer changes, run `npm test`, `npm run typecheck` and `npm run build`, as `AGENTS.md` requires, before reporting completion.
- Never commit build outputs (`dist/`, `out/`, `release/`) or `.env` files.
