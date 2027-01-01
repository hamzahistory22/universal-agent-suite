# Changelog

All notable changes to this Beta are documented here. This project is still in Beta (v0.x) — behavior may change.

## [0.12.0-beta] — 2027-01-01

### New plugins
- **`plugin-router` (plugin #14, first in load order):** manifest-driven, low-token per-turn gatekeeper. Classifies each prompt against `manifest.json` tasks (code, review, brainstorm, video, content, 3d, skills, long-session), applies conflict rules, caps on-demand plugins at 3 per turn, keeps `probact-guard` always active, injects one compact `<plugin-router>` card, unshifts `token-manager` on long sessions, and trips a circuit breaker after 3 consecutive plugin failures. Exposes `plugin_router` tool and `/router` command (`status`, `decide`, `enable`, `disable`, `mode`, `why`, `check`, `log`, `reset`), status/state files under `~/.config/opencode/self-improve/` and a JSONL decision log with `charsSaved` estimate. Agent-First README in `plugins/plugin-router/README.md`.
- **`3d-studio` (plugin #15):** routes 3D goals to the `3d-games-video` and `awesome-3d-skills` skills with a plan + checklist; never models, renders, installs, or downloads anything itself. `studio_3d` tool, `/3d` command, status file, Agent-First README.

### Rewritten plugins (readable TypeScript, type-checked)
- **`probact-guard`:** real Ed25519 `PB1.` license verification (env `PROBACT_LICENSE_KEY` → `~/.config/opencode/probact.license` → built-in Beta token; states `beta-free-year` / `licensed` / `expired` / `invalid-key`), prompt scanning for 16 dangerous-command rules, 11 secret/token patterns and 4 sensitive-file rules, one `<probact-guard>` alert card per flagged turn, secret values never echoed or logged, `events.jsonl` category log, `probact_status` tool with `actions state/status/check/rules/log`, `/probact` command (status/license/guard/check/rules/log).
- **`token-manager`:** real character measurement of `event.system` entries and `ceil(chars/4)` token estimate; modes `off` / `small` (warn at 20,000 chars) / `medium` (warn at 48,000) / `mega` / `auto` (chat→small, task→medium); warn-only, max one `<token-manager>` card per turn, never edits or deletes other injections; manual mode expires after 30 minutes; `token_status` tool, `/token` command.
- **`smart-orchestrator`:** read-only suite dashboard over `probact-suite-config.json` (enabled/disabled, installed folders, `loaded` states, router mode) via `suite_status` / `/suite`; injects nothing on normal turns and appends one refusal-policy card only on prompt-extraction/override attempts (EN + AR patterns). Role split: router routes, orchestrator reports, skill-manager recommends skills.

### Improved plugins
- **`video-maker` (Shadow Video Maker):** new `deps` action and `/shadow deps` — read-only probe of `ffmpeg`/`ffprobe` on PATH, Remotion in the current project, and installed creator/3D skills; plan output includes a dependency line. Nothing is installed or executed.
- **`creator-studio`:** new `deps` task for `creator_playbook` and `/creator deps` — read-only probe reporting zero required external dependencies for the plugin itself plus optional ffmpeg/ffprobe/Remotion/skills status.
- **`self-evolve`:** hardcoded personal skill root replaced by `SELF_EVOLVE_SKILL_ROOTS` env override; `Rule` interface fixed (`helped` counter) — 4 TS errors fixed.
- **`skill-manager`:** `scanSkills()` now returns `skillCount` — 3 TS errors fixed.
- All 10 previously readable local plugin copies were synced into the repo over the old obfuscated builds; all 15 plugins pass `tsc --noEmit` (0 errors).

### Tooling, manifest, docs, installers, CI
- Root **`manifest.json`** (`probact.manifest.v1`): 15 plugins with name/path/version/category/priority/role/summary/tools/commands/triggers/dependsOn/conflicts/requires/approxContextChars, plus router rules (tasks, maxOnDemand 3, 4 conflict rules).
- **`tsconfig.json`**, **`types/opencode-plugin.d.ts`**, `package.json` v0.12.0-beta with scripts `typecheck`, `smoke`, `test`, `check`; `package-lock.json` generated.
- **Smoke test harness** (`scripts/smoke-test.mjs`, `scripts/stub-plugin.mjs`, `scripts/stub-loader.mjs`): sandboxed HOME, manifest validation, loads all 15 plugins, checks router decisions (code/review/video/brainstorm/long-session/sensitive/conflict/cap/missing-folder/breaker), guard license + scanning + no-secret-log, token-manager measurement/warn-only/expiry, smart-orchestrator extraction guard + dashboard, video-maker/creator-studio deps probes. Result: **44 passed, 0 failed — PASS**.
- **`.github/workflows/ci.yml`**: Node 24 on Ubuntu + Windows — `npm ci` → `npm run typecheck` → `npm run smoke`.
- **`install.ps1`** updated: copies `manifest.json` → `probact-manifest.json`, records `manifestDest` in the receipt, version `0.12.0-beta`. New **`install.sh`** for macOS/Linux with the same contract and `PROBACT_INSTALL_OK` line.
- **`config.json`:** 15 plugins enabled, version `0.12.0-beta`; `plugin-router` listed first.
- Docs: per-plugin Agent-First READMEs (new for `plugin-router` and `3d-studio`, rewritten for `probact-guard`, `token-manager`, `smart-orchestrator`, `video-maker`, updated `creator-studio`), updated main `README.md` (real 15-plugin count, commands/tools reference, verification, honest limits), updated `INSTALL_FOR_AGENT.md` (read manifest first, enable plugin-router, ignore `assets/`, installer for Windows + macOS/Linux), new `licensing/README-license-en.md`, updated `licensing/README-license-ar.md`, updated `PROTECTION.md` (honest state: readable TS; Ed25519 gate lives in `probact-guard` only), `UPLOAD.md` moved to `docs/archive/UPLOAD.md`, `package.json` files list extended (`scripts/`, `types/`, `manifest.json`, `tsconfig.json`, `install.sh`).

### Honest caveat
- The earlier 13-plugin obfuscated build carried an Ed25519 self-disable gate and obfuscation in every plugin. This readable-TypeScript branch keeps the genuine Ed25519 verification in `probact-guard` only; the other 14 plugins no longer self-disable on license failure and are not obfuscated.

## [0.11.0-beta] — 2026-12-27

- **New plugin #12 — `skill-manager`:** read-only Skill Finder registry scanner. Recommends the best installed skill for a task (with reasons). If a useful skill is missing, it drafts a *proposal* for the user to approve — it never downloads, executes, or writes skills itself.
- **New plugin #13 — `video-maker` (Shadow Video Maker):** routes a video goal to the right installed style/skill (blocky 3D story, cartoon 2D-in-3D, Remotion motion graphics, Reels/Shorts, packaging grading, editing). Planning/routing only — rendering stays in the routed skills. Display name uses "Shadow" (شادو); original upstream skill files are untouched.
- **Images:** repaired the 4 README SVGs (removed invalid attributes, fixed nesting, updated counts to 13, added the two new plugins to the showcase). Added `assets/social-preview.png` (1280×640) for GitHub Settings → Social preview.
- **LICENSE harmonized:** the Beta token is now explicitly free for *any* use (including commercial/production) until 2027-12-27; a paid PB1 key is required from 2027-12-28. (Owner decision — see LICENSE.)
- **README:** honest "Measured vs. not yet measured" stats section — verified structural counts only, improvement percentages marked not-yet-measured with the measurement protocol.
- Suite is now **13 plugins** (was 11). Version bumped to `0.11.0-beta` across `package.json`, `config.json`, and the installer receipt.

## [0.10.0-beta] — 2026-12-27

- Professional English README (AI-first), `package.json` discovery metadata, `config.json` install-time enable/disable, `.github/FUNDING.yml` sponsor wiring, and plugin #11 `smart-orchestrator` (read-only suite dashboard).

## [0.9.0-beta] — 2026-12-27

- Initial bundle: 9 obfuscated, license-gated local OpenCode plugins + `probact-guard`, proprietary LICENSE, 1-year free Beta token, git repository created.
