# veritas (OpenCode V2 global plugin)

Anti-hallucination and accuracy guard. Persistent companion to `self-evolve` (learning) and `selfhood` (identity).

## Files

- Plugin code: `~/.config/opencode/plugins/veritas/index.ts` (auto-discovered, hot-reloads on save)
- Incidents log: `~/.config/opencode/self-improve/veritas/incidents.jsonl`
- Status / diagnostics: `~/.config/opencode/self-improve/.veritas-status.json`

## What it does

- **Accuracy protocol** — injected into every model request via the `context` hook: ground every claim in observed evidence, separate observed/inferred/unknown, never invent paths/APIs/versions, verify before claiming, state assumptions, self-audit the final answer, accuracy over pleasing.
- **Tool `verify`** — checks ground truth on demand: `paths` exist (file/dir + size + realpath), `contains` [{path, text}] confirms a snippet with exact or whitespace-insensitive match and returns the line number. Relative paths resolve against the process cwd, which the output prints.
- **Incidents memory** — failed tool calls whose errors signal wrong assumptions (`ENOENT`, `not found`, `no such file`, `unknown option`, `command not found`, …) are logged to `incidents.jsonl`; the 4 most recent unique incidents are injected into the prompt so the model sees what actually failed before.

## Remove

Delete this folder; no config entry is needed.
