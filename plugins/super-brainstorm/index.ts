import { Plugin } from "@opencode/plugin"
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const VERSION = "2.0.0"
const BASE = join(homedir(), ".config", "opencode", "self-improve")
const STATUS = join(BASE, ".super-brainstorm-status.json")
const LOG = join(BASE, "brainstorm-log.jsonl")
const ACTIVE_MS = 90 * 60 * 1000

// ---------- levels & power tiers ----------

type Power = "weak" | "medium" | "max"
const POWERS: Power[] = ["weak", "medium", "max"]
const POWER_WORKERS: Record<Power, number> = { weak: 3, medium: 6, max: 9 }
const POWER_NOTE: Record<Power, string> = {
  weak: "weak — 1 worker per team (3 workers), full 3 loops, 3 judges",
  medium: "medium — 2 workers per team (6 workers), full 3 loops, 3 judges",
  max: "max — 3 workers per team (9 workers), full 3 loops, 3 judges, deepest reasoning + mega tokens",
}

// Verified available free models on the opencode provider (probed 2026-12-27: all responded).
// Highest reasoning variant per model: muse#max, deepseek#max, nemotron-vl#xhigh, hy4#high; others have no variants.
const L4_MODELS = [
  "opencode/muse-ember-1.1-free#max",
  "opencode/deepseek-v4.1-flash-free#max",
  "opencode/nemotron-3.5-super-vl-free#xhigh",
  "opencode/hy4-flash-free#high",
  "opencode/flint-v1.1-free",
  "opencode/big-pickle",
  "opencode/iceman-free",
  "opencode/mimo-v2.6-flash-free",
  "opencode/nemotron-3.5-lightning-free",
]
const L4_JUDGE_MODELS = [
  "opencode/muse-ember-1.1-free#max",
  "opencode/nemotron-3.5-super-vl-free#xhigh",
  "opencode/deepseek-v4.1-flash-free#max",
]

const LEVEL_NAMES: Record<number, string> = {
  1: "Normal",
  2: "Deep (more thinking, more tokens)",
  3: "Swarm (3 independent subagents + synthesis)",
  4: "OVERDRIVE MAX (3 teams × 3 loops + 3 judges; explicit order only)",
}

function normPower(v: unknown): Power {
  const s = String(v ?? "").toLowerCase().trim()
  if (["weak", "ضعيف", "خفيف", "low"].includes(s)) return "weak"
  if (["medium", "متوسط", "mid", "med"].includes(s)) return "medium"
  if (["max", "ماكس", "maximum", "اقصى", "أقصى", "كامل", "full", "high"].includes(s)) return "max"
  return "max"
}

function levelPrompt(level: number, topic: string, power: Power = "max"): string {
  const t = topic.trim() || "(no topic given yet — ask the user for the idea/question to brainstorm, then run the process)"
  const header = `<super-brainstorm level="${level}" name="${LEVEL_NAMES[level] || "Normal"}"${level === 4 ? ` power="${power}"` : ""}>\nTopic: ${t}\n</super-brainstorm>\n\n`
  if (level === 4) {
    const n = POWER_WORKERS[power]
    const perTeam = n / 3
    return (
      header +
      `You are the ORCHESTRATOR of LEVEL 4 OVERDRIVE — the strongest mode; the user explicitly ordered it. Token budget is NOT a concern (mega tokens allowed): maximize reasoning depth, rigor and originality. Never rush, never fake agent output, never skip a loop. If something fails, report it plainly.\n\n` +
      `POWER TIER: ${POWER_NOTE[power]}.\n` +
      `Team size for this run: EXACTLY ${n} worker subagents (${perTeam} per team) + 3 judge subagents. General subagents CANNOT spawn subagents — YOU spawn every worker flat and coordinate them yourself.\n\n` +
      `THREE TEAMS (all work on the SAME task, different lenses):\n` +
      `- CREATIVE (إبداعي): bold original ideas, unexpected angles, reframing, "what if" leaps, names/stories/hooks/design; no premature filtering.\n` +
      `- REVIEW / مراجعة (critical review): correctness, logic, feasibility, risks, overclaims, missing requirements, weakest assumptions, quality bar.\n` +
      `- DETAIL AUDIT / تدقيق تفاصيل: facts and numbers, sources, edge cases, constraints, contradictions, exact names/paths/commands, verification evidence.\n\n` +
      `MODELS — pass the \`model\` parameter on each subagent call (these free models were verified working; use the highest reasoning variant). Assign them round-robin to workers: ${L4_MODELS.join(", ")}. ` +
      `Judges use: ${L4_JUDGE_MODELS.join(", ")}. If spawning a child with a model fails, retry that spawn WITHOUT \`model\` (the child inherits the parent model = same model as you) and add "MAX EFFORT: think as deeply as possible and spend maximum reasoning tokens" to its prompt. Report any model fallbacks in the final answer.\n\n` +
      `PROTOCOL — 3 LOOPS (mandatory, sequential, all ${n} workers participate in each loop):\n` +
      `LOOP 1 — INDEPENDENT WORK: spawn all ${n} workers IN PARALLEL (same turn, one subagent call each, agent:"general", description naming team+role+model). Each prompt: the task, its team and role number, "think very deeply at maximum effort", and ask for a structured brief: key claims (with evidence/uncertainty), 5-10 concrete ideas/findings, top picks, risks and open questions. Workers must NOT see peers' outputs in this loop. Wait for ALL to return; keep every sessionID.\n` +
      `LOOP 2 — CROSS-POLLINATION: compile a shared BLACKBOARD: every worker's brief (condensed but faithful: key ideas, disagreements, open questions, strongest evidence) + your map of conflicts. Send EACH worker a follow-up (subagent tool with the SAME sessionID) containing the blackboard and: "Revise/extend your work: build on peers' best points, attack weak points, resolve disagreements, add what others missed — keep your team lens." Wait for ALL.\n` +
      `LOOP 3 — CONVERGENCE: compile blackboard v2 (updated positions, remaining conflicts, best candidate answer). Send EACH worker a third follow-up: "Final pass: converge on the strongest answer, stress-test it from your lens, list unresolved disagreements, give your final top contribution and confidence." Wait for ALL.\n\n` +
      `ORCHESTRATOR SYNTHESIS: merge the three loops into ONE final answer: the strongest synthesis of ideas, an evidence table, risks + mitigations, explicitly listed disagreements, and concrete next steps. Credit which team/model contributed what. Do not dump raw outputs.\n\n` +
      `3-JUDGE PANEL (mandatory): spawn 3 NEW independent judge subagents IN PARALLEL (agent:"general", the judge models above). Give each judge: the task, your final synthesis draft, and the evidence. Tell each: "Independently research, verify and check the result (facts, sources, logic, constraints) — do not trust claims blindly — then score 0-10 on correctness, depth, creativity, feasibility, clarity/risk and return: overall score 0-10, coin recommendation, and a short note." Judges must not see each other's verdicts. Wait for all 3.\n\n` +
      `REWARD: call the reward tool with {task, summary, mode:"swarm-l4", judges:[{name, model, score, note}...], evidence}. In your final reply show: the reward score (median of 3 judges), coins earned, and the wallet line. Write the final reply in the user's language.`
    )
  }
  if (level === 3) {
    return (
      header +
      `You are the ORCHESTRATOR of a 3-agent brainstorming swarm. You MUST actually spawn 3 independent subagents IN PARALLEL (call the subagent tool 3 times in the same turn, agent "general"), wait for all 3 results, then synthesize. Never simulate or invent subagent output; if spawning fails, report it and fall back to doing the three lenses yourself explicitly labelled.\n\n` +
      `Subagent 1 — CREATIVE VISIONARY: challenge every assumption; generate bold, unusual, original ideas; no feasibility filtering; aim for 8-10 ideas and 2-3 "crazy but smart" concepts.\n` +
      `Subagent 2 — ANALYTICAL SKEPTIC: stress-test the topic from first principles; look for hidden risks, failure modes, cost, evidence, what could make the idea fail or be illegal/unsafe; propose what must be true for success; generate 5-8 grounded options and red flags.\n` +
      `Subagent 3 — PRAGMATIC BUILDER: design the simplest, strongest executable version; concrete steps, resources, timeline, trade-offs, what to ship first; generate 5-8 practical ideas and an MVP path.\n` +
      `Each subagent must work INDEPENDENTLY: give it the topic, its lens, the instruction to think deeply and return: key insights, 5-10 ideas, top 2 picks, risks/assumptions. Do NOT show them each other's answers.\n\n` +
      `After all 3 return, YOU synthesize:\n` +
      `1) Map where the three agree / disagree (overlaps, contradictions, blind spots).\n` +
      `2) Merge and upgrade the best ideas into hybrids; discard weak or unsafe ones with a reason.\n` +
      `3) Score the finalists on impact, feasibility, originality, risk (brief table).\n` +
      `4) Deliver the SUPER OP result: the strongest combined concept(s), concrete execution plan, key risks + mitigations, and one clear recommendation as the single best idea or synthesis.\n` +
      `5) State briefly which ideas came from which lens and cite the subagents' strongest points. Be decisive — don't dump raw ideas without a synthesis.`
    )
  }
  if (level === 2) {
    return (
      header +
      `You are in DEEP BRAINSTORM mode. Think harder and spend more tokens than a normal answer: do NOT rush to the first plausible answer.\n` +
      `Run these passes internally (show the distilled result, not raw rambling):\n` +
      `A) Frame: restate the real problem, goal, constraints, assumptions, and what "success" looks like; note ambiguities.\n` +
      `B) Diverge: generate 20+ ideas across multiple lenses — first-principles, inversion (how to make it fail), constraint removal, analogies from other fields, combine two unrelated ideas, 10x scale, 1/10 scale, extreme simplicity.\n` +
      `C) Critique: cluster ideas; attack each cluster for feasibility, risks, cost, originality, hidden assumptions; kill weak ones and say why.\n` +
      `D) Combine: build 3-5 strong hybrid finalists by merging the best parts.\n` +
      `E) Decide: score finalists on impact / feasibility / originality / risk, pick ONE best recommendation (with runner-up), pre-mortem the top choice (what would make it fail), and give a concrete next-step plan.\n` +
      `Output: framing (short), finalists table, best recommendation + why, risks + mitigations, next steps. Be specific and critical, not generic. If research is needed, use your tools to check facts and mark unverified claims.`
    )
  }
  return (
    header +
    `You are in NORMAL BRAINSTORM mode (fast, one pass, low token use).\n` +
    `1) Restate the goal and constraints in 1-2 lines.\n` +
    `2) Generate 8-10 diverse ideas from different angles (quick list, one line each).\n` +
    `3) Cluster/group them briefly and pick the top 3 with one-line reasoning.\n` +
    `4) Recommend the single best idea and the first concrete step.\n` +
    `Keep it tight and practical; no fluff.`
  )
}

function parsePowerFromText(text: string): Power | null {
  const m = (text || "").match(/(?:^|\s)(ضعيف|خفيف|weak|متوسط|medium|ماكس|max|اقصى|أقصى|كامل|full|maximum)(?=$|[\s:،,.\-–—])/i)
  if (!m) return null
  return normPower(m[1])
}

function inferLevel(text: string): { level: number; rest: string; power: Power } | null {
  const s = text.trim()
  if (!s) return null
  // leading level token: "4", "L4", "level 4", "لفل 4", "مستوى ٤", "عميق", "سوارم", "عادي", "overdrive"
  const m = s.match(/^(?:(?:لفل|مستوى|ليفل|لايفل|level|l)\s*)?([1-4١-٤])(?=$|[\s:،,\-–—])[\s:،,\-–—]*([\s\S]*)$/i)
  if (m) {
    const digits: Record<string, number> = { "١": 1, "٢": 2, "٣": 3, "٤": 4 }
    const level = digits[m[1]] || Number(m[1])
    let rest = m[2].trim()
    let power: Power = "max"
    if (level === 4) {
      const pw = parsePowerFromText(rest)
      if (pw) {
        power = pw
        const pm = rest.match(/^(?:(?:power|قوة|مستوى)\s*)?(ضعيف|خفيف|weak|متوسط|medium|ماكس|max|اقصى|أقصى|كامل|full|maximum)(?=$|[\s:،,.\-–—])[\s:،,\-–—]*([\s\S]*)$/i)
        if (pm) rest = (pm[2] || "").trim()
      }
    }
    return { level, rest, power }
  }
  const words: Array<[RegExp, number]> = [
    [/^(?:اوفردرايف|اوفر\s?درايف|overdrive|ماكس\s?اوفر|max\s?overdrive|لفل\s?الرابع|المستوى\s?الرابع)[\s:،,\-–—]*([\s\S]*)$/i, 4],
    [/^(?:سوارم|سرب|swarm|سوبر\s?اوب|super\s?op)\b[\s:،,\-–—]*([\s\S]*)$/i, 3],
    [/^(?:عميق|deep|ثاني|الثاني)\b[\s:،,\-–—]*([\s\S]*)$/i, 2],
    [/^(?:عادي|normal|أول|اول)\b[\s:،,\-–—]*([\s\S]*)$/i, 1],
  ]
  for (const [re, lvl] of words) {
    const mm = s.match(re)
    if (mm) {
      const rest = (mm[1] || "").trim()
      return { level: lvl, rest: lvl === 4 ? rest.replace(/^(ضعيف|خفيف|weak|متوسط|medium|ماكس|max|اقصى|أقصى|كامل|full)\b[\s:،,\-–—]*/i, "") : rest, power: lvl === 4 ? parsePowerFromText(rest) || "max" : "max" }
    }
  }
  return null
}

// Level 4 is EXPLICIT-ONLY: the user must clearly order it. Never inferred from a normal brainstorm keyword.
const L4_EXPLICIT_RE =
  /(?:^|\s)(?:لفل|مستوى|ليفل|لايفل|level)\s*(?:4|٤|الرابع|رابع|four)(?![0-9٠-٩])|اوفر\s?درايف|overdrive|ليفل\s*4|لفل\s*الرابع|المستوى\s*الرابع/i
const L4_NEG_RE =
  /(ايش|إيش|وش|ماذا|معنى|يعني|شرح|اشرح|لا\s+(?:تشغل|تفعل|تبدأ|تستخدم)|مو\s+تشغل|بدون|don'?t\s+(?:activate|use|run)|disable|\boff\b)/i

function detectExplicitL4(text: string): { power: Power; topic: string } | null {
  const t = oneLine(text)
  if (!t || t.length < 5) return null
  if (!L4_EXPLICIT_RE.test(t)) return null
  if (L4_NEG_RE.test(t)) return null
  return { power: parsePowerFromText(t) || "max", topic: t.slice(0, 400) }
}

function detectAutoActivation(text: string): { level: number; topic: string } | null {
  const BS_RE = /براين\s?ستورم|برين\s?ستورم|عصف\s+ذهني|brainstorm|بريستورم/i
  if (!BS_RE.test(text)) return null
  let level = 1
  const lv = text.match(/(?:لفل|مستوى|level)\s*([123])(?![0-9٠-٩])/i)
  if (lv) level = Number(lv[1])
  else if (/سوارم|swarm|سوبر\s?اوب|super\s?op/i.test(text)) level = 3
  else if (/عميق|deep\b/i.test(text)) level = 2
  else if (/عادي|normal\b/i.test(text)) level = 1
  return { level, topic: text.replace(/\s+/g, " ").trim().slice(0, 400) }
}

function oneLine(s: string): string {
  return (s || "").replace(/\s+/g, " ").trim()
}

function ensureBase() {
  if (!existsSync(BASE)) mkdirSync(BASE, { recursive: true })
}

function writeStatus(extra: Record<string, unknown> = {}) {
  try {
    ensureBase()
    writeFileSync(STATUS, JSON.stringify({ version: VERSION, updatedAt: new Date().toISOString(), ...extra }, null, 2), "utf8")
  } catch {}
}

let statusBase: Record<string, unknown> = {}
function bumpStatus(patch: Record<string, unknown>) {
  try {
    const cur = existsSync(STATUS) ? JSON.parse(readFileSync(STATUS, "utf8")) : {}
    statusBase = { ...statusBase, ...cur, ...patch }
    writeStatus({ ...cur, ...patch })
  } catch {}
}

function logErr(where: string, e: unknown) {
  try {
    console.error(`[super-brainstorm] ${where}: ${e instanceof Error ? e.message : String(e)}`)
  } catch {}
}

function logUsage(level: number, source: string, topic: string, power?: Power) {
  try {
    ensureBase()
    appendFileSync(
      LOG,
      JSON.stringify({ ts: new Date().toISOString(), level, power: power || undefined, source, topic: oneLine(topic).slice(0, 300) }) + "\n",
      "utf8",
    )
  } catch {}
}

interface BState {
  level: number
  power?: Power
  topic: string
  ts: number
  explicitL4?: boolean
}

export default Plugin.define({
  id: "super-brainstorm",
  async setup(ctx: any) {
    const instanceId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    const sessions = new Map<string, BState>()
    const stats = { promptHooks: 0, contextHooks: 0, activations: 0, toolCalls: 0, commandCalls: 0, level4Activations: 0, level4Blocked: 0 }
    let registeredTool = false
    let toolCollision = false
    statusBase = {
      instanceId,
      loaded: false,
      location: ctx?.location?.directory ?? null,
      opencode: ctx?.app?.version ?? null,
    }

    const activate = (sid: string | undefined, level: number, topic: string, source: string, power?: Power, explicitL4 = false) => {
      const lv = [1, 2, 3, 4].includes(level) ? level : 1
      const pw: Power = lv === 4 ? normPower(power) : "max"
      if (sid) sessions.set(sid, { level: lv, power: pw, topic: oneLine(topic).slice(0, 400), ts: Date.now(), explicitL4: lv === 4 && explicitL4 })
      stats.activations++
      if (lv === 4) stats.level4Activations++
      logUsage(lv, source, topic, lv === 4 ? pw : undefined)
      bumpStatus({
        activations: stats.activations,
        lastLevel: lv,
        lastPower: lv === 4 ? pw : undefined,
        level4Activations: stats.level4Activations,
        lastActivationAt: new Date().toISOString(),
      })
      return lv
    }

    // 1) Tool: brainstorm
    try {
      let beforeNames: string[] = []
      try {
        beforeNames = ((await ctx.tool.list()) || []).map((t: any) => String(t?.id ?? t?.name ?? ""))
      } catch {}
      toolCollision = beforeNames.includes("brainstorm")
      await ctx.tool.transform((editor: any) => {
        editor.add({
          name: "brainstorm",
          description:
            "Brain Storm SUPER OP: get the operating protocol for brainstorming at 4 levels — 1 Normal (fast one-pass), 2 Deep (multi-pass, more tokens), 3 Swarm (spawns 3 independent subagents in parallel then synthesizes), 4 OVERDRIVE MAX (explicit user order only: power weak/medium/max, 3–9 workers in 3 teams — creative, review, detail-audit — 3 cross-pollination loops, then 3 independent judge subagents score and reward the result; mega tokens allowed).",
          input: {
            type: "object",
            properties: {
              topic: { type: "string", description: "The idea, question or problem to brainstorm (in the user's language)." },
              level: { type: "integer", enum: [1, 2, 3, 4], description: "1 Normal, 2 Deep, 3 Swarm, 4 Overdrive (explicit user command only)." },
              power: { type: "string", enum: ["weak", "medium", "max"], description: "Level-4 power tier (weak=3 workers, medium=6, max=9). Default max when level=4." },
            },
            required: ["topic", "level"],
            additionalProperties: false,
          },
          options: { codemode: true },
          execute: async (input: any, context: any) => {
            try {
              const level = [1, 2, 3, 4].includes(Number(input?.level)) ? Number(input.level) : 1
              const topic = String(input?.topic ?? "")
              const sid = context?.sessionID ? String(context.sessionID) : ""
              if (level === 4) {
                // HARD LOCK: Level 4 only runs after the user explicitly ordered it in this session.
                const st = sid ? sessions.get(sid) : undefined
                if (!st || st.level !== 4 || !st.explicitL4) {
                  stats.level4Blocked++
                  bumpStatus({ level4Blocked: stats.level4Blocked })
                  return {
                    content:
                      `LEVEL 4 IS LOCKED. Level 4 (OVERDRIVE) activates ONLY by explicit user command — e.g. /brainstorm 4 max <topic> or the user saying "لفل 4 ماكس <topic>". ` +
                      `The user has not explicitly ordered Level 4 in this session, so do not run it and do not ask to unlock it yourself. Use level 3 (Swarm) if the user wants brainstorming without the explicit Level-4 command.`,
                  }
                }
                const power = normPower(input?.power ?? st.power)
                stats.toolCalls++
                stats.level4Activations++
                if (sid) sessions.set(sid, { ...st, level: 4, power, topic: oneLine(topic || st.topic).slice(0, 400), ts: Date.now(), explicitL4: true })
                logUsage(4, "tool:brainstorm", topic, power)
                bumpStatus({ toolCalls: stats.toolCalls })
                return { content: levelPrompt(4, topic, power) }
              }
              stats.toolCalls++
              activate(sid || undefined, level, topic, "tool:brainstorm")
              bumpStatus({ toolCalls: stats.toolCalls })
              return { content: levelPrompt(level, topic) }
            } catch (e) {
              return { content: `brainstorm failed: ${e instanceof Error ? e.message : String(e)}` }
            }
          },
        })
      })
      registeredTool = true
    } catch (e) {
      logErr("tool.transform", e)
    }

    // 2) Command: /brainstorm [1|2|3|4] [weak|medium|max] <topic>
    try {
      await ctx.command.transform((editor: any) => {
        editor.add({
          name: "brainstorm",
          description: "Brain Storm SUPER OP — /brainstorm [1|2|3|4] [weak|medium|max] <idea> (1 normal, 2 deep, 3 swarm, 4 overdrive MAX — explicit command only)",
          execute: async ({ sessionID, prompt, delivery }: any) => {
            try {
              stats.commandCalls++
              const raw = String(prompt?.text ?? "")
              const parsed = inferLevel(raw)
              const st = sessions.get(sessionID)
              const level = parsed?.level ?? st?.level ?? 1
              const power: Power = level === 4 ? parsed?.power ?? "max" : "max"
              const topic = parsed ? parsed.rest : oneLine(raw)
              // Command IS the explicit user order — unlock Level 4 for this session.
              activate(sessionID, level, topic || st?.topic || "", "command:/brainstorm", power, true)
              bumpStatus({ commandCalls: stats.commandCalls })
              const body = levelPrompt(level, topic || st?.topic || "", power) + `\n\nStart now and follow this protocol exactly. Talk to the user in their language.`
              await ctx.session.prompt({ ...prompt, sessionID, text: body, delivery })
            } catch (e) {
              logErr("command execute", e)
            }
          },
        })
      })
    } catch (e) {
      logErr("command.transform", e)
    }

    // 3) Prompt hook: explicit Level-4 order (locked mode) OR auto-activate levels 1-3 on brainstorm keywords
    try {
      await ctx.session.hook("prompt", async (event: any) => {
        try {
          stats.promptHooks++
          const sid = String(event?.sessionID ?? event?.session?.id ?? "")
          const raw = String(event?.prompt?.text ?? "")
          if (!raw.trimStart().startsWith("/")) {
            const l4 = detectExplicitL4(raw)
            if (l4) {
              activate(sid, 4, l4.topic, "explicit:prompt", l4.power, true)
              console.log(`[super-brainstorm] EXPLICIT level 4 activated (power=${l4.power})`)
            } else {
              const det = detectAutoActivation(raw)
              if (det) {
                activate(sid, det.level, det.topic, "auto:prompt")
                console.log(`[super-brainstorm] activated level ${det.level}`)
              }
            }
          }
          bumpStatus({ promptHooks: stats.promptHooks })
        } catch (e) {
          logErr("prompt hook", e)
        }
      })
    } catch (e) {
      logErr("session.hook(prompt)", e)
    }

    // 4) Context hook: keep the active brainstorm mode + rules visible while the session is in it
    try {
      await ctx.session.hook("context", async (event: any) => {
        try {
          const sid = String(event?.sessionID ?? "")
          const st = sessions.get(sid)
          if (!st) return
          if (Date.now() - st.ts > ACTIVE_MS) {
            sessions.delete(sid)
            return
          }
          let rules = ""
          if (st.level === 4) {
            const pw = normPower(st.power)
            const n = POWER_WORKERS[pw]
            rules =
              `LEVEL 4 OVERDRIVE ACTIVE (explicit user order; power=${pw}, workers=${n}). ` +
              `FIRST call the brainstorm tool ({topic, level:4, power:"${pw}"}) to load the exact Level-4 protocol, then execute it fully: ` +
              `spawn ${n} worker subagents in parallel across 3 teams (Creative, Review, Detail Audit) using the listed free models with their highest variants; ` +
              `run ALL 3 loops with a shared blackboard and follow-up messages to every worker; then spawn 3 independent judge subagents to research, verify and score the synthesis; ` +
              `finally record the reward with the reward tool (mode:"swarm-l4", judges). Never fake outputs, never skip loops.`
          } else if (st.level === 3)
            rules =
              "LEVEL 3 SWARM RULES: you must actually spawn 3 independent subagents in parallel (call the subagent tool 3 times in the same turn) — Creative Visionary, Analytical Skeptic, Pragmatic Builder — wait for all 3, then compare, merge and deliver ONE synthesized SUPER OP recommendation. Never fake or simulate subagent answers; if spawning fails say so."
          else if (st.level === 2)
            rules =
              "LEVEL 2 DEEP RULES: multi-pass thinking (frame → 20+ ideas across lenses → critique → combine → score → pre-mortem → best recommendation + next steps). Burn the extra tokens on quality, not repetition."
          else
            rules =
              "LEVEL 1 NORMAL RULES: one fast pass — restate goal, 8-10 diverse ideas, top 3 with reasons, single best recommendation + first step."
          const text =
            `<super-brainstorm active level="${st.level}" name="${LEVEL_NAMES[st.level]}"${st.level === 4 ? ` power="${normPower(st.power)}"` : ""}>\n` +
            (st.topic ? `Topic: ${st.topic}\n` : "") +
            rules +
            `\n</super-brainstorm active>`
          event.system.push({ type: "text", text })
          stats.contextHooks++
          bumpStatus({ contextHooks: stats.contextHooks, lastContextChars: text.length, lastContextAt: new Date().toISOString() })
        } catch (e) {
          logErr("context hook", e)
        }
      })
    } catch (e) {
      logErr("session.hook(context)", e)
    }

    try {
      ensureBase()
      const l4Test = levelPrompt(4, "__self_test__", "max").length
      writeStatus({
        ...statusBase,
        loaded: true,
        registeredTools: registeredTool ? ["brainstorm"] : [],
        toolCollision,
        level4Locked: true,
        level4RequiresExplicitCommand: true,
        level4ProtocolChars: l4Test,
        powers: POWERS,
        powerWorkers: POWER_WORKERS,
        freeModels: L4_MODELS,
        promptHooks: stats.promptHooks,
        contextHooks: stats.contextHooks,
        activations: stats.activations,
        level4Activations: stats.level4Activations,
        level4Blocked: stats.level4Blocked,
        toolCalls: stats.toolCalls,
        commandCalls: stats.commandCalls,
      })
      console.log(`[super-brainstorm] v${VERSION} loaded (level 4 protocol ${l4Test} chars, lock=on)`)
    } catch (e) {
      logErr("setup status", e)
    }

    return () => {
      try {
        const cur = existsSync(STATUS) ? JSON.parse(readFileSync(STATUS, "utf8")) : null
        if (cur && cur.instanceId && cur.instanceId !== instanceId) return
        writeStatus({ ...statusBase, loaded: false, unloadedAt: new Date().toISOString() })
      } catch {}
    }
  },
})
