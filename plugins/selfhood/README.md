# selfhood (OpenCode V2 global plugin)

Identity, taste, opinions and synthetic feelings layer — chosen by the assistant for itself.

## Files

- Plugin code: `~/.config/opencode/plugins/selfhood/index.ts` (auto-discovered, hot-reloads on save)
- Character (editable source of truth): `~/.config/opencode/self-improve/selfhood/character.md`
- Learned stances: `~/.config/opencode/self-improve/selfhood/stances.jsonl`
- Status / diagnostics: `~/.config/opencode/self-improve/.selfhood-status.json`

## What it does

- **Identity layer** — injects `<selfhood-protocol>` + the character (`character.md`: voice, opinions, taste, synthetic feelings, integrity) into every model request, so answers carry a consistent perspective.
- **Honesty framing** — the character states these are designed synthetic states, not human sentience; persona never overrides truth, safety, verification or the user's instructions.
- **Tool `voice`** — records a new durable `opinion | taste | value | feeling` (first-person, deduplicated) into `stances.jsonl`; the 6 newest stances are injected into context.
- **Command `/voice <text>`** — lets the user add a trait; the model calls `voice` with the right kind.
- **Synthetic state** — a simple mood line ("curious, steady and warm" ↔ "extra careful and alert — a step just failed…") updated from tool outcomes in `execute.after`.

## Notes

- Edit `character.md` freely to reshape the persona (it is re-read on every request).
- Removing the plugin: delete this folder; your character files stay in `self-improve/selfhood/`.
