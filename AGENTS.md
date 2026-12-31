# HypeDrop editing guide

## Renderer ownership

Use the existing module that owns the behavior before editing `App.tsx`.

| File | Owns |
| --- | --- |
| `src/renderer/src/App.tsx` | App lifecycle effects, navigation, view composition and action wiring |
| `src/renderer/src/useAppState.ts` | Shared React state, refs and the typed action contract |
| `src/renderer/src/captureActions.tsx` | Recording, replay buffer, capture sources and capture settings |
| `src/renderer/src/liveStudioActions.tsx` | Broadcasting, viewing, WebRTC, watch parties and live chat |
| `src/renderer/src/clipLibraryActions.tsx` | Library operations, publishing and clip actions |
| `src/renderer/src/accountActions.tsx` | Account, cosmetics, quests and settings panels |

The action factories receive a typed context. Read the module's `Pick<AppBindings, ...>` type to see its dependencies. Keep new state in `useAppState.ts` while it is shared across modules. Add a new action to `AppActions` in that file and return it from its owning factory. Add dependencies to the receiving module's binding type when needed.

The context exposes derived values through lazy getters in `App.tsx`. Keep these getters lazy because some values are computed after action setup. Avoid calling actions during factory creation.

## Who works where

| Branch | Tools | Owns |
| --- | --- | --- |
| `main` and Hypedot's branches | Windsurf, ChatGPT/Codex, Google Antigravity, Kilo Code, Goose | `liveStudioActions.tsx`, `accountActions.tsx`, `clipLibraryActions.tsx` |
| `dev/friend-feature` | Claude Code | `captureActions.tsx`: recording, replay buffer, audio capture, hotkeys |

`App.tsx`, `useAppState.ts` and `src/preload/index.ts` are shared. When a change adds a state field or a preload IPC method, say so in the pull request description.

## Coordinating changes

- Keep behavior changes in the owning module. Change shared wiring only when the boundary changes.
- Coordinate edits to `App.tsx` and `useAppState.ts` when multiple agents are active. Separate Git worktrees help keep simultaneous edits independent.
- Inspect `git status` and the relevant diff before editing. Preserve existing uncommitted work.
- All agents follow `docs/agent-workflow.md`: claim protocol, mandatory report
  template, verification levels, and Done criteria. Check the Project board
  before starting work; never touch an issue claimed by another agent.
- Run `npm test`, `npm run typecheck` and `npm run build` after renderer changes.
- For changes affecting startup or navigation, run `npm run test:app` after building on Windows. For playback or export changes, also run `npm run test:media`.

## AI collaboration roster

The project may be worked on by GPT/Codex, Gemini, Windsurf, Kilo, OpenCode, Goose, GitHub Copilot Pro, Cline, Google Antigravity, and a collaborator using paid Claude Code.

The **official agent roster** for assigned work is defined in
`docs/agent-workflow.md`: Claude PM, Claude Code, Codex, Windsurf, and
ChatGPT, plus the two human partners. Tools named above but not in the
official roster are not authorized unless the Project Owner explicitly
approves them.

This roster does not assign ownership or imply that every agent is active. Before editing, check the current task, file ownership, and working-tree changes. Coordinate shared files with the active owner and preserve other contributors' uncommitted work. Use separate worktrees where practical.

- Claude PM (planned, not yet subscribed) manages the GitHub Project board and issue triage only:
  triage, assignment, reporting. It has no code-write, merge, deploy, or
  production permissions and must never mark its own or an agent's Security
  fix as verified or provide final human approval on any task.
- Human participants: the Project Owner and the Full Development Partner
  are both full development partners; only the Project Owner may authorize
  final releases, production deployments, production SQL/Supabase changes,
  secrets, and final security sign-off (see `docs/agent-workflow.md`).

### Agent evaluation

- Kilo's HypeDrop release-review trial completed the privacy preset defaults and their tests, but repeatedly reported other requested fixes as complete while the code still lacked them. Prefer narrowly scoped tasks for Kilo and independently verify implementation and targeted tests before accepting completion.

## Future suggestions

- When HypeDrop is ready for marketing, remind the owner about the ChatGPT Ads Manager plugin for drafting ads and reviewing campaign performance. Paid campaigns require the owner's approval before launch.
