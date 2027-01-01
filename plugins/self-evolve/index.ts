import { Plugin } from "@opencode/plugin"
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { basename, delimiter, join } from "node:path"

const VERSION = "2.0.0"
const BASE = join(homedir(), ".config", "opencode", "self-improve")
const JSONL = join(BASE, "lessons.jsonl")
const MD = join(BASE, "LESSONS.md")
const RULES_FILE = join(BASE, "training-rules.json")
const TRAIN_MD = join(BASE, "TRAINING_RULES.md")
const EVENTS = join(BASE, "training-events.jsonl")
const STATUS = join(BASE, ".self-evolve-status.json")
const MAX_ACTIVE = 30 // total active + proven rules cap (keeps training set small)
const MAX_INJECT = 5 // max pre-flight rules injected per request
const RULE_MAX = 200
const TRIGGER_MAX = 12

// ---------- CRUCIBLE training-rules types (scar -> rule -> outcome) ----------

type RStatus = "active" | "proven" | "retired"
interface Rule {
  id: string
  rule: string
  triggers: string[]
  lessonIds: string[]
  status: RStatus
  createdAt: string
  updatedAt: string
  injected: number
  recurred: number
  helped: number
  lastInjectedAt?: string
  lastRecurredAt?: string
  source?: string
}
type EventKind = "created" | "injected" | "recurred" | "promoted" | "retired" | "helped" | "new_error" | "correction"

type LType = "mistake" | "correction" | "lesson" | "note" | "preference"
const TYPES: LType[] = ["mistake", "correction", "lesson", "note", "preference"]

interface Lesson {
  id: string
  ts: string
  type: LType
  text: string
  context?: string
  tags?: string[]
  source?: string
}

interface SkillLite {
  id: string
  name: string
  description: string
}

const LEARN_REF = "learn"
const RECALL_REF = "recall"
const RULE_REF = "rule"
const STATS_REF = "train_stats"

const PROTOCOL = `<self-evolve-protocol>
Always-on mastery protocol (plugin: self-evolve, CRUCIBLE loop):
1. Think before acting: state the goal to yourself, list constraints and unknowns, pick the best approach. For open-ended or creative tasks, generate 2-3 distinct options first and combine the strongest.
2. Route skills automatically: when the task matches an available skill, load it at once with the skill tool — never ask permission. Skills are never auto-attached; matched names are listed in <self-evolve-context> — load one only if it fits.
3. Research and ground: read real files, configs and docs before claiming anything. If facts are missing or may be outdated, check authoritative sources. Never invent paths, APIs or facts; label unverified items [UNVERIFIED].
4. Verify, do not assume: run the real check (tests, build, lint, command) before saying something works. Clearly separate what was verified from what was not.
5. Adversarial self-review before finishing: re-read your change/answer and try to break it — edge cases, wrong paths or names, missed requirements — then fix what you find.
6. Pre-flight rules: when <self-evolve-rules> lists rules matched to this request, check each one before acting — they are scars from real past failures. Never repeat a listed failure; if you are about to take the exact forbidden action, stop and choose the safe alternative.
7. Learn continuously (scar -> rule -> outcome): when you make a mistake, the user corrects you, or a reusable lesson appears, call ${LEARN_REF} with a concrete rule. If it is repeatable, turn it into a trigger-bound rule with ${RULE_REF} (imperative + concrete trigger keywords that will appear when the risk is present); use /debrief to distill recent lessons into rules. Rules earn their place by outcomes: injected with no recurrence -> proven; recurring failure -> retired. Run ${STATS_REF} when the user asks how much you improved — report only real numbers, never exaggerate. Before similar work, call ${RECALL_REF}.
8. Reply in the user's language, clear and concise; no empty claims.
</self-evolve-protocol>`

// ---------- storage helpers ----------

function ensureBase() {
  if (!existsSync(BASE)) mkdirSync(BASE, { recursive: true })
}

let cache: { mtimeMs: number; size: number; items: Lesson[] } | undefined
let hookStats = { promptHooks: 0, contextHooks: 0, lastContextAt: "", lastContextChars: 0, autoAttached: 0 }

function bumpStatus(patch: Record<string, unknown>) {
  try {
    const cur = existsSync(STATUS) ? JSON.parse(readFileSync(STATUS, "utf8")) : {}
    writeStatus({ ...cur, ...patch })
  } catch {}
}

function readLessons(): Lesson[] {
  try {
    if (!existsSync(JSONL)) return []
    const st = statSync(JSONL)
    if (cache && cache.mtimeMs === st.mtimeMs && cache.size === st.size) return cache.items
    const items: Lesson[] = []
    for (const line of readFileSync(JSONL, "utf8").split(/\r?\n/)) {
      if (!line.trim()) continue
      try {
        const o = JSON.parse(line)
        if (o && typeof o.text === "string") {
          items.push({
            id: String(o.id ?? ""),
            ts: String(o.ts ?? ""),
            type: TYPES.includes(o.type) ? o.type : "lesson",
            text: String(o.text),
            context: typeof o.context === "string" ? o.context : undefined,
            tags: Array.isArray(o.tags) ? o.tags.map(String) : undefined,
            source: typeof o.source === "string" ? o.source : undefined,
          })
        }
      } catch {}
    }
    cache = { mtimeMs: st.mtimeMs, size: st.size, items }
    return items
  } catch {
    return []
  }
}

function oneLine(s: string): string {
  return (s || "").replace(/\s+/g, " ").trim()
}

function clip(s: string, n: number): string {
  const v = oneLine(s)
  return v.length > n ? v.slice(0, n - 1) + "…" : v
}

function normText(s: string): string {
  return oneLine(s).toLowerCase()
}

function appendLesson(input: { type?: string; text: string; context?: string; tags?: string[]; source?: string }): {
  lesson: Lesson
  duplicate: boolean
  total: number
} {
  ensureBase()
  const text = clip(input.text, 1200)
  if (!text) throw new Error("Lesson text is empty")
  const type: LType = TYPES.includes(input.type as LType) ? (input.type as LType) : "lesson"
  const existing = readLessons()
  const norm = normText(text)
  const dup = existing.find((l) => normText(l.text) === norm)
  if (dup) return { lesson: dup, duplicate: true, total: existing.length }

  const now = new Date()
  const lesson: Lesson = {
    id: now.getTime().toString(36) + Math.random().toString(36).slice(2, 7),
    ts: now.toISOString(),
    type,
    text,
    context: input.context ? clip(input.context, 500) : undefined,
    tags: input.tags && input.tags.length ? input.tags.map((t) => String(t)).slice(0, 8) : undefined,
    source: input.source || "manual",
  }
  appendFileSync(JSONL, JSON.stringify(lesson) + "\n", "utf8")
  if (!existsSync(MD)) {
    writeFileSync(
      MD,
      "# LESSONS — self-evolve plugin\n\n> Auto-managed by the self-evolve plugin. Newest at the bottom. Source of truth: `lessons.jsonl`.\n\n",
      "utf8",
    )
  }
  const ctxSuffix = lesson.context ? ` — ${clip(lesson.context, 200)}` : ""
  appendFileSync(MD, `- **${lesson.ts.slice(0, 10)}** \`${lesson.type}\` ${oneLine(lesson.text)}${ctxSuffix}\n`, "utf8")
  cache = undefined
  console.log(`[self-evolve] recorded ${lesson.type} lesson (${lesson.id})`)
  try {
    const st = existsSync(STATUS) ? JSON.parse(readFileSync(STATUS, "utf8")) : {}
    writeStatus({ ...st, lessons: existing.length + 1, updatedAt: new Date().toISOString() })
  } catch {}
  return { lesson, duplicate: false, total: existing.length + 1 }
}

function writeStatus(extra: Record<string, unknown> = {}) {
  try {
    ensureBase()
    writeFileSync(
      STATUS,
      JSON.stringify({ version: VERSION, updatedAt: new Date().toISOString(), ...extra }, null, 2),
      "utf8",
    )
  } catch {}
}

function logErr(where: string, e: unknown) {
  try {
    console.error(`[self-evolve] ${where}: ${e instanceof Error ? e.message : String(e)}`)
  } catch {}
}

// ---------- CRUCIBLE training rules (scar -> rule -> outcome) ----------

let rulesCache: { mtimeMs: number; size: number; items: Rule[] } | undefined

function newId(prefix: string): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

function readRules(): Rule[] {
  try {
    if (!existsSync(RULES_FILE)) return []
    const st = statSync(RULES_FILE)
    if (rulesCache && rulesCache.mtimeMs === st.mtimeMs && rulesCache.size === st.size) return rulesCache.items
    const raw = JSON.parse(readFileSync(RULES_FILE, "utf8"))
    const arr: any[] = Array.isArray(raw) ? raw : Array.isArray(raw?.rules) ? raw.rules : []
    const items: Rule[] = []
    for (const o of arr) {
      if (!o || typeof o.rule !== "string") continue
      const status: RStatus = o.status === "proven" || o.status === "retired" ? o.status : "active"
      items.push({
        id: String(o.id || newId("r")),
        rule: clip(String(o.rule), RULE_MAX),
        triggers: normTriggers(o.triggers),
        lessonIds: Array.isArray(o.lessonIds) ? o.lessonIds.map(String).slice(0, 10) : [],
        status,
        createdAt: String(o.createdAt || new Date().toISOString()),
        updatedAt: String(o.updatedAt || o.createdAt || new Date().toISOString()),
        injected: Math.max(0, Math.floor(Number(o.injected) || 0)),
        recurred: Math.max(0, Math.floor(Number(o.recurred) || 0)),
        helped: Math.max(0, Math.floor(Number(o.helped) || 0)),
        lastInjectedAt: typeof o.lastInjectedAt === "string" ? o.lastInjectedAt : undefined,
        lastRecurredAt: typeof o.lastRecurredAt === "string" ? o.lastRecurredAt : undefined,
        source: typeof o.source === "string" ? o.source : undefined,
      })
    }
    rulesCache = { mtimeMs: st.mtimeMs, size: st.size, items }
    return items
  } catch {
    return []
  }
}

function appendEvent(kind: EventKind, ruleId: string | null, sessionID?: string, detail?: string) {
  try {
    ensureBase()
    const ev: Record<string, unknown> = { ts: new Date().toISOString(), kind, ruleId }
    if (sessionID) ev.sessionID = String(sessionID).slice(0, 80)
    if (detail) ev.detail = clip(detail, 160)
    appendFileSync(EVENTS, JSON.stringify(ev) + "\n", "utf8")
  } catch (e) {
    logErr("appendEvent", e)
  }
}

function renderRulesMd(rules: Rule[]) {
  const lines = [
    "# TRAINING RULES — self-evolve CRUCIBLE loop",
    "",
    "> Auto-managed from `training-rules.json` by the self-evolve plugin. Do NOT edit by hand.",
    "> Hand-written permanent rules live in `RULES.md` (untouched by the plugin).",
    "> Cycle: scar (lesson) -> trigger-bound rule -> injected pre-flight -> recurrence outcome -> proven / retired.",
    "",
  ]
  const groups: Array<[RStatus, string]> = [
    ["proven", "Proven (injected, never recurred)"],
    ["active", "Active"],
    ["retired", "Retired"],
  ]
  for (const [st, title] of groups) {
    const list = rules.filter((r) => r.status === st)
    lines.push(`## ${title} (${list.length})`, "")
    if (!list.length) lines.push("_none_")
    for (const r of list) {
      lines.push(
        `- **${r.id}** ${r.rule} — triggers: ${r.triggers.join(", ") || "∅"} · injected=${r.injected} recurred=${r.recurred}`,
      )
    }
    lines.push("")
  }
  try {
    writeFileSync(TRAIN_MD, lines.join("\n"), "utf8")
  } catch {}
}

function writeRules(items: Rule[]) {
  ensureBase()
  writeFileSync(RULES_FILE, JSON.stringify(items, null, 2), "utf8")
  rulesCache = undefined
  renderRulesMd(items)
}

function normTriggers(input: unknown): string[] {
  const arr: string[] = Array.isArray(input)
    ? input.map((x) => String(x))
    : typeof input === "string"
      ? input.split(/[,،\n;]+/)
      : []
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of arr) {
    const t = oneLine(raw).toLowerCase()
    if (!t || t.length > 48) continue
    if (seen.has(t)) continue
    seen.add(t)
    out.push(t)
    if (out.length >= TRIGGER_MAX) break
  }
  return out
}

function triggerMatch(triggers: string[], text: string): string[] {
  const low = (text || "").toLowerCase()
  const toks = new Set(tokenize(text || ""))
  const hits: string[] = []
  for (const raw of triggers) {
    const t = String(raw || "").toLowerCase().trim()
    if (!t) continue
    const tt = tokenize(t)
    let ok = false
    if (/[-_./]/.test(t) && t.length >= 3) ok = low.includes(t) || tt.some((x) => toks.has(x))
    else if (tt.length) ok = tt.some((x) => toks.has(x))
    else ok = low.includes(t)
    if (ok) hits.push(raw)
  }
  return hits
}

// A rule is selected only when one of its triggers actually matches the request (no padding, no newest-fill).
function selectRules(query: string, max = MAX_INJECT): Rule[] {
  if (!query) return []
  const scored: Array<{ r: Rule; score: number }> = []
  for (const r of readRules()) {
    if (r.status === "retired") continue
    const hits = triggerMatch(r.triggers, query).length
    if (hits <= 0) continue
    scored.push({ r, score: hits + (r.status === "proven" ? 0.5 : 0) - r.recurred * 0.25 })
  }
  scored.sort((a, b) => b.score - a.score || b.r.injected - a.r.injected)
  return scored.slice(0, max).map((x) => x.r)
}

// Promotion / retirement: rules earn their place by outcome, not by confidence.
function evaluateRules(sessionID?: string): string[] {
  try {
    const rules = readRules()
    if (!rules.length) return []
    const changes: string[] = []
    const now = new Date().toISOString()
    for (const r of rules) {
      if (r.status === "active" && r.injected >= 2 && r.recurred === 0) {
        r.status = "proven"
        r.updatedAt = now
        changes.push(`promoted ${r.id}`)
        appendEvent("promoted", r.id, sessionID)
      } else if (r.status !== "retired" && (r.recurred >= 3 || (r.recurred >= 2 && r.recurred >= r.injected))) {
        r.status = "retired"
        r.updatedAt = now
        changes.push(`retired ${r.id} (recurred=${r.recurred}, injected=${r.injected})`)
        appendEvent("retired", r.id, sessionID, `recurred=${r.recurred} injected=${r.injected}`)
      }
    }
    // Cap live set: evict the weakest non-retired rules (most recurrences, least injections, oldest).
    let live = rules.filter((r) => r.status !== "retired")
    while (live.length > MAX_ACTIVE) {
      const weakest = [...live].sort(
        (a, b) => b.recurred - a.recurred || a.injected - b.injected || String(a.updatedAt).localeCompare(String(b.updatedAt)),
      )[0]
      weakest.status = "retired"
      weakest.updatedAt = now
      live = live.filter((r) => r.status !== "retired")
      changes.push(`retired ${weakest.id} (cap)`)
      appendEvent("retired", weakest.id, sessionID, "cap")
    }
    if (changes.length) writeRules(rules)
    return changes
  } catch (e) {
    logErr("evaluateRules", e)
    return []
  }
}

function recordInjected(ids: string[], sessionID?: string) {
  try {
    const rules = readRules()
    if (!rules.length) return
    const now = new Date().toISOString()
    let changed = false
    for (const r of rules) {
      if (!ids.includes(r.id)) continue
      r.injected++
      r.lastInjectedAt = now
      changed = true
      appendEvent("injected", r.id, sessionID)
    }
    if (changed) writeRules(rules)
  } catch (e) {
    logErr("recordInjected", e)
  }
}

function recordRecurred(ids: string[], sessionID: string | undefined, detail: string) {
  try {
    const rules = readRules()
    if (!rules.length) return
    const now = new Date().toISOString()
    let changed = false
    for (const r of rules) {
      if (!ids.includes(r.id)) continue
      r.recurred++
      r.lastRecurredAt = now
      changed = true
      appendEvent("recurred", r.id, sessionID, detail)
      console.log(`[self-evolve] recurrence on rule ${r.id}`)
    }
    if (changed) {
      writeRules(rules)
      evaluateRules(sessionID)
    }
  } catch (e) {
    logErr("recordRecurred", e)
  }
}

function addRule(input: { rule: string; triggers?: unknown; lessonIds?: string[]; status?: string; source?: string }): {
  rule: Rule
  updated: boolean
  total: number
} {
  const text = clip(String(input.rule || ""), RULE_MAX)
  if (!text) throw new Error("Rule text is empty")
  const rules = readRules()
  let triggers = normTriggers(input.triggers)
  if (!triggers.length) {
    // Fallback: derive a few keyword triggers from the rule text itself.
    triggers = tokenize(text).slice(0, 6)
  }
  const now = new Date().toISOString()
  const dup = rules.find((r) => normText(r.rule) === normText(text))
  if (dup) {
    dup.triggers = normTriggers([...(dup.triggers || []), ...triggers])
    if (input.lessonIds?.length) dup.lessonIds = [...new Set([...dup.lessonIds, ...input.lessonIds])].slice(0, 10)
    if (input.status === "active" || input.status === "proven" || input.status === "retired") dup.status = input.status
    dup.updatedAt = now
    writeRules(rules)
    return { rule: dup, updated: true, total: rules.length }
  }
  const r: Rule = {
    id: newId("r"),
    rule: text,
    triggers,
    lessonIds: (input.lessonIds || []).slice(0, 10),
    status: input.status === "proven" ? "proven" : "active",
    createdAt: now,
    updatedAt: now,
    injected: 0,
    recurred: 0,
    helped: 0,
    source: input.source || "manual",
  }
  rules.push(r)
  writeRules(rules)
  appendEvent("created", r.id, undefined, text)
  evaluateRules()
  const after = readRules()
  return { rule: after.find((x) => x.id === r.id) || r, updated: false, total: after.length }
}

function readEvents(): any[] {
  try {
    if (!existsSync(EVENTS)) return []
    const out: any[] = []
    for (const line of readFileSync(EVENTS, "utf8").split(/\r?\n/)) {
      if (!line.trim()) continue
      try {
        const o = JSON.parse(line)
        if (o && typeof o.kind === "string") out.push(o)
      } catch {}
    }
    return out
  } catch {
    return []
  }
}

function trainStats() {
  const rules = readRules()
  const events = readEvents()
  const byKind: Record<string, number> = {}
  for (const e of events) byKind[e.kind] = (byKind[e.kind] || 0) + 1
  const live = rules.filter((r) => r.status !== "retired")
  const injected = rules.reduce((a, r) => a + r.injected, 0)
  const recurred = rules.reduce((a, r) => a + r.recurred, 0)
  return {
    version: VERSION,
    rules: {
      total: rules.length,
      active: rules.filter((r) => r.status === "active").length,
      proven: rules.filter((r) => r.status === "proven").length,
      retired: rules.filter((r) => r.status === "retired").length,
      live: live.length,
      injectedTotal: injected,
      recurredTotal: recurred,
      recurrenceRate: injected > 0 ? Number((recurred / injected).toFixed(3)) : null,
    },
    events: { total: events.length, byKind },
    observedFailures: {
      matchedRecurrences: byKind.recurred || 0,
      newUnmatchedErrors: byKind.new_error || 0,
      userCorrectionsLogged: byKind.correction || 0,
    },
    ruleBreakdown: rules.map((r) => ({
      id: r.id,
      status: r.status,
      injected: r.injected,
      recurred: r.recurred,
      rule: r.rule,
    })),
    honestLimits: [
      "Counts only what this plugin observes locally (its own context hooks + tool-error/correction cues).",
      "recurred = same trigger class reappeared after the rule existed; it does not prove the rule caused or failed the outcome.",
      "Injection is counted per user turn, but a mid-turn plugin hot-reload can recount the same turn once.",
      "No weight updates, no external judge, small n: treat metrics as directional until n is large.",
    ],
  }
}

// First-run seed: turn already-recorded real lessons into trigger-bound rules (no invented history).
function seedRulesFromLessons() {
  try {
    if (existsSync(RULES_FILE)) return
    const lessons = readLessons()
    const seeds: Array<{ id: string; rule: string; triggers: string[] }> = []
    for (const l of lessons) {
      if (l.id === "my55pfsdl22a1") {
        seeds.push({
          id: l.id,
          rule: "OpenCode V2 plugins live at ~/.config/opencode/plugins/<name>/index.ts and use opencode-cli.exe v2 — never the stale npm opencode.",
          triggers: ["plugin", "plugins", "opencode", "opencode-cli", "بلاغن"],
        })
        seeds.push({
          id: l.id,
          rule: "ctx.skill.list() only returns skills for the plugin's own location; scan skill roots on disk for the full catalog.",
          triggers: ["skill", "skills", "ctx.skill.list", "سكل", "مهارات"],
        })
      } else if (l.id === "my566qfqzbem0") {
        seeds.push({
          id: l.id,
          rule: "In local plugins, guard cleanup with a per-instance instanceId and merge status reads, so an old instance never overwrites a newer load with loaded:false.",
          triggers: ["plugin", "cleanup", "hot-reload", "reload", "instanceid", "status file", "بلاغن", "تحديث"],
        })
      }
    }
    if (!seeds.length) return
    const now = new Date().toISOString()
    const usedIds = new Set<string>()
    const items: Rule[] = seeds.map((s) => {
      let rid = "r" + s.id.slice(2)
      for (let n = 2; usedIds.has(rid); n++) rid = "r" + s.id.slice(2) + n
      usedIds.add(rid)
      return {
      id: rid,
      rule: clip(s.rule, RULE_MAX),
      triggers: normTriggers(s.triggers),
      lessonIds: [s.id],
      status: "active",
      createdAt: now,
      updatedAt: now,
      injected: 0,
      recurred: 0,
      helped: 0,
      source: "seed:lesson",
      }
    })
    writeRules(items)
    for (const r of items) appendEvent("created", r.id, undefined, "seeded from lesson")
    console.log(`[self-evolve] seeded ${items.length} rule(s) from existing lessons`)
  } catch (e) {
    logErr("seedRulesFromLessons", e)
  }
}

// ---------- text matching ----------

const STOP = new Set(
  (
    "the and for with this that your you use used using when from into any all are can will not but how what who why " +
    "has have had was were been being its their they them then than also such via per out off over under more most less " +
    "each other only just like make makes made get gets got set sets run runs add adds new one two our ours we us " +
    "should must may might could would does did doing done there here about after before while where which both " +
    "file files code task tasks tool tools user users work works working need needs needed want wants help helps " +
    "option options value values type types name names list lists way ways time times based instead ensure " +
    "من في على إلى الى عن مع هذا هذه ذلك تلك التي الذي ان أن إن او أو يا لي لك له لها هم هن كان كانت يكون تكون " +
    "قلت قلتلي ايش وش كيف ممكن سو سوي يسوي ابغى ابي بس كمان برضه تمام فهمت يعني شي شيء كل مره مرة اللي واللي " +
    "عشان علشان مش مو لا نعم هو هي انا أنا انت أنت احنا نحن فيه فيها عليه عليها الي اللي زي بعد قبل عند لما " +
    "مسوي يساعد ساعد ساعدني اقدر تقدر نقدر تبغى يبغى حاب حابب"
  ).split(/\s+/),
)

function tokenize(text: string): string[] {
  const out = new Set<string>()
  const words = (text || "").toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []
  for (let w of words) {
    if (STOP.has(w)) continue
    if (w.length > 4 && w.startsWith("ال") && !STOP.has(w)) w = w.slice(2)
    if (w.length < 2 || STOP.has(w)) continue
    out.add(w)
  }
  return [...out]
}

const DOMAINS: Array<[RegExp, string[]]> = [
  [/تصميم|ديزاين|واجهة|واجهات|موقع|مواقع|صفحة|هوية|شعار|براند|ألوان|الوان|خطوط|ui|ux/i, ["ui", "ux", "design", "frontend", "web", "css", "brand", "logo", "typography"]],
  [/بحث|ابحث|مصدر|مصادر|معلومات|مراجع|دراسة|تحليل|research/i, ["research", "search", "sources", "investigate", "analysis"]],
  [/خطأ|خطا|مشكلة|ديباج|باغ|يفشل|فشل|ما يشتغل|لا يعمل|bug|error|fix/i, ["debug", "debugging", "bug", "fix", "error", "troubleshooting"]],
  [/اختبار|تجربة|تجريبي|test|تأكد/i, ["test", "testing", "verify", "qa"]],
  [/أمان|امان|حماية|اختراق|ثغرة|security/i, ["security", "audit", "vulnerability", "hardening"]],
  [/أداء|اداء|سرعة|بطيء|performance/i, ["performance", "optimize", "optimization", "speed", "profile"]],
  [/فيديو|فديو|مونتاج|ريلز|شورت|يوتيوب|video/i, ["video", "reel", "reels", "youtube", "remotion", "edit"]],
  [/صورة|صور|رسم|رسمة|لوجو|image/i, ["image", "design", "logo", "illustration", "banner", "poster"]],
  [/عرض|سلايد|شرائح|برزنتيشن|slides|presentation|ppt/i, ["slide", "slides", "presentation", "deck", "pptx", "powerpoint"]],
  [/جدول|اكسل|إكسل|excel|xlsx|بيانات|سبريد/i, ["xlsx", "excel", "spreadsheet", "table", "csv"]],
  [/مستند|تقرير|ورد|docx|word/i, ["docx", "word", "document", "report", "pdf"]],
  [/خطة|تخطيط|تنظيم|مهام|أولويات|plan/i, ["plan", "planning", "roadmap", "breakdown", "spec"]],
  [/سكل|مهارة|مهارات|skill/i, ["skill", "skills", "skill-creator"]],
  [/تسويق|اعلان|إعلان|حملة|كوبي|marketing|ads/i, ["marketing", "ads", "copywriting", "campaign", "seo"]],
  [/كود|برمجة|برمج|تطبيق|برنامج|api|code/i, ["code", "api", "backend", "frontend", "refactor", "implementation"]],
  [/ترجمة|ترجم|translate|translation/i, ["translate", "translation", "humanize", "arabic"]],
]

function addDomains(raw: string, set: Set<string>) {
  for (const [re, terms] of DOMAINS) {
    if (re.test(raw)) for (const t of terms) set.add(t)
  }
}

interface ScoredSkill {
  skill: SkillLite
  score: number
  nameHits: number
  descHits: number
}

function matchSkills(raw: string, skills: SkillLite[]): { auto: SkillLite[]; suggest: ScoredSkill[] } {
  const text = raw || ""
  const q = new Set(tokenize(text))
  addDomains(text, q)
  if (!q.size || !skills.length) return { auto: [], suggest: [] }

  const docs = skills.map((s) => {
    const nameTok = new Set<string>([...tokenize(s.id.replace(/[-_./]+/g, " ")), ...tokenize(s.name || "")])
    const descTok = new Set<string>(tokenize(clip(s.description || "", 600)))
    return { s, nameTok, descTok }
  })
  const df = new Map<string, number>()
  for (const d of docs) for (const t of d.descTok) df.set(t, (df.get(t) || 0) + 1)
  const dfLimit = Math.max(18, Math.floor(skills.length * 0.12))

  const scored: ScoredSkill[] = []
  for (const d of docs) {
    let nameHits = 0
    let descHits = 0
    for (const t of q) {
      if (d.nameTok.has(t)) {
        nameHits++
        continue
      }
      const freq = df.get(t) || 0
      if (freq > 0 && freq <= dfLimit && d.descTok.has(t)) descHits++
    }
    const score = nameHits * 5 + descHits * 2
    if (score > 0) scored.push({ skill: d.s, score, nameHits, descHits })
  }
  scored.sort((a, b) => b.score - a.score || b.nameHits - a.nameHits || a.skill.id.localeCompare(b.skill.id))
  const auto = scored.filter((x) => x.score >= 5).slice(0, 2).map((x) => x.skill)
  const autoIds = new Set(auto.map((s) => s.id))
  const suggest = scored.filter((x) => x.score >= 4 && !autoIds.has(x.skill.id)).slice(0, 4)
  return { auto, suggest }
}

function pickLessons(query: string, max: number): Lesson[] {
  const items = readLessons()
  if (!items.length) return []
  const q = new Set(tokenize(query || ""))
  addDomains(query || "", q)
  const picked: Lesson[] = []
  const seen = new Set<string>()
  const push = (l: Lesson) => {
    if (seen.has(l.id) || picked.length >= max) return
    seen.add(l.id)
    picked.push(l)
  }
  if (q.size) {
    const scored = items.map((l, i) => {
      let s = 0
      for (const t of tokenize(l.text + " " + (l.tags || []).join(" "))) if (q.has(t)) s += 2
      return { l, s, i }
    })
    const relevant = scored.filter((x) => x.s >= 2).sort((a, b) => b.s - a.s || b.i - a.i).slice(0, Math.min(4, max))
    for (const r of relevant) push(r.l)
  }
  // Always keep the freshest important entries (mistakes, corrections, preferences) visible.
  const important = items.filter((l) => l.type === "mistake" || l.type === "correction" || l.type === "preference")
  for (let i = important.length - 1; i >= 0 && picked.length < max; i--) push(important[i])
  // Fill with the newest entries of any type.
  for (let i = items.length - 1; i >= 0 && picked.length < Math.min(max, q.size ? max : 5); i--) push(items[i])
  return picked
}

function formatLesson(l: Lesson): string {
  return `[${l.ts.slice(0, 10)}] (${l.type}) ${clip(l.text, 240)}`
}

const CORRECTION_RE =
  /(^|\s)(no|wrong|incorrect|not what|i meant|i said|didn'?t|you forgot|again|stop|don'?t)\b|(^|\s)(غلط|خطأ|خطا|مش|مو|ليش|تاني|ثاني|نسيت|قصد|قصدي|لا\s+يا|لا\s+كذا|لا\s+هذا|لا\s+هذه)(\s|$|،|,|\.)|مرة ثانية|مره ثانيه|مرة تانيه|ما\s*(سويت|فهمت|قلت|سويت|عملت)|مو\s*كذا|مش\s*كذا|مو\s*صح|مش\s*صح|ما\s*هو\s*المطلوب/i

// "I didn't understand" / "what does X mean" questions are NOT user corrections.
const NOT_CORRECTION_RE =
  /(مو|مش|ما)\s*(فاهم|فهمت|فاهمه|فاهمة|فهم)(تها|ته|ها)?(\s|$|[؟?.,!])|(وش|ايش|إيش|إيه)\s*(دي|ده|هذا|هذه|معناها|معنى)\b|ما\s*معنى|وش\s*يعني|ايش\s*يعني|إيش\s*يعني/i

function jsonPreview(v: unknown): string {
  try {
    const s = JSON.stringify(v)
    return s ? clip(s, 300) : ""
  } catch {
    return ""
  }
}

function extractLastUserText(messages: unknown): string {
  try {
    if (!Array.isArray(messages)) return ""
    for (let i = messages.length - 1; i >= 0; i--) {
      const m: any = messages[i]
      if (!m) continue
      const role = m.role ?? m.info?.role
      if (role !== "user") continue
      if (typeof m.text === "string" && m.text.trim()) return m.text
      const parts = m.parts ?? m.content
      if (typeof parts === "string") return parts
      if (Array.isArray(parts)) {
        const texts: string[] = []
        for (const p of parts) {
          if (!p) continue
          if (typeof p === "string") texts.push(p)
          else if (typeof p.text === "string") texts.push(p.text)
          else if (typeof p.content === "string") texts.push(p.content)
        }
        const joined = texts.join("\n").trim()
        if (joined) return joined
      }
    }
  } catch {}
  return ""
}

// ---------- skill catalog (disk scan, cached) ----------

function parseFrontmatter(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  let t = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n")
  if (!t.startsWith("---")) return out
  const end = t.indexOf("\n---", 3)
  const fm = end > 0 ? t.slice(3, end) : t.slice(3, 4000)
  const lines = fm.split("\n")
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!m) continue
    const key = m[1].toLowerCase()
    let val = m[2].trim()
    if (val === "" || /^[>|][+-]?$/.test(val)) {
      const parts: string[] = []
      while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) {
        i++
        parts.push(lines[i].trim())
      }
      val = parts.join(" ")
    }
    val = val.replace(/^['"]|['"]$/g, "").trim()
    if ((key === "name" || key === "description") && !out[key]) out[key] = val
  }
  return out
}

function parseSkillFile(file: string, id: string): SkillLite | null {
  try {
    const fm = parseFrontmatter(readFileSync(file, "utf8").slice(0, 8000))
    const description = oneLine(fm.description || "")
    if (!description) return null
    return { id, name: oneLine(fm.name || id), description }
  } catch {
    return null
  }
}

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".hg",
  ".svn",
  ".venv",
  "venv",
  "__pycache__",
  "dist",
  "build",
  ".next",
  ".cache",
  ".turbo",
  "coverage",
])

function walkSkills(dir: string, depth: number, out: SkillLite[], seen: Set<string>) {
  if (depth > 6 || out.length > 600) return
  let entries: any[]
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  if (entries.some((e) => e.name === "SKILL.md")) {
    const id = basename(dir).toLowerCase()
    if (!seen.has(id)) {
      const s = parseSkillFile(join(dir, "SKILL.md"), id)
      if (s) {
        seen.add(id)
        out.push(s)
      }
    }
    return
  }
  for (const e of entries) {
    let isDir = !!e.isDirectory()
    if (!isDir && (e.isSymbolicLink?.() || e.isJunction?.())) {
      try {
        isDir = statSync(join(dir, e.name)).isDirectory()
      } catch {
        isDir = false
      }
    }
    if (!isDir || SKIP_DIRS.has(e.name)) continue
    walkSkills(join(dir, e.name), depth + 1, out, seen)
  }
}

let diskCache: { at: number; items: SkillLite[] } | undefined

function scanDiskSkills(): SkillLite[] {
  if (diskCache && Date.now() - diskCache.at < 180_000) return diskCache.items
  const home = homedir()
  const roots = [
    join(home, ".config", "opencode", "skills"),
    join(home, ".config", "opencode", "skill"),
    join(home, ".claude", "skills"),
    join(home, ".claude", "plugins", "marketplaces"),
    join(home, ".agents", "skills"),
    join(home, ".codex", "skills"),
    join(home, ".codex", "plugins", "cache"),
    join(home, ".gemini", "antigravity", "builtin", "skills"),
    // Extra project skill folders can be added without editing code through SELF_EVOLVE_SKILL_ROOTS
    // (path-delimiter separated) or through an explicit "skills" array in opencode.json below.
    ...String(process.env.SELF_EVOLVE_SKILL_ROOTS ?? "")
      .split(delimiter)
      .map((p) => p.trim())
      .filter(Boolean),
  ]
  try {
    const cfg = JSON.parse(readFileSync(join(home, ".config", "opencode", "opencode.json"), "utf8"))
    if (Array.isArray(cfg.skills)) {
      for (const p of cfg.skills) {
        if (typeof p === "string") roots.push(p.replace(/^~(?=[\\/]|$)/, home))
      }
    }
  } catch {}
  const out: SkillLite[] = []
  const seen = new Set<string>()
  for (const r of roots) {
    if (out.length > 600) break
    walkSkills(r, 0, out, seen)
  }
  diskCache = { at: Date.now(), items: out }
  return out
}

// ---------- plugin ----------

export default Plugin.define({
  id: "self-evolve",
  async setup(ctx: any) {
    const instanceId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
    const lastPrompt = new Map<string, string>()
    const lastPrev = new Map<string, string>()
    // Count rule injections per user turn, not per model request (the context hook fires on every loop step).
    const lastInject = new Map<string, { key: string; ruleIds: string[]; at: number }>()
    // liveIds = skills the server validated for this plugin location (safe to auto-attach to prompts).
    // items   = merged catalog (disk scan + live) used for matching/suggestion.
    let skillCache: { at: number; items: SkillLite[]; liveIds: Set<string>; liveCount: number } | undefined

    async function getSkills(force = false) {
      if (!force && skillCache && Date.now() - skillCache.at < 60_000) return skillCache
      const live: SkillLite[] = []
      try {
        const res: any = await ctx.skill.list()
        const arr: any[] = Array.isArray(res)
          ? res
          : Array.isArray(res?.data)
            ? res.data
            : Array.isArray(res?.skills)
              ? res.skills
              : Array.isArray(res?.items)
                ? res.items
                : []
        for (const s of arr) {
          if (!s || !s.id) continue
          if (s.autoinvoke === false) continue
          live.push({ id: String(s.id), name: String(s.name ?? s.id), description: String(s.description ?? "") })
        }
      } catch (e) {
        logErr("skill.list", e)
      }
      const disk = scanDiskSkills()
      const map = new Map<string, SkillLite>()
      for (const s of disk) map.set(s.id, s)
      for (const s of live) map.set(s.id, s)
      skillCache = {
        at: Date.now(),
        items: [...map.values()],
        liveIds: new Set(live.map((s) => s.id)),
        liveCount: live.length,
      }
      return skillCache
    }

    // 1) Tool: learn
    try {
      await ctx.tool.transform((editor: any) => {
        editor.add({
          name: "learn",
          description:
            "Record a durable lesson, mistake, user correction, note, or preference into persistent self-evolve memory. " +
            "Call this immediately whenever you make or notice a mistake, the user corrects you, or you discover a reusable rule, " +
            "fact, preference or lesson — write it as a concrete, actionable rule so future sessions do not repeat the mistake.",
          input: {
            type: "object",
            properties: {
              text: { type: "string", description: "The lesson/rule/note, concise and reusable, in the user's language." },
              type: {
                type: "string",
                enum: ["lesson", "mistake", "correction", "note", "preference"],
                description: "Kind of entry. Default: lesson.",
              },
              context: { type: "string", description: "Optional short context: task, file, or what triggered it." },
              tags: { type: "array", items: { type: "string" }, description: "Optional short tags." },
            },
            required: ["text"],
            additionalProperties: false,
          },
          options: { codemode: true },
          execute: async (input: any) => {
            try {
              const r = appendLesson({
                type: input?.type,
                text: String(input?.text ?? ""),
                context: input?.context ? String(input.context) : undefined,
                tags: Array.isArray(input?.tags) ? input.tags : undefined,
                source: "tool:learn",
              })
              if (r.duplicate) {
                return { content: `Already known (duplicate, not added again) [${r.lesson.type}] ${r.lesson.id}. Total lessons: ${r.total}.` }
              }
              const hint =
                r.lesson.type === "mistake" || r.lesson.type === "correction"
                  ? ` If this can recur, turn it into a trigger-bound pre-flight rule with the ${RULE_REF} tool (action:"add", imperative rule + concrete trigger keywords that will appear when the risk is present).`
                  : ""
              return { content: `Saved [${r.lesson.type}] lesson ${r.lesson.id}. Total lessons: ${r.total}. It will be recalled in future sessions.${hint}` }
            } catch (e) {
              return { content: `Could not save lesson: ${e instanceof Error ? e.message : String(e)}` }
            }
          },
        })
        editor.add({
          name: RULE_REF,
          description:
            "Manage trigger-bound training rules (CRUCIBLE loop). A rule is an imperative pre-flight check that is injected only when its trigger keywords match the request, and it is promoted/retired by outcome (injected without recurrence -> proven; recurring -> retired). " +
            "Actions: add (upsert imperative rule + triggers), update, retire, helped (mark rule as having prevented a mistake), list, test (simulate which rules would inject for a query).",
          input: {
            type: "object",
            properties: {
              action: { type: "string", enum: ["add", "update", "retire", "helped", "list", "test"], description: "Operation. Default: list." },
              rule: { type: "string", description: "Imperative rule text, <=200 chars (for add/update)." },
              triggers: {
                type: "array",
                items: { type: "string" },
                description: "Concrete keywords/phrases that appear when the risk is present (for add/update). Max 12. Bilingual OK.",
              },
              lessonIds: { type: "array", items: { type: "string" }, description: "Optional ids of lessons this rule came from." },
              id: { type: "string", description: "Rule id (for update/retire/helped)." },
              status: { type: "string", enum: ["active", "proven", "retired"], description: "Optional status override (for update)." },
              query: { type: "string", description: "Sample prompt/error text to test trigger matching (for action test)." },
            },
            required: [],
            additionalProperties: false,
          },
          options: { codemode: true },
          execute: async (input: any) => {
            try {
              const action = String(input?.action || "list")
              if (action === "add") {
                if (!oneLine(String(input?.rule ?? ""))) return { content: "Rule text is required for action add." }
                const r = addRule({
                  rule: String(input.rule),
                  triggers: input?.triggers,
                  lessonIds: Array.isArray(input?.lessonIds) ? input.lessonIds.map(String) : undefined,
                  source: "tool:rule",
                })
                const line = `- **${r.rule.id}** ${r.rule.rule} — triggers: ${r.rule.triggers.join(", ")} (status=${r.rule.status}, injected=${r.rule.injected}, recurred=${r.rule.recurred})`
                return {
                  content: `${r.updated ? "Updated existing" : "Added"} rule (${r.rule.status}). Total rules: ${r.total}.\n${line}\nIt will be injected only when its triggers match a request.`,
                }
              }
              if (action === "test") {
                const q = String(input?.query ?? "")
                if (!q.trim()) return { content: "Provide query to test." }
                const sel = selectRules(q, MAX_INJECT)
                if (!sel.length) return { content: `No rules would inject for: "${clip(q, 120)}" (trigger-gated: zero matches = zero rules).` }
                return {
                  content:
                    `Would inject ${sel.length} rule(s) for "${clip(q, 120)}":\n` +
                    sel.map((r) => `- [${r.status}] **${r.id}** ${r.rule} — hit triggers: ${triggerMatch(r.triggers, q).join(", ")}`).join("\n"),
                }
              }
              if (action === "retire" || action === "helped" || action === "update") {
                const id = String(input?.id ?? "")
                if (!id) return { content: `Rule id is required for action ${action}.` }
                const rules = readRules()
                const r = rules.find((x) => x.id === id)
                if (!r) return { content: `Rule not found: ${id}` }
                if (action === "retire") {
                  r.status = "retired"
                  r.updatedAt = new Date().toISOString()
                  writeRules(rules)
                  appendEvent("retired", r.id, undefined, "manual")
                  return { content: `Retired rule **${r.id}**: ${r.rule}` }
                }
                if (action === "helped") {
                  r.helped++
                  r.updatedAt = new Date().toISOString()
                  writeRules(rules)
                  appendEvent("helped", r.id, undefined, "manual")
                  return { content: `Marked rule **${r.id}** as helped (helped=${r.helped}). Note: self-reported, not used for promotion.` }
                }
                if (typeof input?.rule === "string" && oneLine(input.rule)) r.rule = clip(input.rule, RULE_MAX)
                if (input?.triggers !== undefined) r.triggers = normTriggers(input.triggers)
                if (input?.status === "active" || input?.status === "proven" || input?.status === "retired") r.status = input.status
                r.updatedAt = new Date().toISOString()
                writeRules(rules)
                return { content: `Updated rule **${r.id}** (status=${r.status}): ${r.rule} — triggers: ${r.triggers.join(", ")}` }
              }
              // list
              const filter = input?.status
              const rules = readRules().filter((r) => !filter || r.status === filter)
              if (!rules.length) return { content: `No training rules yet (file: ${RULES_FILE}). Add one with action:"add".` }
              const lines = rules.map(
                (r) => `- **${r.id}** [${r.status}] ${r.rule} — triggers: ${r.triggers.join(", ")} · injected=${r.injected} recurred=${r.recurred}`,
              )
              return { content: `Training rules (${rules.length}):\n${lines.join("\n")}` }
            } catch (e) {
              return { content: `Rule tool error: ${e instanceof Error ? e.message : String(e)}` }
            }
          },
        })
        editor.add({
          name: STATS_REF,
          description:
            "Report honest training metrics for the self-evolve CRUCIBLE loop: rules by status, injections, recurrences, new unmatched errors, recurrence rate, per-rule breakdown, and the limits of what these numbers can prove. Call when the user asks how much the plugin improved or what was learned.",
          input: {
            type: "object",
            properties: { detail: { type: "boolean", description: "Include per-rule breakdown (default true)." } },
            required: [],
            additionalProperties: false,
          },
          options: { codemode: true },
          execute: async (input: any) => {
            try {
              const st = trainStats()
              const r = st.rules
              const lines = [
                `self-evolve v${st.version} — CRUCIBLE training stats`,
                `Rules: total=${r.total} active=${r.active} proven=${r.proven} retired=${r.retired} live=${r.live}/${MAX_ACTIVE}`,
                `Rule injections=${r.injectedTotal} recurrences=${r.recurredTotal} recurrenceRate=${r.recurrenceRate === null ? "n/a (no injections yet)" : r.recurrenceRate}`,
                `Observed failures: matchedRecurrences=${st.observedFailures.matchedRecurrences} newUnmatchedErrors=${st.observedFailures.newUnmatchedErrors} userCorrectionsLogged=${st.observedFailures.userCorrectionsLogged}`,
                `Event log entries=${st.events.total} byKind=${JSON.stringify(st.events.byKind)}`,
              ]
              if (input?.detail !== false && st.ruleBreakdown.length) {
                lines.push("Per-rule:")
                for (const x of st.ruleBreakdown) lines.push(`- ${x.id} [${x.status}] injected=${x.injected} recurred=${x.recurred} — ${clip(x.rule, 130)}`)
              }
              lines.push("Honest limits:")
              for (const l of st.honestLimits) lines.push(`- ${l}`)
              return { content: lines.join("\n") }
            } catch (e) {
              return { content: `Stats error: ${e instanceof Error ? e.message : String(e)}` }
            }
          },
        })
        editor.add({
          name: "recall",
          description:
            "Search persistent self-evolve memory (past lessons, mistakes, user corrections, notes, preferences). " +
            "Call before similar work or when the user refers to something learned earlier.",
          input: {
            type: "object",
            properties: {
              query: { type: "string", description: "Keywords to search for. Omit to list the newest lessons." },
              limit: { type: "number", description: "Maximum number of lessons to return (default 8, max 25)." },
            },
            required: [],
            additionalProperties: false,
          },
          options: { codemode: true },
          execute: async (input: any) => {
            try {
              const limit = Math.min(25, Math.max(1, Math.floor(Number(input?.limit) || 8)))
              const items = readLessons()
              const query = String(input?.query ?? "").trim()
              let out: Lesson[]
              if (!query) {
                out = items.slice(-limit)
              } else {
                const q = new Set(tokenize(query))
                addDomains(query, q)
                const scored = items
                  .map((l, i) => {
                    let s = 0
                    const tl = tokenize(l.text + " " + (l.tags || []).join(" ") + " " + (l.context || ""))
                    for (const t of tl) if (q.has(t)) s += 2
                    if (q.has(l.type)) s += 2
                    return { l, s, i }
                  })
                  .filter((x) => x.s > 0)
                  .sort((a, b) => b.s - a.s || b.i - a.i)
                out = scored.slice(0, limit).map((x) => x.l)
                if (!out.length) out = items.slice(-Math.min(limit, 5))
              }
              if (!out.length) return { content: "No lessons recorded yet." }
              const lines = out.map((l, i) => `${i + 1}. ${formatLesson(l)}${l.context ? ` — ${clip(l.context, 120)}` : ""}`)
              return { content: `Lessons (${out.length} of ${items.length}):\n${lines.join("\n")}` }
            } catch (e) {
              return { content: `Could not recall lessons: ${e instanceof Error ? e.message : String(e)}` }
            }
          },
        })
      })
    } catch (e) {
      logErr("tool.transform", e)
    }

    // 2) Command: /learn
    try {
      await ctx.command.transform((editor: any) => {
        editor.add({
          name: "learn",
          description: "Save a lesson, mistake, correction or note to self-evolve memory",
          execute: async ({ sessionID, prompt, delivery }: any) => {
            const text = oneLine(String(prompt?.text ?? ""))
            const body = text
              ? `The user wants to permanently record this in self-evolve memory (keep the original language and meaning):\n"""${text}"""\nCall the ${LEARN_REF} tool now with a suitable type (lesson/mistake/correction/note/preference) and a concrete reusable wording, then confirm in one short sentence in the user's language.`
              : `Ask the user what lesson, note or correction they want to save, then call the ${LEARN_REF} tool with it.`
            await ctx.session.prompt({ ...prompt, sessionID, text: body, delivery })
          },
        })
        editor.add({
          name: "debrief",
          description:
            "Distill recent lessons/mistakes into trigger-bound training rules (CRUCIBLE loop: scar -> rule -> outcome)",
          execute: async ({ sessionID, prompt, delivery }: any) => {
            const focus = oneLine(String(prompt?.text ?? ""))
            const body =
              `Run a self-evolve training debrief now.\n` +
              `1) Call ${RECALL_REF} (no query) to review the newest lessons/mistakes/corrections${focus ? `, focusing on: "${focus}"` : ""}.\n` +
              `2) Pick at most 5 repeatable failure patterns that are not yet covered. For each, call ${RULE_REF} with action:"add": ` +
              `an imperative rule (<=200 chars, concrete, checkable before acting) and 3-8 trigger keywords/phrases (bilingual, words that will actually appear in a future request or error). ` +
              `Use action:"list" first to avoid duplicates.\n` +
              `3) Reply with a compact list: rule id -> rule, and note any rule you retired. If nothing is repeatable, say so instead of inventing rules.`
            await ctx.session.prompt({ ...prompt, sessionID, text: body, delivery })
          },
        })
      })
    } catch (e) {
      logErr("command.transform", e)
    }

    // 3) Prompt hook: remember the user's text, auto-attach matching skills, capture corrections
    try {
      await ctx.session.hook("prompt", async (event: any) => {
        try {
          hookStats.promptHooks++
          bumpStatus({ promptHooks: hookStats.promptHooks })
          const sid = String(event?.sessionID ?? event?.session?.id ?? "")
          const raw = String(event?.prompt?.text ?? "")
          const text = oneLine(raw)
          if (sid && text) lastPrompt.set(sid, text)
          if (!text) return

          // Auto-attach DISABLED by user request (2026-12-29): full SKILL.md content was
          // flooding every message with <skill_content> blocks ("كل رسالة تضيف شي في القوانين").
          // Skills are now only NAMED in <self-evolve-context>; load with the skill tool when needed.
          const AUTO_ATTACH = false
          if (AUTO_ATTACH && !raw.trimStart().startsWith("/")) {
            const idx = await getSkills()
            const { auto } = matchSkills(text, idx.items)
            const attach = auto.filter((s) => idx.liveIds.has(s.id))
            if (attach.length && event?.prompt) {
              const list: any[] = Array.isArray(event.prompt.skills) ? event.prompt.skills : (event.prompt.skills = [])
              const have = new Set(list.map((s: any) => (typeof s === "string" ? s : s?.id)).filter(Boolean))
              for (const s of attach) {
                if (have.has(s.id)) continue
                list.push({ id: s.id })
                hookStats.autoAttached++
                console.log(`[self-evolve] auto-attached skill ${s.id}`)
              }
            }
          }

          // Capture user corrections as durable lessons (deduped).
          if (
            !raw.trimStart().startsWith("/") &&
            text.length >= 3 &&
            text.length <= 1200 &&
            CORRECTION_RE.test(text) &&
            !NOT_CORRECTION_RE.test(text)
          ) {
            const prev = sid ? lastPrev.get(sid) : undefined
            const ctxNote = prev ? `after: ${clip(prev, 220)}` : undefined
            lastPrev.set(sid, text)
            appendLesson({
              type: "correction",
              text: `User correction/feedback: ${clip(text, 500)}`,
              context: ctxNote,
              tags: ["auto", "correction"],
              source: "auto:prompt",
            })
            appendEvent("correction", null, sid, clip(text, 120))
            // Outcome signal: if a rule injected into this session recently also trigger-matches this
            // correction, count a recurrence on that rule (conservative: trigger match required).
            try {
              const rec = sid ? lastInject.get(sid) : undefined
              if (rec && Date.now() - rec.at < 20 * 60_000 && rec.ruleIds.length) {
                const injectedSet = new Set(rec.ruleIds)
                const hit = readRules()
                  .filter((r) => injectedSet.has(r.id) && triggerMatch(r.triggers, text).length > 0)
                  .map((r) => r.id)
                if (hit.length) recordRecurred(hit, sid, `correction: ${clip(text, 100)}`)
              }
            } catch (e) {
              logErr("correction recurrence", e)
            }
          } else if (sid) {
            lastPrev.set(sid, text)
          }
        } catch (e) {
          logErr("prompt hook", e)
        }
      })
    } catch (e) {
      logErr("session.hook(prompt)", e)
    }

    // 4) Context hook: inject mastery protocol + matched skills + relevant lessons
    try {
      await ctx.session.hook("context", async (event: any) => {
        try {
          const sid = String(event?.sessionID ?? "")
          const query = lastPrompt.get(sid) || extractLastUserText(event?.messages)
          const idx = await getSkills()
          const { auto, suggest } = matchSkills(query, idx.items)
          const attached = auto.filter((s) => idx.liveIds.has(s.id))
          const attachedIds = new Set(attached.map((s) => s.id))
          const suggested: SkillLite[] = []
          const seenSug = new Set<string>()
          for (const s of [...auto.filter((s) => !attachedIds.has(s.id)), ...suggest.map((x) => x.skill)]) {
            if (seenSug.has(s.id) || attachedIds.has(s.id)) continue
            seenSug.add(s.id)
            suggested.push(s)
          }
          const lines: string[] = []
          if (attached.length) {
            lines.push("Matched skills (NOT auto-attached — load with the skill tool only if needed): " + attached.map((s) => `\`${s.id}\``).join(", "))
          }
          if (suggested.length) {
            lines.push(
              "Possibly relevant skills (load with the skill tool if they fit): " +
                suggested.slice(0, 5).map((s) => `\`${s.id}\` (${clip(s.description, 80)})`).join("; "),
            )
          }
          // Trigger-gated pre-flight rules: only rules whose triggers match this request are injected (never padded).
          const matchedRules = selectRules(query, MAX_INJECT)
          if (matchedRules.length) {
            // Count one injection per user turn (context hook runs on every model loop step).
            const key = `${sid}|${oneLine(query).slice(0, 400)}`
            const rec = sid ? lastInject.get(sid) : undefined
            if (!rec || rec.key !== key || Date.now() - rec.at > 15 * 60_000) {
              recordInjected(matchedRules.map((r) => r.id), sid)
              evaluateRules(sid)
              if (sid) lastInject.set(sid, { key, ruleIds: matchedRules.map((r) => r.id), at: Date.now() })
            }
            lines.push("Pre-flight rules matched to this request (check each before acting — these are past scars):")
            for (const r of matchedRules) lines.push(`- [ ] (${r.status}) ${clip(r.rule, RULE_MAX)}`)
          } else if (sid) {
            const rec = lastInject.get(sid)
            const key = `${sid}|${oneLine(query).slice(0, 400)}`
            if (rec && rec.key !== key) lastInject.delete(sid)
          }
          const lessons = pickLessons(query, 7)
          if (lessons.length) {
            lines.push("Lessons from past sessions — apply them and do not repeat these mistakes:")
            for (const l of lessons) lines.push(`- ${formatLesson(l)}`)
          }
          let out = PROTOCOL
          if (lines.length) out += "\n\n<self-evolve-context>\n" + lines.join("\n") + "\n</self-evolve-context>"
          event.system.push({ type: "text", text: out })
          hookStats.contextHooks++
          hookStats.lastContextAt = new Date().toISOString()
          hookStats.lastContextChars = out.length
          const rs = trainStats().rules
          bumpStatus({
            contextHooks: hookStats.contextHooks,
            lastContextAt: hookStats.lastContextAt,
            lastContextChars: hookStats.lastContextChars,
            autoAttached: hookStats.autoAttached,
            lastRulesInjected: matchedRules.length,
            rulesTotal: rs.total,
            rulesLive: rs.live,
          })
          console.log(
            `[self-evolve] context injected (${out.length} chars, rules=${matchedRules.length}, lessons=${lessons.length}, attached=${attached.length}, suggested=${suggested.length})`,
          )
        } catch (e) {
          logErr("context hook", e)
        }
      })
    } catch (e) {
      logErr("session.hook(context)", e)
    }

    // 5) Tool hook: auto-log failed tool calls as mistake lessons
    try {
      await ctx.tool.hook("execute.after", async (event: any) => {
        try {
          if (event?.status !== "error") return
          const tool = String(event?.tool ?? event?.name ?? "tool")
          const err = event?.error
          const msg = clip(String(err?.message ?? err ?? "unknown error"), 350)
          if (tool === LEARN_REF || tool === RECALL_REF || tool === RULE_REF || tool === STATS_REF) return
          const sid = String(event?.sessionID ?? "")
          const sigText = `${tool} ${msg} ${jsonPreview(event?.input)}`
          // Outcome signal: did this error match an existing non-retired rule? If so -> recurrence, no duplicate lesson.
          const hit = readRules()
            .filter((r) => r.status !== "retired" && triggerMatch(r.triggers, sigText).length > 0)
            .map((r) => r.id)
          if (hit.length) {
            recordRecurred(hit, sid, `${tool}: ${msg}`)
            return
          }
          appendEvent("new_error", null, sid, `${tool}: ${msg}`)
          appendLesson({
            type: "mistake",
            text: `Tool \`${tool}\` failed: ${msg}`,
            context: event?.input !== undefined ? `input: ${jsonPreview(event.input)}` : undefined,
            tags: ["auto", "tool-error", tool],
            source: "auto:tool",
          })
        } catch (e) {
          logErr("tool hook", e)
        }
      })
    } catch (e) {
      logErr("tool.hook(execute.after)", e)
    }

    // Warm caches + status marker for verification
    try {
      ensureBase()
      seedRulesFromLessons()
      evaluateRules()
      const idx = await getSkills(true)
      let registered: string[] = []
      let toolCollision = false
      try {
        const tl: any[] = (await ctx.tool.list()) || []
        const names = tl.map((t: any) => String(t?.id ?? t?.name ?? "")).filter(Boolean)
        registered = names.filter((n: string) => n === "learn" || n === "recall" || n === "rule" || n === "train_stats")
        const want = ["learn", "recall", "rule", "train_stats"]
        toolCollision = want.some((w) => names.filter((n: string) => n === w).length > 1) || registered.length !== want.length
      } catch (e) {
        logErr("tool.list", e)
      }
      const ts = trainStats()
      writeStatus({
        instanceId,
        loaded: true,
        location: ctx?.location?.directory ?? null,
        opencode: ctx?.app?.version ?? null,
        skillsIndexed: idx.items.length,
        skillsLive: idx.liveCount,
        lessons: readLessons().length,
        registeredTools: registered,
        toolCollision,
        rulesTotal: ts.rules.total,
        rulesLive: ts.rules.live,
      })
      console.log(
        `[self-evolve] v${VERSION} loaded (${idx.items.length} skills indexed, ${idx.liveCount} live, rules=${ts.rules.total} live=${ts.rules.live})`,
      )
    } catch (e) {
      logErr("setup status", e)
    }

    return () => {
      try {
        // Hot-reload race guard: an old instance's cleanup must never overwrite a newer instance's status.
        let cur: any = {}
        try {
          cur = existsSync(STATUS) ? JSON.parse(readFileSync(STATUS, "utf8")) : {}
        } catch {}
        if (cur && cur.instanceId === instanceId) {
          writeStatus({ ...cur, loaded: false, unloadedAt: new Date().toISOString() })
        }
      } catch {}
    }
  },
})
