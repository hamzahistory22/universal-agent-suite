# super-brainstorm (OpenCode V2 global plugin) — v2.0.0

**Brain Storm SUPER OP** — 4 levels of brainstorming, from a fast one-pass answer up to a MAX-reasoning multi-agent overdrive.

## Levels

| Level | Name | What happens |
|---|---|---|
| 1 | Normal | One fast pass: restate goal, 8-10 ideas, top 3, best recommendation + first step. Low tokens. |
| 2 | Deep | Multi-pass: frame/assumptions → 20+ ideas across lenses → critique → hybrids → score → pre-mortem → recommendation. Burns more tokens. |
| 3 | Swarm | Spawns 3 independent subagents in parallel (Creative Visionary, Analytical Skeptic, Pragmatic Builder), waits for all 3, then synthesizes ONE SUPER OP result. |
| 4 | **OVERDRIVE MAX** | **Explicit user command only.** Power tier `weak` (3 workers) / `medium` (6) / `max` (9, default) — 3 teams: **Creative (إبداعي)**, **Review (مراجعة)**, **Detail Audit (تدقيق تفاصيل)**. All workers get the same task, see each other's outputs through an orchestrator blackboard, and iterate **3 loops** (independent → cross-pollination → convergence). Then **3 independent judge subagents** research, verify and score the synthesis (0-10), and the orchestrator records the reward (median score + coins, +20% for 3 judges). Mega tokens allowed. |

## How Level 4 is activated (hard lock)

- Command: `/brainstorm 4 [weak|medium|max] <topic>` (or `/brainstorm overdrive ...`, `/brainstorm لفل 4 ...`).
- Or an explicit user order in a normal message: «لفل 4 ...» / «مستوى 4 ...» / "level 4 ..." / «اوفردرايف ...» with a power word (`ضعيف` / `متوسط` / `ماكس`; default `max`).
- The `brainstorm` tool **refuses** `level: 4` unless the user explicitly ordered it in that session (`status: level4Locked=true`, `level4Blocked` counter). Generic words like "براين ستورم" or "سوارم" never activate Level 4. Negative/question phrases («ايش يعني لفل 4»، «لا تشغل لفل 4») do not activate it.

## Models for Level 4 (verified free models on the `opencode` provider)

Each worker is spawned with `subagent({agent:"general", model:"<provider/model#variant>", ...})`; highest reasoning variant per model:
`opencode/muse-ember-1.1-free#max`, `opencode/deepseek-v4.1-flash-free#max`, `opencode/nemotron-3.5-super-vl-free#xhigh`, `opencode/hy4-flash-free#high`, `opencode/flint-v1.1-free`, `opencode/big-pickle`, `opencode/iceman-free`, `opencode/mimo-v2.6-flash-free`, `opencode/nemotron-3.5-lightning-free`.
Judges use 3 different strong models. If a modeled spawn fails, the protocol retries without `model` (child inherits the parent session model) and asks it for MAX effort.

## Limits & facts

- No documented hard cap on the number of subagents; built-in `general` subagents **cannot** spawn further subagents, so teams are flat — the orchestrator spawns everyone and relays peers' outputs via follow-up messages to the same sessionIDs.
- Probe test on 2026-12-27: 6 parallel subagents on 6 different models (including variants `#max`, `#xhigh`, `#high`) all replied correctly.

## Files & integration

- Plugin code: `~/.config/opencode/plugins/super-brainstorm/index.ts` (auto-discovered, hot-reloads).
- Status: `~/.config/opencode/self-improve/.super-brainstorm-status.json`
- Usage log: `~/.config/opencode/self-improve/brainstorm-log.jsonl`
- Tools: `brainstorm({topic, level, power?})`; command `/brainstorm`; prompt & context hooks for auto levels 1-3.
- Level 4 records its final score/coins through the paired **reward-system** plugin (`reward` tool, `mode:"swarm-l4"`, 3 `judges`).
