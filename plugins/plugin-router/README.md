# plugin-router (Beta) — Agent-First README

## For the agent (read this first)
- **What it is:** the low-token, always-on gatekeeper of the Probact Suite. On every user prompt it reads the suite manifest (`manifest.json`, installed copy at `~/.config/opencode/self-improve/probact-manifest.json`) and decides which plugins should be **active this turn** — so the model gets one compact routing card instead of 15 plugins shouting at once.
- **What it is NOT:** OpenCode loads every installed plugin at boot; the router cannot unload plugins at runtime. Its decision is an **advisory control layer** (what gets announced/injected and what is muted) plus real command/tool handling. Do not claim plugins are physically disabled.
- **Do not use it for:** Skill recommendations (that is `skill-manager`) or the read-only suite dashboard (that is `smart-orchestrator`). Three different jobs, one owner each.
- **Always active regardless of mode/override:** `probact-guard` (safety on sensitive operations cannot be routed away).
- **When a task is ambiguous:** call the `plugin_router` tool with `action: "decide"` and `text` — it returns the chosen plugins, reasons, skipped plugins and conflicts.
- **Never trust the router over verification:** after routing, still run the real check (tests/commands) before claiming success.

## What it does per turn
1. **Classifies** the prompt with manifest-declared tasks (code, review, brainstorm, video, content, 3d, skills, long-session) + keyword/context triggers.
2. **Applies conflict rules** (e.g. coding task mentioning "video player" drops `video-maker`; explicit brainstorm beats strict `focus-guard`).
3. **Caps on-demand plugins** at `router.maxOnDemand` (default 3) per turn — always-on guard stays.
4. **Injects one compact card** (`<plugin-router>`) naming active plugins + why + which are muted; nothing heavy.
5. **Adds `token-manager`** automatically on long sessions or when context pressure is detected.
6. **Circuit breaker:** if a routed plugin throws repeatedly (default 3 failures), it is skipped for a cooldown window and the skip is recorded with a reason.
7. **Light local log** (`~/.config/opencode/self-improve/.plugin-router-log.jsonl`, JSON lines) with decisions and a `charsSaved` estimate — an estimate, not measured billing.

## Modes
| Mode | Behavior |
|---|---|
| `auto` (default) | Router decides every turn from the manifest. |
| `manual` | Announces only the explicit selection (`/router use a,b` or `plugin_router` `decide` with explicit plugins); no automatic picks. |

`probact-guard` cannot be disabled through `/router disable`, while `probact-guard` is unlicensed/expired (guard remains reachable).

## Manifest-driven classification
`plugin-router` reads `manifest.json` (`schema: probact.manifest.v1`):
- **Always-on:** `probact-guard`, `plugin-router` itself.
- **On-demand:** every other plugin, each with `triggers` (regex keywords, AR + EN), `dependsOn`, `conflicts`, `priority`, `approxContextChars`.
- **Manual-only / disabled:** honored from the manifest `router.mode` / plugin state.
- Missing or broken manifest → embedded fallback manifest (same 15 plugin names) so the router never crashes the session.

## Commands & tool
- Command: `/router [status|why|check <text>|use a,b|mode auto|manual|enable <name>|disable <name>|log|reset|help]`
- Tool: `plugin_router` with `action: "status" | "decide" | "enable" | "disable" | "mode" | "why" | "check" | "log" | "reset"`.
- Status file: `~/.config/opencode/self-improve/.plugin-router-status.json` (loaded: true, mode, last decisions, conflicts, lastSkipped).
- State file: `~/.config/opencode/self-improve/.plugin-router-state.json`.

## Role split (clean, no overlap)
| Plugin | Owns |
|---|---|
| `plugin-router` | Per-turn plugin routing, on-demand cap, conflicts, breaker, `/router`, `plugin_router` |
| `smart-orchestrator` | Read-only suite dashboard from `config.json` + `/suite`, `suite_status`; never toggles or routes |
| `skill-manager` | Skill Finder registry scan + recommendation/proposal; never plugins, never downloads |

## Honest limits
- Advisory announcements are not A/B-proven behavioral improvements; the router does not physically unload code.
- `charsSaved` is an estimate from card sizes, not provider billing.
- Manifest triggers are deterministic regexes — unusual prompts can misclassify; `/router why` and `plugin_router decide` expose the reasoning so the user can override.

## Install / files
Installed at `~/.config/opencode/plugins/plugin-router/index.ts`. The installer copies `manifest.json` to `~/.config/opencode/self-improve/probact-manifest.json`. Restart OpenCode after install or after editing the manifest (plugins load at boot).
