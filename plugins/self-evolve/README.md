# self-evolve (OpenCode V2 global plugin) — v2.0.0

A local plugin that makes the assistant learn from its mistakes, recall past lessons, auto-load matching skills, and apply a mastery protocol (think → route skills → ground → verify → self-review → learn) on every request.

v2.0.0 adds the **CRUCIBLE loop** (scar → rule → outcome): mistakes are distilled into trigger-bound pre-flight rules that are injected only when relevant, then promoted or retired by observed recurrence.

## Files

- Plugin code: `~/.config/opencode/plugins/self-evolve/index.ts` (auto-discovered, hot-reloads on save)
- Lessons (append-only source of truth): `~/.config/opencode/self-improve/lessons.jsonl`
- Human-readable mirror: `~/.config/opencode/self-improve/LESSONS.md`
- Training rules (source of truth): `~/.config/opencode/self-improve/training-rules.json`
- Training rules mirror: `~/.config/opencode/self-improve/TRAINING_RULES.md`
- Training event log (JSONL: created/injected/recurred/promoted/retired/helped/new_error/correction): `~/.config/opencode/self-improve/training-events.jsonl`
- Status / diagnostics: `~/.config/opencode/self-improve/.self-evolve-status.json`
- Hand-written permanent rules `~/.config/opencode/self-improve/RULES.md` are **never** touched by this plugin.

## What it does

- **Mastery protocol** — injected into every model request via the `context` hook (bounded size): plan first, route scripts/skills automatically, verify facts, run real checks before claiming success, do an adversarial self-review, follow matched pre-flight rules, record durable lessons, report only real numbers.
- **CRUCIBLE training rules (trigger-bound):**
  - Each rule = imperative text (≤200 chars) + trigger keywords (≤12) + outcome counters.
  - Rules are selected only when a trigger matches the current request (max 5 per request; no newest-fill padding). Rendered as a `Pre-flight rules` checklist.
  - Injection is counted once per user turn (not per model loop step).
  - `active` + injected ≥ 2 with 0 recurrences → `proven`. `recurred` ≥ 3, or ≥ 2 and ≥ injected → `retired`. Live set capped at 30 (weakest evicted).
  - Recurrence signal: a failed tool call whose tool/error/input matches an existing rule's triggers, or a detected user correction matching a rule injected in that session within 20 min → logs `recurred` on the rule instead of creating a duplicate lesson.
  - Unmatched tool errors log a `new_error` event + a `mistake` lesson (denominator for honest stats).
- **Relevant lessons** — injects up to 7 keyword-relevant lessons (plus the freshest mistakes/corrections/preferences) into each request.
- **Tools:** `learn` (record a `lesson | mistake | correction | note | preference`, deduplicated), `recall` (search/list lessons), `rule` (add/update/retire/helped/list/test — `test` simulates which rules would inject for a sample query), `train_stats` (honest metrics + limits).
- **Commands:** `/learn <text>` records a lesson; `/debrief` reviews recent lessons and distills up to 5 trigger-bound rules.
- **Automatic capture** — failed tool calls auto-log as `mistake` lessons (or `recurred` on a matching rule); user corrections (Arabic + English cue phrases, excluding "I didn't understand" questions) auto-log as `correction` lessons.
- **Skill routing** — scans installed skills on disk (~233 indexed) + live server skills. Skills validated by the server for this location are **auto-attached**; other matches are injected as suggestions for the model to load with the `skill` tool.
- **Hot-reload safety** — each setup gets an `instanceId`; cleanup only writes `loaded:false` if the status file still belongs to that instance.

## Honest limits

- No model weight updates: everything here is external memory + prompt/context engineering + hooks.
- Metrics are local observations only; `injected > 0 && recurred == 0` is weak evidence, not proof of causation or general capability gain. Directional until n is large.

## Notes

- Lesson types: `lesson`, `mistake`, `correction`, `note`, `preference`.
- Removing the plugin: delete this folder (no config entry is needed). Training data stays in `self-improve/`.
- Paired with `@tarquinen/opencode-dcp` (context pruning) configured in `opencode.json` → `plugins`.
