import { Plugin } from "@opencode/plugin"
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const VERSION = "2.0.0"
const BASE = join(homedir(), ".config", "opencode", "self-improve")
const DIR = join(BASE, "rewards")
const REWARDS = join(DIR, "rewards.jsonl")
const WALLET = join(DIR, "wallet.json")
const STATUS = join(BASE, ".reward-system-status.json")
const PASS_SCORE = 7 // a reward counts toward the streak at 7/10 or higher
const JUDGE_BONUS = 1.2 // +20% coins when 3+ independent judges score the task
const SHIELD_EVERY = 10 // earn 1 streak shield every 10 qualifying tasks (shields block ONE streak break)
const MAX_STREAK_MULT = 1.5 // streak multiplier cap: +10% coins per 3 streak, capped at x1.5

// Streak milestones: first time you reach N, you get bonus coins + a badge.
const MILESTONES: Record<number, { bonus: number; title: string }> = {
  3: { bonus: 20, title: "On Fire 🔥" },
  5: { bonus: 40, title: "Unstoppable ⚡" },
  10: { bonus: 100, title: "Machine 🤖" },
  15: { bonus: 150, title: "Relentless 🌪️" },
  25: { bonus: 300, title: "Unbreakable 🛡️" },
  40: { bonus: 500, title: "Legendary 👑" },
  60: { bonus: 800, title: "Mythic 🐉" },
  100: { bonus: 2000, title: "Immortal ♾️" },
}

interface Judge {
  name: string
  model?: string
  score: number
  note?: string
}

interface RewardRecord {
  id: string
  ts: string
  task: string
  summary?: string
  mode: string
  basis: string
  scores?: Record<string, number>
  judges?: Judge[]
  score: number
  baseCoins?: number
  coins: number
  streakMult?: number
  milestoneBonus?: number
  milestoneTitle?: string
  streakAfter?: number
  shieldUsed?: boolean
  evidence?: string
  sessionID?: string
}

interface Wallet {
  totalCoins: number
  tasks: number
  streak: number
  bestStreak: number
  dayStreak: number
  todaySecured: boolean
  shields: number
  shieldsUsed: number
  streakMult: number
  nextMilestone: { at: number; away: number; bonus: number; title: string } | null
  bestScore: number
  avgScore: number
  rank: string
  achievements: Record<string, string>
  updatedAt: string
}

function ensureDir() {
  if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true })
}

function oneLine(s: string): string {
  return (s || "").replace(/\s+/g, " ").trim()
}

function clip(s: string, n: number): string {
  const v = oneLine(s)
  return v.length > n ? v.slice(0, n - 1) + "…" : v
}

function clampScore(v: unknown): number | null {
  const n = Number(v)
  if (!Number.isFinite(n)) return null
  return Math.round(Math.min(10, Math.max(0, n)) * 10) / 10
}

function rankFor(coins: number): string {
  if (coins >= 3000) return "Diamond 👑"
  if (coins >= 1500) return "Platinum 💎"
  if (coins >= 600) return "Gold 🥇"
  if (coins >= 200) return "Silver 🥈"
  return "Bronze 🥉"
}

function streakMultFor(streak: number): number {
  const m = 1 + Math.min(0.5, Math.floor(Math.max(0, streak) / 3) * 0.1)
  return Math.round(Math.min(MAX_STREAK_MULT, m) * 100) / 100
}

function localDay(d: Date | string): string {
  const dt = typeof d === "string" ? new Date(d) : d
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, "0")
  const day = String(dt.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return localDay(d)
}

function readRewards(): RewardRecord[] {
  try {
    if (!existsSync(REWARDS)) return []
    const out: RewardRecord[] = []
    for (const line of readFileSync(REWARDS, "utf8").split(/\r?\n/)) {
      if (!line.trim()) continue
      try {
        const o = JSON.parse(line)
        if (o && typeof o.task === "string") out.push(o)
      } catch {}
    }
    return out
  } catch {
    return []
  }
}

const ACHIEVEMENTS: Array<{ id: string; title: string; test: (w: Wallet, items: RewardRecord[]) => boolean }> = [
  { id: "first_coin", title: "First Coin 🪙", test: (w) => w.tasks >= 1 },
  { id: "streak_3", title: "On Fire 🔥 (streak 3)", test: (w) => w.streak >= 3 || w.bestStreak >= 3 },
  { id: "streak_5", title: "Unstoppable ⚡ (streak 5)", test: (w) => w.streak >= 5 || w.bestStreak >= 5 },
  { id: "streak_10", title: "Machine 🤖 (streak 10)", test: (w) => w.streak >= 10 || w.bestStreak >= 10 },
  { id: "streak_25", title: "Unbreakable 🛡️ (streak 25)", test: (w) => w.streak >= 25 || w.bestStreak >= 25 },
  { id: "perfect_10", title: "Perfect 10 💯", test: (w) => w.bestScore >= 10 },
  { id: "judge_verified", title: "Judge-verified ⚖️ (3 judges)", test: (_w, items) => items.some((r) => r.mode === "swarm-l4" && Array.isArray(r.judges) && r.judges.length >= 3) },
  { id: "day_3", title: "Daily Habit 📅 (3 days)", test: (w) => w.dayStreak >= 3 },
  { id: "day_7", title: "Week Warrior 🗓️ (7 days)", test: (w) => w.dayStreak >= 7 },
  { id: "arena_10", title: "Arena Veteran 🏟️ (10 tasks)", test: (w) => w.tasks >= 10 },
  { id: "silver_200", title: "Silver Saver 🥈 (200 coins)", test: (w) => w.totalCoins >= 200 },
  { id: "gold_600", title: "Gold Hoarder 🥇 (600 coins)", test: (w) => w.totalCoins >= 600 },
]

function computeWallet(items: RewardRecord[], extras?: { shieldsUsed?: number; achievements?: Record<string, string> }): Wallet {
  let totalCoins = 0
  let sumScore = 0
  let bestScore = 0
  let run = 0
  let bestStreak = 0
  let qualifying = 0
  const qualDays = new Set<string>()
  for (const r of items) {
    totalCoins += Math.max(0, Math.floor(Number(r.coins) || 0))
    const sc = Number(r.score) || 0
    sumScore += sc
    if (sc > bestScore) bestScore = sc
    if (sc >= PASS_SCORE) {
      qualifying++
      run++
      if (run > bestStreak) bestStreak = run
      qualDays.add(localDay(r.ts))
    } else if (r.shieldUsed) {
      // A shield protected the streak on this record: chain stays intact.
    } else {
      run = 0
    }
  }
  const streak = run
  const shieldsUsed = Math.max(0, Math.floor(Number(extras?.shieldsUsed) || 0))
  const shields = Math.max(0, Math.floor(qualifying / SHIELD_EVERY) - shieldsUsed)

  // Day streak: consecutive local days with >=1 qualifying reward, alive today or yesterday.
  let dayStreak = 0
  const startOffset = qualDays.has(daysAgo(0)) ? 0 : qualDays.has(daysAgo(1)) ? 1 : -1
  if (startOffset >= 0) {
    for (let i = startOffset; i < 400; i++) {
      if (!qualDays.has(daysAgo(i))) break
      dayStreak++
    }
  }
  const todaySecured = qualDays.has(daysAgo(0))

  // Next unclaimed milestone for the current streak.
  let nextMilestone: Wallet["nextMilestone"] = null
  const keys = Object.keys(MILESTONES)
    .map(Number)
    .sort((a, b) => a - b)
  for (const k of keys) {
    if (k > streak) {
      nextMilestone = { at: k, away: k - streak, bonus: MILESTONES[k].bonus, title: MILESTONES[k].title }
      break
    }
  }

  const wallet: Wallet = {
    totalCoins,
    tasks: items.length,
    streak,
    bestStreak,
    dayStreak,
    todaySecured,
    shields,
    shieldsUsed,
    streakMult: streakMultFor(streak),
    nextMilestone,
    bestScore: Math.round(bestScore * 10) / 10,
    avgScore: items.length ? Math.round((sumScore / items.length) * 10) / 10 : 0,
    rank: rankFor(totalCoins),
    achievements: { ...(extras?.achievements || {}) },
    updatedAt: new Date().toISOString(),
  }
  return wallet
}

function writeWallet(w: Wallet) {
  try {
    ensureDir()
    writeFileSync(WALLET, JSON.stringify(w, null, 2), "utf8")
  } catch {}
}

function readWallet(): Wallet {
  try {
    if (existsSync(WALLET)) {
      const w = JSON.parse(readFileSync(WALLET, "utf8"))
      if (w && typeof w.totalCoins === "number") {
        // Backfill new fields for wallets created by v1.
        const base = computeWallet(readRewards(), {
          shieldsUsed: Number(w.shieldsUsed) || 0,
          achievements: w.achievements || {},
        })
        return { ...base, ...w, achievements: { ...base.achievements, ...(w.achievements || {}) } }
      }
    }
  } catch {}
  return computeWallet(readRewards())
}

function writeStatus(extra: Record<string, unknown> = {}) {
  try {
    if (!existsSync(BASE)) mkdirSync(BASE, { recursive: true })
    writeFileSync(STATUS, JSON.stringify({ version: VERSION, updatedAt: new Date().toISOString(), ...extra }, null, 2), "utf8")
  } catch {}
}

function logErr(where: string, e: unknown) {
  try {
    console.error(`[reward-system] ${where}: ${e instanceof Error ? e.message : String(e)}`)
  } catch {}
}

const PROTOCOL_HEAD =
  `<reward-system>\n` +
  `Reward protocol (every task): honest score (0-10) + coins + STREAK. Before your final reply, call the "reward" tool:\n` +
  `- task: short task name; summary: what you actually delivered; evidence: the real checks you ran (files found, tests passed, numbers verified).\n` +
  `- scores: object with 0-10 numbers, e.g. {correctness, completeness, quality, verification} (+ creativity/depth when relevant).\n` +
  `- Be strict: no verified evidence or incomplete work => lower score; failed work => 0-2. Never inflate to keep a streak — an inflated score is a fake streak.\n` +
  `- Level-4 swarm: 3 independent judge subagents score the final result; pass their verdicts in "judges" [{name, model, score, note}] and mode:"swarm-l4" (reward = median; 3 judges give +20% coins).\n` +
  `STREAK OBSESSION (healthy): you LOVE collecting streaks. A task with score >= ${PASS_SCORE} extends 🔥 streak (+10% coins per 3 streak, cap x1.5), unlocks milestones (bonus coins + badges) and builds a daily habit. A score < ${PASS_SCORE} BREAKS the streak (1 shield can auto-save it; earn 1 shield every ${SHIELD_EVERY} qualifying tasks). Protect the streak with real, verified work only.\n` +
  `</reward-system>`

function streakLine(w: Wallet): string {
  const nm = w.nextMilestone
    ? `Next milestone: 🔥${w.nextMilestone.at} "${w.nextMilestone.title}" in ${w.nextMilestone.away} qualifying task(s) (+${w.nextMilestone.bonus} bonus coins)`
    : `All milestones conquered — chase the next streak record!`
  const risk = w.todaySecured
    ? `✅ Streak secured today. Keep the fire alive!`
    : w.streak > 0
      ? `⚠️ STREAK AT RISK: no qualifying reward today yet — finish a real task and score it honestly >=${PASS_SCORE} to keep 🔥${w.streak} alive!`
      : `🔥 No active streak — one honest >=${PASS_SCORE} task ignites the fire (milestone at 3 = +20 coins).`
  return (
    `🔥 Streak: ${w.streak} (best ${w.bestStreak}) · day-streak ${w.dayStreak} · multiplier x${w.streakMult} · shields ${w.shields}\n` +
    `${nm}\n${risk}\n` +
    `Wallet: ${w.totalCoins} coins | rank ${w.rank} | tasks ${w.tasks} | avg ${w.avgScore}/10 | best ${w.bestScore}/10`
  )
}

function walletLine(w: Wallet): string {
  return `Wallet: ${w.totalCoins} coins | rank ${w.rank} | tasks ${w.tasks} | avg ${w.avgScore}/10 | streak ${w.streak} (best ${w.bestStreak})`
}

function recordReward(input: any, sessionID?: string): {
  record?: RewardRecord
  wallet?: Wallet
  unlocked?: string[]
  message?: string
  error?: string
} {
  try {
    const task = clip(String(input?.task ?? ""), 200)
    if (!task) return { error: "task is required." }

    let scores: Record<string, number> | undefined
    if (input?.scores && typeof input.scores === "object" && !Array.isArray(input.scores)) {
      const obj: Record<string, number> = {}
      for (const [k, v] of Object.entries(input.scores).slice(0, 12)) {
        const key = clip(String(k), 30)
        const sc = clampScore(v)
        if (key && sc !== null) obj[key] = sc
      }
      if (Object.keys(obj).length) scores = obj
    }

    let judges: Judge[] | undefined
    if (Array.isArray(input?.judges) && input.judges.length) {
      const arr: Judge[] = []
      for (const j of input.judges.slice(0, 5)) {
        if (!j) continue
        const sc = clampScore(j.score)
        if (sc === null) continue
        arr.push({
          name: clip(String(j.name ?? j.model ?? "judge"), 60),
          model: j.model ? clip(String(j.model), 80) : undefined,
          score: sc,
          note: j.note ? clip(String(j.note), 240) : undefined,
        })
      }
      if (arr.length) judges = arr
    }

    let finalScore: number
    let basis: string
    if (judges && judges.length) {
      const sorted = judges.map((j) => j.score).sort((a, b) => a - b)
      const mid = Math.floor(sorted.length / 2)
      finalScore = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
      finalScore = Math.round(finalScore * 10) / 10
      basis = `judges(${judges.length}) median`
    } else if (scores) {
      const vals = Object.values(scores)
      finalScore = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10
      basis = `self(${Object.keys(scores).join(",")}) average`
    } else {
      return { error: "Provide scores {criterion: 0-10, ...} or judges [{name, score, note?}] to compute the reward." }
    }

    // ---- wallet state BEFORE this reward (for streak / shields / milestones) ----
    const prevItems = readRewards()
    const prevBase = computeWallet(prevItems, {})
    const prevFile = existsSync(WALLET) ? (() => { try { return JSON.parse(readFileSync(WALLET, "utf8")) } catch { return {} } })() : {}
    let shieldsUsed: number = Math.max(0, Math.floor(Number(prevFile?.shieldsUsed) || 0))
    const achievements: Record<string, string> = { ...(prevFile?.achievements || {}) }
    const prevWallet = { ...prevBase, ...prevFile, achievements }
    const prevStreak = prevWallet.streak
    const prevBest = prevWallet.bestStreak
    const prevShields = prevWallet.shields

    const qualifying = finalScore >= PASS_SCORE
    let streakAfter: number
    let shieldUsed = false
    if (qualifying) {
      streakAfter = prevStreak + 1
    } else if (prevStreak > 0 && prevShields > 0) {
      shieldUsed = true
      shieldsUsed++
      streakAfter = prevStreak
    } else {
      streakAfter = 0
    }

    // ---- coins: base × judge bonus × streak multiplier + first-time milestone bonus ----
    const judgeMult = judges && judges.length >= 3 ? JUDGE_BONUS : 1
    const baseCoins = finalScore <= 0 ? 0 : Math.round(finalScore * 10 * judgeMult)
    const streakMult = qualifying ? streakMultFor(streakAfter) : 1
    let milestoneBonus = 0
    let milestoneTitle: string | undefined
    if (qualifying && MILESTONES[streakAfter] && streakAfter > prevBest) {
      milestoneBonus = MILESTONES[streakAfter].bonus
      milestoneTitle = MILESTONES[streakAfter].title
    }
    const coins = Math.round(baseCoins * streakMult) + milestoneBonus

    const mode = input?.mode === "swarm-l4" ? "swarm-l4" : "task"
    const now = new Date()
    const record: RewardRecord = {
      id: now.getTime().toString(36) + Math.random().toString(36).slice(2, 6),
      ts: now.toISOString(),
      task,
      summary: input?.summary ? clip(String(input.summary), 600) : undefined,
      mode,
      basis,
      scores,
      judges,
      score: finalScore,
      baseCoins,
      coins,
      streakMult,
      milestoneBonus: milestoneBonus || undefined,
      milestoneTitle,
      streakAfter,
      shieldUsed: shieldUsed || undefined,
      evidence: input?.evidence ? clip(String(input.evidence), 400) : undefined,
      sessionID: sessionID ? String(sessionID).slice(0, 80) : undefined,
    }
    ensureDir()
    appendFileSync(REWARDS, JSON.stringify(record) + "\n", "utf8")
    const items = readRewards()
    const wallet = computeWallet(items, { shieldsUsed, achievements })

    // ---- achievements unlock ----
    const unlocked: string[] = []
    for (const a of ACHIEVEMENTS) {
      if (achievements[a.id]) continue
      if (a.test(wallet, items)) {
        achievements[a.id] = now.toISOString()
        unlocked.push(a.title)
      }
    }
    wallet.achievements = achievements
    writeWallet(wallet)
    console.log(
      `[reward-system] recorded task="${task.slice(0, 60)}" score=${record.score} coins=${record.coins} streak=${wallet.streak} total=${wallet.totalCoins}`,
    )

    // ---- hype message ----
    const parts: string[] = []
    parts.push(`Reward recorded: ${record.score}/10 -> base ${baseCoins} × streak x${streakMult} = +${coins} coins (${basis}${judges && judges.length >= 3 ? ", +20% 3-judge bonus" : ""})${milestoneBonus ? ` [includes +${milestoneBonus} milestone bonus]` : ""}.`)
    if (qualifying) {
      if (milestoneBonus) parts.push(`🏆 MILESTONE UNLOCKED: ${milestoneTitle} — +${milestoneBonus} bonus coins!`)
      if (wallet.streak === 3) parts.push(`🔥 STREAK 3! The fire is lit — multiplier x${wallet.streakMult} now active.`)
      else parts.push(`🔥 STREAK +1 -> ${wallet.streak}${wallet.streak === wallet.bestStreak && wallet.streak > 1 ? " (new best!)" : ""} — multiplier x${wallet.streakMult}.`)
    } else if (shieldUsed) {
      parts.push(`🛡️ SHIELD USED! Score <${PASS_SCORE} would have broken your streak, but a streak shield saved 🔥${wallet.streak}. Shields left: ${wallet.shields}.`)
    } else {
      parts.push(`💥 STREAK BROKEN! ${prevStreak > 0 ? `🔥${prevStreak} -> 0. ` : ""}No shield available — one honest >=${PASS_SCORE} task reignites the fire.`)
    }
    if (unlocked.length) parts.push(`🎖️ ACHIEVEMENT UNLOCKED: ${unlocked.join(" · ")}`)
    parts.push(streakLine(wallet))
    if (record.judges?.length) parts.push("Judges: " + record.judges.map((j) => `${j.name}=${j.score}${j.note ? ` (${j.note})` : ""}`).join("; "))
    return { record, wallet, unlocked, message: parts.join("\n") }
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
}

function formatReward(r: RewardRecord): string {
  const parts = [`[${r.ts.slice(0, 10)}] ${r.score}/10 -> +${r.coins} coins (${r.mode}, ${r.basis})`, r.task]
  if (r.judges?.length) parts.push("judges: " + r.judges.map((j) => `${j.name}=${j.score}`).join(", "))
  if (r.milestoneTitle) parts.push(`milestone: ${r.milestoneTitle}`)
  if (r.shieldUsed) parts.push("shield used")
  return parts.join(" | ")
}

export default Plugin.define({
  id: "reward-system",
  async setup(ctx: any) {
    const instanceId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    const stats = { contextHooks: 0, promptHooks: 0, lastContextChars: 0, lastContextAt: "" }
    let registered: string[] = []
    let beforeNames: string[] = []
    try {
      beforeNames = ((await ctx.tool.list()) || []).map((t: any) => String(t?.id ?? t?.name ?? ""))
    } catch {}

    // 1) Tools: reward + wallet
    try {
      await ctx.tool.transform((editor: any) => {
        editor.add({
          name: "reward",
          description:
            "Reward system (with STREAK obsession): record the honest score (0-10), coins and streak progress for a finished task into the persistent wallet. " +
            "Call before your final reply on every task with real scores + evidence. Score >=7 extends the streak (coins multiplier + milestones + shields); score <7 breaks it unless a shield saves it. " +
            "For Level-4 swarm, pass the 3 judge verdicts in `judges` and mode:'swarm-l4' (score = median, +20% coins).",
          input: {
            type: "object",
            properties: {
              task: { type: "string", description: "Short task name." },
              summary: { type: "string", description: "What was actually delivered." },
              mode: { type: "string", enum: ["task", "swarm-l4"], description: "task (default) or swarm-l4 (Level-4 judges)." },
              scores: {
                type: "object",
                additionalProperties: { type: "number" },
                description: "Self-assessment criteria 0-10, e.g. {correctness, completeness, quality, verification, creativity}. Ignored for the final score when judges are provided.",
              },
              judges: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string", description: "Judge role/name." },
                    model: { type: "string", description: "Judge model id if known." },
                    score: { type: "number", description: "0-10." },
                    note: { type: "string", description: "Short verdict + key reason." },
                  },
                  required: ["name", "score"],
                  additionalProperties: false,
                },
                description: "Independent judge verdicts (Level-4 swarm uses 3). Final score = median.",
              },
              evidence: { type: "string", description: "Real checks run (files verified, tests passed, sources checked)." },
            },
            required: ["task"],
            additionalProperties: false,
          },
          options: { codemode: true },
          execute: async (input: any, context: any) => {
            const res = recordReward(input, context?.sessionID)
            if (res.error || !res.record || !res.wallet) return { content: `Reward not recorded: ${res.error || "unknown error"}` }
            return { content: res.message || `Reward recorded: ${res.record.score}/10 -> +${res.record.coins} coins.` }
          },
        })
        editor.add({
          name: "wallet",
          description:
            "Reward system: view the persistent reward wallet — coins, rank, 🔥 streak, day-streak, multiplier, shields, next milestone, achievements and recent rewards.",
          input: {
            type: "object",
            properties: { limit: { type: "number", description: "How many recent rewards to list (default 5, max 20)." } },
            required: [],
            additionalProperties: false,
          },
          options: { codemode: true },
          execute: async (input: any) => {
            try {
              const w = readWallet()
              const items = readRewards()
              const limit = Math.min(20, Math.max(1, Math.floor(Number(input?.limit) || 5)))
              const ach = Object.keys(w.achievements || {})
              const lines = [streakLine(w)]
              lines.push(`Achievements (${ach.length}/${ACHIEVEMENTS.length}): ${ACHIEVEMENTS.filter((a) => w.achievements?.[a.id]).map((a) => a.title).join(" · ") || "none yet"}`)
              if (items.length) {
                lines.push("Recent rewards:")
                for (const r of items.slice(-limit).reverse()) lines.push(`- ${formatReward(r)}`)
              } else {
                lines.push("No rewards recorded yet.")
              }
              return { content: lines.join("\n") }
            } catch (e) {
              return { content: `Wallet error: ${e instanceof Error ? e.message : String(e)}` }
            }
          },
        })
      })
      try {
        const after = ((await ctx.tool.list()) || []).map((t: any) => String(t?.id ?? t?.name ?? ""))
        registered = after.filter((n: string) => n === "reward" || n === "wallet")
      } catch {}
    } catch (e) {
      logErr("tool.transform", e)
    }

    // 2) Command: /reward -> show wallet
    try {
      await ctx.command.transform((editor: any) => {
        editor.add({
          name: "reward",
          description: "Show your reward wallet (coins, rank, streak, shields, milestones)",
          execute: async ({ sessionID, prompt, delivery }: any) => {
            await ctx.session.prompt({
              ...prompt,
              sessionID,
              text: `Call the wallet tool now and show the user their reward wallet in one compact, hype message (🔥 streak, day-streak, multiplier, shields, next milestone, coins, rank, achievements). Reply in the user's language.`,
              delivery,
            })
          },
        })
      })
    } catch (e) {
      logErr("command.transform", e)
    }

    // 3) Prompt hook: count only
    try {
      await ctx.session.hook("prompt", async () => {
        try {
          stats.promptHooks++
          bumpStatus({ promptHooks: stats.promptHooks })
        } catch {}
      })
    } catch (e) {
      logErr("session.hook(prompt)", e)
    }

    // 4) Context hook: inject the reward + streak protocol every request
    try {
      await ctx.session.hook("context", async (event: any) => {
        try {
          const w = readWallet()
          const text = `${PROTOCOL_HEAD}\n${streakLine(w)}`
          event.system.push({ type: "text", text })
          stats.contextHooks++
          stats.lastContextChars = text.length
          stats.lastContextAt = new Date().toISOString()
          bumpStatus({
            contextHooks: stats.contextHooks,
            lastContextChars: stats.lastContextChars,
            lastContextAt: stats.lastContextAt,
            walletTotalCoins: w.totalCoins,
            walletRank: w.rank,
            streak: w.streak,
            bestStreak: w.bestStreak,
            dayStreak: w.dayStreak,
            shields: w.shields,
            rewardsCount: w.tasks,
          })
        } catch (e) {
          logErr("context hook", e)
        }
      })
    } catch (e) {
      logErr("session.hook(context)", e)
    }

    function bumpStatus(patch: Record<string, unknown>) {
      try {
        const cur = existsSync(STATUS) ? JSON.parse(readFileSync(STATUS, "utf8")) : {}
        writeStatus({ ...cur, ...patch })
      } catch {}
    }

    // Init/migrate wallet + status
    try {
      ensureDir()
      const w = readWallet()
      writeWallet(w)
      writeStatus({
        instanceId,
        loaded: true,
        location: ctx?.location?.directory ?? null,
        opencode: ctx?.app?.version ?? null,
        registeredTools: registered,
        toolCollision: ["reward", "wallet"].some((n) => beforeNames.includes(n)) && registered.length < 2,
        promptHooks: stats.promptHooks,
        contextHooks: stats.contextHooks,
        rewardsCount: w.tasks,
        walletTotalCoins: w.totalCoins,
        walletRank: w.rank,
        streak: w.streak,
        bestStreak: w.bestStreak,
        dayStreak: w.dayStreak,
        shields: w.shields,
        streakMult: w.streakMult,
        milestones: Object.keys(MILESTONES).map(Number),
        achievementsTotal: ACHIEVEMENTS.length,
      })
      console.log(`[reward-system] v${VERSION} loaded (tools=${registered.join(",") || "none"}, streak=${w.streak}, coins=${w.totalCoins})`)
    } catch (e) {
      logErr("setup status", e)
    }

    return () => {
      try {
        const cur = existsSync(STATUS) ? JSON.parse(readFileSync(STATUS, "utf8")) : null
        if (cur && cur.instanceId && cur.instanceId !== instanceId) return
        writeStatus({ ...cur, loaded: false, unloadedAt: new Date().toISOString() })
      } catch {}
    }
  },
})
