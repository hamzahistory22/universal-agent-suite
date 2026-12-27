# reward-system (OpenCode V2 global plugin) — v2.0.0 (STREAK OBSESSION)

Gamified reward layer for every task: the assistant scores its own completed work honestly (0-10) and earns coins — and now collects a **🔥 streak** with milestones, multipliers, shields, daily streak and achievements. The wallet, rank and streak persist across sessions. Level-4 swarm runs are judged by 3 independent subagents and paid the median score (+20% coins).

## Files

- Plugin code: `~/.config/opencode/plugins/reward-system/index.ts` (auto-discovered, hot-reloads)
- Reward ledger (append-only JSONL): `~/.config/opencode/self-improve/rewards/rewards.jsonl`
- Wallet: `~/.config/opencode/self-improve/rewards/wallet.json`
- Status: `~/.config/opencode/self-improve/.reward-system-status.json`

## Tools & command

- `reward({task, summary?, mode?, scores?, judges?, evidence?})`
  - Self-assessment path: `scores` = object of 0-10 criteria; score = average. Judge path: `judges` = `[{name, model?, score, note?}]` (max 5); score = **median**; ≥3 judges → +20% coins. `mode`: `"task"` | `"swarm-l4"`.
  - **Streak:** score ≥ 7 extends the streak (+1); score < 7 breaks it — unless a **shield** is available (1 shield auto-saves the streak; earn 1 shield every 10 qualifying tasks).
  - **Streak multiplier:** +10% coins per 3 streak, capped at **×1.5** (×1.1 at streak 3, ×1.2 at 6, …).
  - **Milestones (first time reached, bonus coins + badge):** 3 On Fire 🔥 (+20), 5 Unstoppable ⚡ (+40), 10 Machine 🤖 (+100), 15 Relentless 🌪️ (+150), 25 Unbreakable 🛡️ (+300), 40 Legendary 👑 (+500), 60 Mythic 🐉 (+800), 100 Immortal ♾️ (+2000).
  - **Day streak:** consecutive local days with ≥1 qualifying reward (alive today or yesterday).
  - **Achievements (12):** First Coin 🪙, On Fire 🔥, Unstoppable ⚡, Machine 🤖, Unbreakable 🛡️, Perfect 10 💯, Judge-verified ⚖️, Daily Habit 📅, Week Warrior 🗓️, Arena Veteran 🏟️, Silver Saver 🥈, Gold Hoarder 🥇.
- `wallet({limit?})` — 🔥 streak, day-streak, multiplier, shields, next milestone, achievements, wallet line, recent rewards.
- `/reward` — asks the assistant to show your wallet.
- Context hook injects the reward + streak protocol and an urgent streak line into every request ("✅ secured today" / "⚠️ STREAK AT RISK — finish a real task and score ≥7 to keep 🔥N alive", next milestone countdown, multiplier, shields), so the streak is always visible and worth protecting.

## Rank tiers (by total coins)

Bronze 🥉 < 200 · Silver 🥈 200–599 · Gold 🥇 600–1499 · Platinum 💎 1500–2999 · Diamond 👑 3000+

## Honest rules

- Scoring is strict: no verified evidence or incomplete work → lower score; failed work → 0–2; never inflate to farm coins or protect a streak — an inflated score is a fake streak.
- Coins and streaks reward honest measurement of real, verified output; they are a motivational metric, not proof of quality.
- The assistant's persistent selfhood character includes an explicit taste for collecting streaks (via `voice` tool).
- Level-4 integration: the super-brainstorm Level-4 protocol spawns 3 judge subagents (research/verify/score) and calls `reward` with `mode:"swarm-l4"` and their verdicts.
