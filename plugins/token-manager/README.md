# token-manager (Beta) — Agent-First README

## For the agent (read this first)
- **What it is:** a real **measurement** plugin for injected system context. On every model request it measures the characters of `event.system` entries (the actual injected context) and estimates tokens as `ceil(chars / 4)`. It **warns only** when a mode cap is crossed — it never deletes, edits, or reorders any other plugin's injection.
- **What it is NOT:** not provider billing. `chars ÷ 4` is an uncalibrated direction indicator; report it as an estimate, never as a saved cost.
- **When the warning appears:** shorten context or switch mode; do not tell the user a plugin was "removed" — nothing was removed.
- **Default mode:** `auto` — chat-like prompts → `small` (20,000-char warn line); task-like (code/debug/etc.) → `medium` (48,000-char warn line). Long sessions may be boosted by `plugin-router`.

## Modes
| Mode | Warn at | Behavior |
|---|---|---|
| `mega` | never | Measure only; records peak size, zero injection |
| `medium` | ≥ 48,000 chars | One short warning card per turn with measured chars + token estimate |
| `small` | ≥ 20,000 chars | One short warning card per turn with measured chars + token estimate |
| `auto` | per prompt | Chat → small, otherwise medium |
| `off` | never | Measure only, zero injection |

Manual mode (`/token small` etc.) lasts **30 minutes** (`MANUAL_MS`), then returns to auto and is reported in status.

## Hooks & outputs
- `prompt` hook: records the prompt kind and resets per-turn warning state.
- `context` hook: measures `event.system` (text/content fields and string entries), appends **at most one** `<token-manager>` warning card per turn when over cap. Never mutates existing entries.
- Status: `~/.config/opencode/self-improve/.token-manager-status.json` (`loaded`, `version`, `mode`, `manual`, `manualExpiresAt`, `lastContextChars`, `lastContextTokens`, `peakContextChars`, `measuredTurns`, `injectedTurns`, `warnedTurns`, …).
- State: `~/.config/opencode/self-improve/.token-manager-state.json` (mode + manual expiry).

## Commands & tool
- Command: `/token [status|mega|medium|small|auto|off|reset|help]`
- Tool: `token_status` with `action: "status" | "measure" | "mode" | "reset"`.

## Honest limits
- `chars ÷ 4` is not a tokenizer measurement; real token counts differ by model/provider.
- Warn-only: it cannot and does not shrink context by itself; the agent/user must act on the warning.
- The A/B behavioral benefit of the warning is not yet measured.

## Files
`~/.config/opencode/plugins/token-manager/index.ts`. Restart OpenCode after install.
