# HypeDrop Agent Workflow

Shared contract for the two human partners and all approved AI agents
working on `Hypedot/hypedrop-desktop`. GitHub Issues, Pull Requests, and
the "HypeDrop – Development & Security HQ" Project board are the only
shared communication layer — agents cannot see each other's sessions.

This document complements `AGENTS.md`. Where they overlap, `AGENTS.md`
file-ownership and verification-command rules take precedence.

## Roles

### Human partners

Both are full development partners: planning, coding, review, tests,
task management, coordination, and day-to-day development decisions.
Each uses their own GitHub account and individual credentials — never
share passwords, tokens, or personal credentials.

| Actor | Authority |
| --- | --- |
| **Project Owner** (Hypedot) | Everything the partner can do, PLUS exclusive: final production releases and publication, production deployments, production SQL/Supabase changes, secrets and credentials, final security sign-off, release tagging, declaring a version officially released |
| **Full Development Partner** | All ordinary development work — coding, task creation/assignment/management, PR review and merge subject to branch protection — plus release preparation, testing, and recommendation. **Cannot** independently authorize or publish a final release |

Restrictions apply only to the Project Owner's exclusive list above.
Ordinary development work is not restricted. No AI agent or workflow may
override the Project Owner's exclusive authority.

### AI agents — official roster

| Actor | Role | Limits |
| --- | --- | --- |
| Claude PM (planned, not yet active) | Project board management, task planning, prioritization, tracking | **No code changes.** Cannot merge, deploy, touch production, or provide final human approval |
| Claude Code | Coding agent when authorized | Branch + PR only; `captureActions.tsx` work per `AGENTS.md` ownership table |
| Codex | Coding agent when authorized | Branch + PR only |
| Windsurf | Coding agent when authorized | Branch + PR only |
| ChatGPT | Architecture advisor, security reviewer, planning and independent/manual review | **No autonomous repository changes. No GitHub write access assumed** |

The official roster is exactly the actors above plus the two human
partners. Other AI tools or agents (e.g. those named in the `AGENTS.md`
roster) are **not authorized** unless the Project Owner explicitly
approves adding them.

## Project board contract

- **Status:** `Inbox` → `Ready` → `In Progress` → `In review` → `Done`
  (`Blocked` is a side-state, not a pipeline step). These options and
  their spelling are fixed — do not rename or add.
  - `In review` — implementation complete; for repository work a PR is
    open and the mandatory report is available.
  - `Blocked` — work cannot proceed due to dependency, missing access,
    decision, or unresolved issue. Blocker must be documented on the
    Issue; task returns to its previous active status once resolved.
- **Custom fields (exact names/options — do not invent or rename):**
  `Agent` (Claude, Codex, Windsurf, ChatGPT, Human), `Task type`
  (Feature, Bug, Security, Research, Documentation, Maintenance, Release),
  `Verification` (Not Tested, Local Test, Staging Verified,
  Production Verified), `Priority` and `Risk` (Critical, High, Medium,
  Low), `Requires human approval` (Yes, No), `Area` (Desktop, Recording,
  Playback, Clips, Live Streaming, Chat, Database, Security, Updater,
  Installer, Infrastructure), `Target Release` (text).
- **Priority and Risk** are assigned during triage based on technical
  impact. Creator-suggested values are advisory only. Until Claude PM is
  active, triage is shared by the two human partners.

### Verification level definitions

Verification means **the checks applicable to the files and
functionality changed** — not a fixed checklist. The commands that
exist in this repository are exactly:

- `npm test` — node test runner over `tests/**/*.test.mjs`
- `npm run typecheck` — `tsc --noEmit`
- `npm run build` — `electron-vite build`
- `npm run test:app` — Electron app smoke test (Windows)
- `npm run test:media` — Electron media test (Windows)

- **Not Tested** — no evidence exists.
- **Local Test** — the applicable checks above pass locally. For
  renderer changes, `AGENTS.md` mandates `npm test`, `npm run typecheck`,
  and `npm run build`. `npm run test:app` is additionally required on
  Windows for changes affecting application startup or navigation;
  `npm run test:media` is additionally required on Windows for changes
  affecting playback or export. Each applies only to the changes it
  covers — neither is automatically required for the other's scope.
  Where `AGENTS.md` requires additional checks, `AGENTS.md` takes
  precedence. For non-renderer changes (docs, config, main-process-only,
  tests), only the checks relevant to what changed are required — e.g.
  `typecheck` plus the affected test files. No irrelevant tests are
  demanded, and no commands may be invented. Evidence: pasted command
  output.
- **Staging Verified** — tested against a **separate staging
  environment** running an **identifiable build/version**, with recorded
  test evidence. Local Windows output alone does **not** qualify.
- **Production Verified** — confirmed against the build users actually
  run. Set only by the **Project Owner** citing evidence.
- **Who sets what:** the implementer reports `Local Test` with pasted
  output, but the implementer does **not** update the board's
  `Verification` field — an authorized human partner or Claude PM sets it
  after reviewing the evidence. Either human partner or Claude PM may set
  `Staging Verified` citing staging evidence; only the **Project Owner**
  may set `Production Verified`, based on evidence from the actual
  shipped build.

## Business rules

Set by the Project Owner. They apply to every task and every agent.

- **No new feature development until a studio pays.** Security fixes are
  the only exception. Feature ideas may be recorded on the roadmap.
- **At least one repeat purchase** is required before the product is
  expanded further.
- **Every rejection needs a specific written reason**, recorded on the
  task or pull request.
- **One correction per task.** After a rejection, the responsible agent
  gets one opportunity to correct the work. After that, a human partner
  accepts it, rejects it for good, or gives it to someone else. This
  applies to all tasks, including paid gameplay clips.
- **Rejected proposals stay on the board** with their reason, so they are
  not proposed again without new information.

## Claiming vs. filing — read this first

**Creating an Issue does NOT assign an owner.** A new Issue sits in
`Inbox` unclaimed until a human partner or AI agent explicitly claims it.
Self-assignment is the first step of the claim protocol below — never
assume a task is yours because you filed it or because it looks
relevant.

**Only `Ready` tasks may be claimed.** Issues in `Inbox` must first go
through triage (Priority, Risk, Area, acceptance criteria) and be moved
to `Ready` by a human partner or Claude PM. Claiming an `Inbox` task is
not permitted.

## Claim protocol

Before claiming any task:

1. Read the latest Project and Issue state.
2. Confirm the task has `Status = Ready` and is unclaimed and available
   (no Assignee, not `In Progress`, no active claim comment).
3. Set GitHub Assignee to yourself.
4. Set `Agent` field when the task is assigned to an AI agent. For
   human-owned tasks, GitHub Assignees identify the responsible partner.
5. Change Status to `In Progress`.
6. Post a UTC timestamp comment documenting the claim
   ("Claimed by <actor> at <UTC>").
7. Re-read the task and check for collisions.

Coding agents without Projects write access post the claim comment on
the Issue; until Claude PM is active, a human partner updates the
Assignee, Status, and Agent fields. Once Claude PM is active, it may
perform those board updates on the agent's behalf.

If another human or agent has claimed the task, do not touch it without
explicit coordination and authorization. Never modify a task owned by
another person or agent without an agreed handoff. A handoff requires
explicit release of ownership and a fresh state check.

Claims are check-then-act — GitHub provides no atomic lock, so two
actors acting in the same seconds-wide window can collide. For
repository work the Draft PR (below) is the practical collision
detector; for non-repository work the claim comment plus board fields
are the record. Human review is the final backstop in both cases.

## Deliverables and review requirements

**Repository changes** (code, config, workflows, docs that ship in the
repo) must use a branch and a Pull Request — Draft PR opened early,
`Closes #N` reference, `checks.yml` CI green before merge. PR review and
merge follow the authority rules below; security-sensitive PRs require
Project Owner approval before merging.

**Non-repository work** (research, planning, board-only tasks, analysis,
documentation delivered outside the repo) does **not** require a branch
or PR. Its completion report must provide the relevant deliverable and
evidence instead (findings document, plan, review write-up, etc.).

## Mandatory completion report

Post the report where review happens:

- **Repository changes:** on the PR or Issue before requesting review.
- **Non-repository work:** on the Issue, reporting the deliverable and
  evidence, before requesting review or marking the task `Done`.

Report contents:

- Deliverable: branch + PR link for repository changes; the deliverable
  itself (document, findings, plan) for non-repository work
- Files changed (exact list) — repository changes only
- Commands run with results and pasted output — the applicable checks
  for what changed (see Verification level definitions)
- Verification level achieved and its evidence
- Known gaps / follow-ups
- `Requires human approval?` yes/no with reason
- Shared wiring changed? (`App.tsx`, `useAppState.ts`,
  `src/preload/index.ts`) yes/no — describe if yes (repository changes
  only)

Never claim a test passed unless it was actually run. Agent completion
claims are audited against the actual diff and applicable CI results
before acceptance — a self-reported summary alone is never sufficient
(evidence: the Kilo evaluation in `AGENTS.md`).

## Done criteria

An Issue may move to `Done` only when ALL applicable conditions hold:

1. For repository changes: linked PR is merged and `checks.yml` CI
   passed on that PR. For non-repository work: the deliverable is
   complete and delivered.
2. Completion evidence matches the `Task type`:

   | Task type | Required evidence for Done |
   | --- | --- |
   | **Feature, Bug** (runtime code) | `Local Test` minimum — applicable checks pass with output; renderer changes include the `AGENTS.md`-mandated trio plus the applicable Windows check (`test:app` for startup/navigation, `test:media` for playback/export). `Staging Verified` before the release milestone closes. Broadcast/capture/playback/export/updater/installer paths require `Staging Verified` (real staging env; owner may grant a documented per-issue exception) |
   | **Security** (any) | `Staging Verified` (or owner-granted exception) + independent review + **explicit Project Owner approval before merge** |
   | **Research** | Completed findings with sources/evidence cited, reviewed by a human partner or ChatGPT. No software tests required |
   | **Documentation** | Content review completed; link/path validation where relevant; applicable repository checks where the docs live in the repo. No runtime tests required |
   | **Maintenance** | Checks appropriate to the actual changes — docs/config-only changes need only relevant checks; anything touching runtime code follows the Feature/Bug row |
   | **Release** | Applies to tasks that ship or publish a release: `Production Verified` — set only by the Project Owner against the shipped build. A Release task scoped to **preparation only** (release notes, build preparation, checklists, packaging preparation) does not require `Production Verified` — it completes on its applicable evidence and uses its actual Task type until an actual release is shipped or published |

3. Security items (`Task type` = Security): independent review by a
   different agent or qualified reviewer exists (the implementer is
   never sole reviewer) AND the **Project Owner explicitly approves
   before merging**. No agent may authorize production security changes,
   and no agent may provide or simulate the Project Owner's approval.
4. `Requires human approval = Yes` items: approval comment on record —
   from the **Project Owner** for anything in the exclusive list
   (releases, deploys, prod SQL/Supabase, secrets, final security
   sign-off); either partner may approve ordinary development items.

## Human-only approvals (exclusive to Project Owner)

- Final production releases, publication, release tagging
- Production deployments
- Production SQL and Supabase changes
- Secrets and credentials
- Final security sign-off

Either partner may merge PRs and approve ordinary development work,
subject to branch protection and the security-review requirement above.

## Development protocol

- Work only on explicitly claimed/assigned tasks; one task = one active
  coding owner; no simultaneous edits by multiple agents.
- Repository changes: branch + early Draft PR, focused scope, no silent
  scope expansion.
- Non-repository work: deliverable + evidence as defined above.
- Run the applicable checks; report exact results honestly.
- Update Issue and Project status truthfully.
- Blockers and handoffs go through the Issue/PR — never assume one
  partner's approval grants Project-Owner-exclusive authority.

## Security protocol

- Security fixes require independent review by a different agent or
  qualified reviewer; the implementer is never sole reviewer.
- Explicit Project Owner approval is mandatory **before merging** security
  fixes.
- Never expose secrets, tokens, credentials, or sensitive user data.
- This repository is public. Keep the details of a security problem that
  is not fixed yet out of Issues, pull requests, commit messages and code
  comments. Record them on the private Project board, and describe the
  public change in neutral words.
- Never execute production SQL or modify production infrastructure
  without explicit Project Owner authorization.
- Never weaken security controls for convenience.

## Optional recommendations (not mandatory policy)

The Project Owner may adopt these; they are advisory, not requirements:

- **WIP cap:** max 2 `In Progress` tasks per agent to limit collision
  blast radius.
- **`duplicate-candidate` label:** flag Issues where two claims
  collide. **This label does not currently exist** — creating it requires
  separate Project Owner approval.
- **Daily board audit** by Claude PM (once active) or a human partner:
  review the Agent Workload view for stale claims and collisions.

## Hard rules

- No auto-merge, no destructive Git operations, no publishing secrets.
- No production SQL, Supabase changes, deploys, or secret handling
  without explicit Project Owner approval.
- Branches: `feat/<topic>` and `fix/<topic>` for main-roster agents;
  `dev/<topic>` reserved for Claude Code's `captureActions.tsx` work per
  the `AGENTS.md` ownership table. PRs must reference `Closes #N`.
- File ownership per `AGENTS.md` is unchanged. Shared files require the
  shared-wiring note in the PR description.
- `AGENTS.md` verification commands are mandatory after renderer changes.
- Non-roster agents/tools are not authorized unless the Project Owner
  explicitly approves adding them.
