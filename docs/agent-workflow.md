# HypeDrop Agent Workflow

Shared contract for all AI agents and human collaborators working on
`Hypedot/hypedrop-desktop`. GitHub Issues, Pull Requests, and the
"HypeDrop – Development & Security HQ" Project board are the only shared
communication layer — agents cannot see each other's sessions.

This document complements `AGENTS.md`. Where they overlap, `AGENTS.md`
file-ownership and verification-command rules take precedence.

## Roles

| Actor | Permissions | Duties |
| --- | --- | --- |
| Human owner (Hypedot) | Full | Merge approval, production SQL/Supabase changes, deploys, releases, secrets, paid plans, final approval on Security fixes and `Requires human approval` tasks |
| Claude PM (planned, not yet active) | Issues write, Project board write, comments | Triage, prioritize, assign, consolidate agent reports, maintain board, escalate blockers. Reviews evidence and manages board state — but **cannot** provide final human approval, merge, deploy, or touch production |
| Coding agents (Claude Code, Windsurf, Codex, Copilot, Kilo, Goose, Antigravity, Cline, OpenCode, Gemini) | Branch + PR only | Claim `Ready` issues, implement, run tests, file reports |

## Project board contract

- **Status:** `Inbox` → `Ready` → `In Progress` → `In Review` → `Done`
  (`Blocked` is a side-state, not a pipeline step).
  - `In Review` — implementation is complete, a PR is open, and the
    mandatory report is available.
  - `Blocked` — work cannot proceed because of a dependency, missing
    access, decision, or unresolved issue. The blocker must be documented
    on the Issue, and the task returns to its previous active status once
    resolved.
- **Custom fields:** `Agent`, `Task type`, `Verification`, `Priority`,
  `Risk`, `Requires human approval`, `Area`, `Target milestone`.
- **Priority and Risk are assigned by Claude PM during triage** based on
  the issue's technical impact. Any classification suggested by the issue
  creator (template fields, labels, body text) is advisory only and never
  determines the final values.
- Until Claude PM is active, the human owner (Hypedot) is responsible for
  triage, Priority, and Risk assignments.
- **Verification levels:** `Not Tested` → `Local Test` → `Staging Verified`
  → `Production Verified`. Never skipped, never assumed.

### Verification level definitions

- **Not Tested** — no evidence exists.
- **Local Test** — `npm test`, `npm run typecheck`, `npm run build` pass
  locally; `npm run test:app` / `npm run test:media` output on Windows
  where applicable. Evidence: pasted command output in the report.
- **Staging Verified** — tested against a **separate staging environment**
  running an **identifiable build/version**, with **recorded test
  evidence** (commands run, output, build number or commit). Local Windows
  test output alone does **not** qualify.
- **Production Verified** — confirmed against the build users actually
  run (released version, observed behavior). Set only with cited evidence.

## Claim protocol

Claims are check-then-act operations on GitHub — there is no atomic lock.
Follow this order and accept the documented race limitation below.

1. Check the board's Agent Workload view. Max 2 `In Progress` per agent.
2. Fresh-read the Issue (assignees, `Agent` field, comments) immediately
   before claiming — not at session start.
3. Claim in order: set GitHub assignee → set `Status = In Progress` and
   `Agent` field → post "Claimed by <agent> at <UTC timestamp>" comment.
   Coding agents without GitHub Projects write access cannot set board
   fields themselves: they post the claim comment on the Issue, and until
   Claude PM is active the human owner (Hypedot) updates the Assignee,
   Status, and Agent fields. Once Claude PM is active, it may perform
   those board updates on the agent's behalf.
4. Re-scan comments for a conflicting claim newer than yours. If found,
   the younger claim stands down and posts a `duplicate-claim` comment.
5. Open a **draft PR** referencing `Closes #N` in your first work session.
   The draft PR is the visible lock — duplicate work surfaces at review.
6. Never edit code for an issue claimed by another agent. Comment instead.

**Known limitation:** two agents acting in the same seconds-wide window can
still both claim. Mitigations: fresh-read, draft-PR lock, `duplicate-candidate`
labelling, WIP cap, and daily Claude PM audit of the Agent Workload view.
Final backstop is human/PM PR review — a collision is resolved by closing
the losing PR, not by racing harder.

## Mandatory agent report

Post on the Issue or PR before requesting review:

- Branch name and PR link
- Files changed (exact list)
- Commands run with results: `npm test`, `npm run typecheck`,
  `npm run build`; plus `npm run test:app` and `npm run test:media` on
  Windows when the change affects startup/navigation or playback/export —
  paste command output as evidence (this supports `Local Test`; it does
  not qualify as `Staging Verified`)
- Verification level achieved and its evidence
- Known gaps / follow-ups
- `Requires human approval?` yes/no with reason
- Shared wiring changed? (`App.tsx`, `useAppState.ts`,
  `src/preload/index.ts`) yes/no — describe if yes

## Done criteria

An Issue may move to `Done` only when ALL of:

1. Linked PR is merged.
2. `checks.yml` CI passed on that PR (green check — not an agent claim).
3. `Verification` field meets the level required for its `Task type`
   and `Risk`:

   | Category | Minimum for Done |
   | --- | --- |
   | Docs, Chore (no runtime code) | `Local Test` |
   | Feature, Bug (non-broadcast path) | `Local Test` now; `Staging Verified` before the release milestone closes |
   | Feature, Bug touching broadcast, capture, playback, export, updater, installer | `Staging Verified` — requires a real staging environment; local `test:app`/`test:media` output does not qualify. Until a staging environment exists, the owner may grant a documented per-issue exception accepting `Local Test` + full Windows test output |
   | Security (any) | `Staging Verified` (or owner-granted exception) + independent review + **explicit approval by the human owner (Hypedot)** |
   | Release | `Production Verified` — confirmed against the shipped build |

4. `type:security` items: an independent review exists (ChatGPT review or
   owner review) AND **the human owner (Hypedot) explicitly approves** —
   recorded as an approval comment on the Issue or PR. Claude PM may
   review evidence and manage the board but **cannot** provide this final
   approval, and an agent never marks its own security fix verified.
5. `Requires human approval` items: an approval comment **from the
   repository owner (Hypedot)** is on record. No other actor — including
   Claude PM or any coding agent — can satisfy this requirement.

`Staging Verified` and `Production Verified` are set only by the owner or
Claude PM citing evidence (staging build identifier, command output,
artifact, observed shipped behavior) — and for Security items, final
Done additionally requires the human owner's explicit approval per
criterion 4.

## Hard rules

- No production SQL, Supabase changes, deploys, or secret handling without
  explicit owner approval.
- No auto-merge, no destructive git operations, no publishing secrets.
- Branches: `feat/<topic>` and `fix/<topic>` for main-roster agents;
  `dev/<topic>` is reserved for Claude Code's `captureActions.tsx` work per
  the `AGENTS.md` ownership table. PRs must reference `Closes #N`.
- File ownership per `AGENTS.md` is unchanged. Shared files require the
  shared-wiring note in the PR description.
- `AGENTS.md` verification commands are mandatory after renderer changes.
- Kilo (if used): `Ready` issues only — never `Security` or `Risk = High`.
  All agent completion claims are audited against diffs and CI.
