# HypeDrop Desktop — AI Engineering & Architecture Rules

Read `AGENTS.md` and `docs/agent-workflow.md` first. If this file says something different, they win.

## 1. Critical Execution & Verification Rules
- **Do not launch Electron, Playwright, or a browser** to test UI or play audio on your own. The only exceptions are `npm run test:app` and `npm run test:media` on Windows, for the changes listed in `AGENTS.md`.
- **Verification:** Run `npm test`, `npm run typecheck` and `npm run build` after renderer changes, as `AGENTS.md` requires.
- **Versioning:** Do NOT modify `package.json` `"version"` unless explicitly instructed.
- **No Blind Repo Scans:** Do NOT run repo-wide file searches or read unrelated files. Read only the exact target files referenced in the task.

## 2. Repository Map (`C:\hypedrop-desktop`)
- `src/main/index.ts` — Electron main process, window lifecycle, `electron-updater` startup splash/updater, FFmpeg clip remuxing/recording, global hotkeys, and IPC handlers.
- `src/main/splash.html` — Frameless startup splash & auto-updater progress UI (`440x180` -> `760x480`).
- `src/main/discordRpc.ts` — Local IPC Discord Rich Presence (`SET_ACTIVITY` over `discord-ipc-0`).
- `src/preload/index.ts` — Context-bridged `window.electronAPI` IPC surface.
- `src/renderer/src/App.tsx` — Main React workspace (`max-w-[1360px] mx-auto`), Globe landing feed, Live Studio, WebRTC streaming, and Settings.
- `src/renderer/src/components/`:
  - `BroadcastDock.tsx` — HypeDrop Studio bottom dock bar & collapsible `PreFlightChecklist`.
  - `StudioModals.tsx` — `GuestStreamWelcome` (streaming-only login gate) & `PreLiveLawsModal`.
  - `WatchPartyTheater.tsx` — Watch2Gether 2-mode stage (synced URL player + live screen/browser share + shared queue).
  - `QuestsShop.tsx` — Daily/weekly/sponsored quests + `HypePoints` Rewards Shop.
  - `AudioSettingsPanel.tsx` — Per-source mixer, mic test/meter, noise gate, Push-to-Talk, mono input.
  - `RecordingQualityPanel.tsx` — Quality presets (`Low`, `Standard`, `High`, `Custom`), GPU/codec selector.
  - `HypeLoader.tsx` — Dual-orb cyan/coral-gold loading spinner.
- `src/renderer/src/data/releaseNotes.ts` — In-app changelog data.
- `src/renderer/src/lib/quests.ts` & `recordingSettings.ts` — Supabase quest helpers & persisted audio/video settings.
- `build/installer.nsh` & `build/installer-ui.html` — NSIS Windows installer hooks & custom setup wizard UI.

## 3. Modularity & Token-Saving Rules
- **Keep `App.tsx` from growing:** Place all new UI panels, modals, and complex hooks into dedicated files under `src/renderer/src/components/` or `src/renderer/src/hooks/` (target < 350 lines per file).
- **Targeted Edits:** When modifying `App.tsx` or `src/main/index.ts`, make surgical edits rather than rewriting entire files.

## 4. Product & Backend Contracts
- **Backend:** Shared Supabase project with `https://pages.dev` (`public.live_streams`, `public.live_chat`, `public.follows`, `public.clips`, `public.profiles`, `public.quests`, `public.user_quests`, `public.rewards_catalog`, `public.user_rewards`).
- **Effective PRO:** A user is `isPro` if `profile.is_pro === true` **OR** `new Date(profile.pro_expires_at) > new Date()`.
- **Active Broadcast Safety:** Never force-quit for auto-updates, tear down active `MediaRecorder`/`RTCPeerConnection` tracks during audio/aspect-ratio changes, or expose private/password-protected stream URLs via Discord RPC.
- **No Watermarks:** Do NOT add video watermarks to clip exports or UI toggle
