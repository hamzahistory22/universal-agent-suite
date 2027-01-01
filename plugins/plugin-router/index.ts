/**
 * plugin-router — always-on gatekeeper for the Probact Suite (low-token overhead).
 *
 * Role (and ONLY this role):
 *  - reads manifest.json and classifies every plugin (always-on / on-demand / manual-only / disabled)
 *  - decides which on-demand plugins apply to the current user turn (task routes + triggers + cap)
 *  - prevents conflicts (conflict rules) and keeps probact-guard active on sensitive actions
 *  - manual control: /router [status|auto|manual|on <name>|off <name>|why <name>|reset]
 *  - circuit breaker: a plugin that is missing, reported loaded=false, or keeps failing is skipped
 *    temporarily with a logged reason (never crashes the session)
 *  - light local log + counters, including an ESTIMATE of deferred guidance tokens (chars / 4)
 *
 * Not this plugin's role:
 *  - smart-orchestrator = read-only suite dashboard / config status
 *  - skill-manager     = Skills (recommend / propose), never plugins
 *
 * Honest limit: OpenCode loads every installed plugin on boot. The router is a control/advisory
 * layer — it decides and announces which plugin guidance is in force for this turn, it cannot
 * unload another plugin's code at runtime.
 */
import { Plugin } from "@opencode/plugin"
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const VERSION = "0.1.0"
const BASE = join(homedir(), ".config", "opencode", "self-improve")
const STATUS_PATH = join(BASE, ".plugin-router-status.json")
const STATE_PATH = join(BASE, ".plugin-router-state.json")
const LOG_PATH = join(BASE, ".plugin-router-log.jsonl")
const INSTALLED_MANIFEST = join(BASE, "probact-manifest.json")
const GUARD = "probact-guard"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Category = "always-on" | "on-demand" | "manual-only" | "disabled"
export type Mode = "auto" | "manual"

export interface ManifestPlugin {
  name: string
  path?: string
  version?: string
  category: Category
  priority?: number
  role?: string
  summary?: string
  triggers?: string[]
  dependsOn?: string[]
  conflicts?: string[]
  requires?: string[]
  tools?: string[]
  commands?: string[]
  approxContextChars?: number
}

export interface TaskRoute {
  label?: string
  keywords: string[]
  plugins: string[]
}

export interface ConflictRule {
  a: string
  b: string
  keep: "a" | "b"
  taskScope?: string[]
  explicitFor?: string
  explicitPatterns?: string[]
  reason?: string
}

export interface RouterConfig {
  maxOnDemand?: number
  defaultMode?: Mode
  tasks?: Record<string, TaskRoute>
  conflictRules?: ConflictRule[]
}

export interface Manifest {
  schema?: string
  suite?: string
  version?: string
  router?: RouterConfig
  plugins: ManifestPlugin[]
}

export interface RouterState {
  mode: Mode
  overrides: Record<string, "enabled" | "disabled">
  breakers: Record<string, { until: number; reason: string; failures: number; trippedAt?: string }>
  updatedAt?: string
}

export interface SafetyReport {
  flagged: boolean
  categories: string[]
  reasons: string[]
  secretHits: number
}

export interface SkipNote {
  name: string
  reason: string
}

export interface ConflictNote {
  pair: string[]
  winner: string
  dropped: string
  reason: string
  explicit: boolean
}

export interface DecideInput {
  text: string
  state?: RouterState
  mode?: Mode
  pluginsDir?: string
  now?: number
}

export interface Decision {
  task: string
  taskScore: number
  mode: Mode
  active: string[]
  alwaysOn: string[]
  skipped: SkipNote[]
  conflicts: ConflictNote[]
  guardActive: boolean
  sensitive: SafetyReport
  estimatedDeferredChars: number
  estimatedSavedTokens: number
  card: string
  reasons: string[]
}

export interface Counters {
  decisions: number
  activations: number
  skips: number
  conflictsPrevented: number
  sensitiveFlags: number
  estimatedSavedTokens: number
  breakersTripped: number
  manualCommands: number
}

// ---------------------------------------------------------------------------
// Built-in fallback manifest (used only when no manifest.json is installed).
// Tests assert its plugin set matches the root manifest.json.
// ---------------------------------------------------------------------------

const DEFAULT_TASKS: Record<string, TaskRoute> = {
  code: {
    label: "برمجة/تصحيح أخطاء",
    keywords: [
      "برمجة|كود|اكتب كود|دالة|function|class|refactor|إعادة هيكلة|typescript|javascript|python|react|node|api|bug|error|خطأ|أصلح|صلّح|صلح|ديباج|debug|stack trace|exception|اختبار|test",
    ],
    plugins: ["focus-guard", "self-evolve", "veritas"],
  },
  review: {
    label: "تدقيق/مراجعة جودة",
    keywords: ["راجع|مراجعة|تدقيق|audit|review|جودة|quality|تغليف|package|grader|تقييم"],
    plugins: ["blind-grader", "veritas"],
  },
  brainstorm: {
    label: "عصف ذهني",
    keywords: ["عصف ذهني|عصف|brainstorm|أفكار|افكار|فكر بعمق|ideate|استكشاف حلول"],
    plugins: ["super-brainstorm"],
  },
  video: {
    label: "فيديو/ريلز",
    keywords: ["فيديو|ريلز|شورت|reel|shorts|youtube|يوتيوب|facebook|فيسبوك|remotion|مونتاج|montage|video"],
    plugins: ["video-maker", "creator-studio"],
  },
  content: {
    label: "محتوى/كتابة",
    keywords: ["محتوى|content|سكربت|script|بوست|post|كابشن|caption|creator|خطاف|هوك"],
    plugins: ["creator-studio"],
  },
  "3d": {
    label: "3D/نمذجة",
    keywords: ["\\b3d\\b|three[\\s-]?d|chisel|\\bglb\\b|gltf|blender|godot|unreal|مجسم|مجسمات|نمذجة|ثلاثي"],
    plugins: ["3d-studio"],
  },
  skills: {
    label: "مهارات",
    keywords: ["مهارة|مهارات|skill|skills|skill finder"],
    plugins: ["skill-manager"],
  },
  "long-session": {
    label: "جلسة طويلة/سياق كبير",
    keywords: ["جلسة طويلة|سياق كبير|توكن|token|context window|context"],
    plugins: ["token-manager", "self-evolve"],
  },
}

const DEFAULT_CONFLICTS: ConflictRule[] = [
  {
    a: "super-brainstorm",
    b: "focus-guard",
    keep: "b",
    taskScope: ["code", "review"],
    explicitFor: "a",
    explicitPatterns: ["عصف ذهني|brainstorm|فكر بعمق|overdrive"],
    reason: "التوسع في العصف يتعارض مع وضع التركيز الصارم في focus-guard — يُسمح فقط بطلب صريح",
  },
  {
    a: "video-maker",
    b: "focus-guard",
    keep: "b",
    taskScope: ["code"],
    explicitFor: "a",
    explicitPatterns: ["اصنع فيديو|سوي فيديو|أنتج فيديو|ريلز|شورتس|render.*video|edit video"],
    reason: "لا تُحمّل بلاجنات الفيديو أثناء مهام البرمجة",
  },
  {
    a: "creator-studio",
    b: "focus-guard",
    keep: "b",
    taskScope: ["code"],
    explicitFor: "a",
    explicitPatterns: ["اصنع فيديو|سوي فيديو|أنتج فيديو|اكتب سكربت|سكربت فيديو|بوست|كابشن"],
    reason: "لا تُحمّل بلاجنات المحتوى أثناء مهام البرمجة",
  },
  {
    a: "3d-studio",
    b: "focus-guard",
    keep: "b",
    taskScope: ["code"],
    explicitFor: "a",
    explicitPatterns: ["اصنع مجسم|سوي مجسم|model.*3d|نمذجة"],
    reason: "لا تُحمّل بلاجنات النمذجة أثناء مهام البرمجة",
  },
]

const FALLBACK_PLUGINS: ManifestPlugin[] = [
  { name: "plugin-router", category: "always-on", priority: 100, approxContextChars: 350 },
  { name: "probact-guard", category: "always-on", priority: 95, approxContextChars: 0 },
  { name: "reward-system", category: "always-on", priority: 50, approxContextChars: 900 },
  { name: "veritas", category: "on-demand", priority: 85, approxContextChars: 1500 },
  { name: "self-evolve", category: "on-demand", priority: 80, approxContextChars: 1600 },
  { name: "focus-guard", category: "on-demand", priority: 75, approxContextChars: 600 },
  { name: "token-manager", category: "on-demand", priority: 70, approxContextChars: 200 },
  { name: "blind-grader", category: "on-demand", priority: 60, approxContextChars: 800 },
  { name: "super-brainstorm", category: "on-demand", priority: 55, approxContextChars: 1200 },
  { name: "skill-manager", category: "on-demand", priority: 55, approxContextChars: 800 },
  { name: "creator-studio", category: "on-demand", priority: 50, approxContextChars: 900 },
  { name: "video-maker", category: "on-demand", priority: 50, approxContextChars: 800 },
  { name: "3d-studio", category: "on-demand", priority: 50, approxContextChars: 500 },
  { name: "selfhood", category: "on-demand", priority: 40, approxContextChars: 900 },
  { name: "smart-orchestrator", category: "manual-only", priority: 30, approxContextChars: 400 },
]

export const DEFAULT_MANIFEST: Manifest = {
  schema: "probact.manifest.v1",
  suite: "universal-agent-suite",
  version: VERSION,
  router: {
    maxOnDemand: 3,
    defaultMode: "auto",
    tasks: DEFAULT_TASKS,
    conflictRules: DEFAULT_CONFLICTS,
  },
  plugins: FALLBACK_PLUGINS,
}

// ---------------------------------------------------------------------------
// Safety rules (deterministic, testable; never blocks by itself, never logs secrets)
// ---------------------------------------------------------------------------

interface Rule {
  re: RegExp
  label: string
}

const DANGEROUS_RULES: Rule[] = [
  { re: /\brm\s+-[a-z]*r[a-z]*f\b|\brm\s+-[a-z]*f[a-z]*r\b|\brm\s+-rf\b/i, label: "أمر حذف تكراري (rm -rf)" },
  { re: /Remove-Item[^\n]*-Recurse[^\n]*-Force|Remove-Item[^\n]*-Force[^\n]*-Recurse/i, label: "حذف تكراري في PowerShell (Remove-Item -Recurse -Force)" },
  { re: /\bdel\s+\/[fsq]|\brd\s+\/s\b/i, label: "أمر حذف تكراري في cmd" },
  { re: /\bformat\s+[a-z]:/i, label: "تهيئة قرص (format)" },
  { re: /\bmkfs\b|\bdd\s+if=/i, label: "كتابة على قرص خام (mkfs/dd)" },
  { re: /\bgit\s+push[^\n]*--force\b|\bgit\s+push[^\n]*\s-f\b/i, label: "git push --force" },
  { re: /\bgit\s+reset\s+--hard\b/i, label: "git reset --hard" },
  { re: /\bgit\s+clean\s+-[a-z]*f/i, label: "git clean -f (حذف ملفات غير متتبعة)" },
  { re: /\bDROP\s+(TABLE|DATABASE|SCHEMA)\b/i, label: "أمر DROP في قاعدة بيانات" },
  { re: /\b(curl|wget)\b[^\n]*\|\s*(ba)?sh\b/i, label: "تنفيذ سكربت من الإنترنت مباشرة (curl|sh)" },
  { re: /\bInvoke-Expression\b|\biex\s*\(/i, label: "تنفيذ نص كأمر (Invoke-Expression/iex)" },
  { re: /\b(shutdown|reboot|Restart-Computer|Stop-Computer)\b/i, label: "إيقاف/إعادة تشغيل الجهاز" },
  { re: /\bchmod\s+-R\s+777\b|\bchown\s+-R\b/i, label: "تغيير صلاحيات شامل (chmod/chown -R)" },
  { re: /\breg\s+delete\b|\bbcdedit\b|\btakeown\b|\bicacls\b/i, label: "تعديل إعدادات نظام حساس (reg/bcdedit/takeown/icacls)" },
  { re: /\bSet-ExecutionPolicy\s+Bypass\b/i, label: "تجاوز سياسة تنفيذ PowerShell" },
]

const SECRET_RULES: Rule[] = [
  { re: /\bsk-[A-Za-z0-9_-]{20,}/, label: "مفتاح يشبه OpenAI (sk-…)" },
  { re: /\bghp_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}/, label: "توكن GitHub" },
  { re: /\bAKIA[0-9A-Z]{16}\b/, label: "مفتاح AWS" },
  { re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/, label: "توكن Slack" },
  { re: /\bAIza[0-9A-Za-z_-]{30,}/, label: "مفتاح Google API" },
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, label: "مفتاح خاص (PEM)" },
  { re: /\bPB1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/, label: "توكن رخصة Probact (PB1)" },
  { re: /\bBearer\s+[A-Za-z0-9._-]{20,}/i, label: "Authorization: Bearer" },
  { re: /\b(api[_-]?key|secret|password|passwd|access[_-]?token|auth[_-]?token)\s*[:=]\s*["']?[A-Za-z0-9._\/-]{8,}/i, label: "قيمة سرية بصيغة key=…" },
]

const SENSITIVE_PATH_RULES: Rule[] = [
  { re: /(^|[\\/\s"'`])\.env(\.[a-z0-9_-]+)?\b/i, label: "ملف بيئة (.env)" },
  { re: /\.pem\b|\bid_rsa\b|\bid_ed25519\b|\.ssh[\\/]/i, label: "مفتاح/مجلد SSH أو شهادة" },
  { re: /\b[a-z0-9_-]+\.key\b|probact\.license|\.license\b|\bcredentials(\.json)?\b/i, label: "ملف مفاتيح/رخصة" },
  { re: /opencode\.json|settings\.json|\.github[\\/]workflows|config\.json\b/i, label: "تعديل إعدادات/CI حساسة" },
]

export function scanSafety(text: string): SafetyReport {
  const s = String(text ?? "")
  const categories: string[] = []
  const reasons: string[] = []
  let secretHits = 0
  const add = (cat: string, label: string) => {
    if (!categories.includes(cat)) categories.push(cat)
    if (!reasons.includes(label)) reasons.push(label)
  }
  for (const r of DANGEROUS_RULES) if (r.re.test(s)) add("dangerous-command", r.label)
  for (const r of SECRET_RULES) {
    const m = s.match(r.re)
    if (m) {
      secretHits += m.length
      add("secret-leak", r.label)
    }
  }
  for (const r of SENSITIVE_PATH_RULES) if (r.re.test(s)) add("sensitive-file", r.label)
  return { flagged: categories.length > 0, categories, reasons, secretHits }
}

// ---------------------------------------------------------------------------
// Pure decision engine
// ---------------------------------------------------------------------------

function rxTest(pattern: string, text: string): boolean {
  try {
    return new RegExp(pattern, "i").test(text)
  } catch {
    return false
  }
}

export function estimateTokens(chars: number): number {
  return Math.ceil(Math.max(0, chars) / 4)
}

export function classifyTask(text: string, manifest: Manifest): { task: string; score: number } {
  const tasks = manifest.router?.tasks ?? {}
  const s = String(text ?? "")
  let best = "chat"
  let bestScore = 0
  for (const name of Object.keys(tasks)) {
    if (name === "chat") continue
    const route = tasks[name]
    let score = 0
    for (const kw of route?.keywords ?? []) if (rxTest(kw, s)) score++
    if (score > bestScore) {
      best = name
      bestScore = score
    }
  }
  return { task: best, score: bestScore }
}

function normaliseState(manifest: Manifest, state?: RouterState, mode?: Mode): RouterState {
  const base: RouterState = {
    mode: state?.mode ?? manifest.router?.defaultMode ?? "auto",
    overrides: { ...(state?.overrides ?? {}) },
    breakers: { ...(state?.breakers ?? {}) },
  }
  if (mode) base.mode = mode
  return base
}

function buildCard(
  manifest: Manifest,
  task: string,
  taskLabel: string,
  mode: Mode,
  active: string[],
  alwaysOn: string[],
  deferred: string[],
  sensitive: SafetyReport,
  savedTokens: number
): string {
  const lines: string[] = []
  lines.push(
    `<plugin-router v=${VERSION} mode=${mode} task=${task} active="${active.join(",") || "none"}" always="${alwaysOn.join(",")}">`
  )
  const focus = active.length ? `طبّق توجيه: ${active.join(" + ")}${alwaysOn.length ? ` (دائم: ${alwaysOn.join(",")})` : ""}.` : `مهمة ${taskLabel}: لا بلاجن on-demand إضافية — أبقِ الرد مختصرًا.`
  const defer = deferred.length
    ? ` أخِّر بروتوكولات ${deferred.slice(0, 6).join(", ")}${deferred.length > 6 ? "…" : ""} لهذه المهمة (تقدير توفير سياق ~${savedTokens} توكن).`
    : ""
  lines.push(focus + defer)
  if (sensitive.flagged) {
    lines.push(
      `⚠️ إجراء حساس (${sensitive.categories.join("/")}: ${sensitive.reasons.slice(0, 3).join("؛ ")}): probact-guard نشط إلزاميًا — راجع الأمر/الملف قبل التنفيذ ولا تكشف أي مفتاح أو توكن.`
    )
  }
  lines.push("</plugin-router>")
  return lines.join("\n")
}

export function decide(manifest: Manifest, input: DecideInput): Decision {
  const text = String(input.text ?? "")
  const now = input.now ?? Date.now()
  const state = normaliseState(manifest, input.state, input.mode)
  const cfg = manifest.router ?? {}
  const cap = Math.max(1, cfg.maxOnDemand ?? 3)
  const plugins = Array.isArray(manifest.plugins) ? manifest.plugins : []
  const byName = new Map<string, ManifestPlugin>()
  for (const p of plugins) if (p && typeof p.name === "string") byName.set(p.name, p)

  const taskInfo = classifyTask(text, manifest)
  let task = taskInfo.task
  const tasks = cfg.tasks ?? {}

  // Long messages always pull token-manager (context budget awareness).
  const longSession = text.length >= 3000 || /\b(token|tokens|توكن|جلسة طويلة|سياق كبير)\b/i.test(text)
  if (longSession && task === "chat") task = "long-session"
  if (longSession && task !== "long-session" && byName.has("token-manager")) {
    // appended below as an extra candidate, task label stays
  }

  const alwaysOn = plugins
    .filter((p) => p.category === "always-on" && p.name !== "plugin-router")
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
    .map((p) => p.name)
  if (byName.has(GUARD) && !alwaysOn.includes(GUARD)) alwaysOn.unshift(GUARD)
  const guardActive = true // probact-guard is enforced regardless of mode/overrides
  const sensitive = scanSafety(text)

  const reasons: string[] = []
  const skipped: SkipNote[] = []
  const conflicts: ConflictNote[] = []
  const active: string[] = []

  const routePlugins: string[] = Array.isArray(tasks[task]?.plugins) ? tasks[task]!.plugins : []
  if (routePlugins.length) reasons.push(`المسار ${task} ← ${routePlugins.join(" + ")}`)
  else reasons.push("لا مسار مطابق — مهمة عامة")

  // Ordered candidates: route order first, then trigger-matched on-demand plugins by priority.
  const candidates: string[] = []
  const pushCandidate = (n: string) => {
    if (!candidates.includes(n)) candidates.push(n)
  }
  // On a long message, context monitoring gets the first slot so the cap cannot drop it.
  if (longSession && byName.has("token-manager")) pushCandidate("token-manager")
  for (const n of routePlugins) pushCandidate(n)
  for (const p of plugins) {
    if (p.category !== "on-demand") continue
    const t = p.triggers ?? []
    if (t.some((pattern) => rxTest(pattern, text))) pushCandidate(p.name)
  }
  if (longSession) pushCandidate("token-manager")

  const skipReason = (p: ManifestPlugin): string | null => {
    if (p.name === GUARD) return null
    if (p.category === "disabled") return "category:disabled"
    const br = state.breakers[p.name]
    if (br && br.until > now) return `circuit-open: ${br.reason}`
    if (input.pluginsDir && !existsSync(join(input.pluginsDir, p.name, "index.ts"))) return "missing: index.ts غير موجود"
    return null
  }

  // Explicit user enable/disable overrides
  const enabledOverrides = Object.keys(state.overrides).filter(
    (n) => state.overrides[n] === "enabled" && byName.has(n) && byName.get(n)!.category !== "always-on" && n !== GUARD
  )

  if (state.mode === "manual") {
    reasons.push("وضع manual: تُفعَّل فقط البلاجنات المصرّح بها يدويًا (/router on <name>)")
    for (const n of candidates) {
      const p = byName.get(n)
      if (!p) {
        skipped.push({ name: n, reason: "missing: غير موجود في manifest" })
        continue
      }
      if (p.category === "always-on") continue
      if (state.overrides[n] !== "enabled") {
        skipped.push({ name: n, reason: "manual-mode (استخدم /router on " + n + ")" })
      }
    }
    for (const n of enabledOverrides) {
      const p = byName.get(n)!
      const blocked = skipReason(p)
      if (blocked) skipped.push({ name: n, reason: blocked })
      else if (!active.includes(n)) active.push(n)
    }
  } else {
    // auto mode
    for (const n of enabledOverrides) if (!candidates.includes(n)) candidates.push(n)
    for (const n of candidates) {
      const p = byName.get(n)
      if (!p) {
        skipped.push({ name: n, reason: "missing: غير موجود في manifest" })
        continue
      }
      if (p.category === "always-on") continue
      if (p.name === GUARD) continue
      if (state.overrides[n] === "disabled") {
        skipped.push({ name: n, reason: "disabled-by-user" })
        continue
      }
      const blocked = skipReason(p)
      if (blocked) {
        skipped.push({ name: n, reason: blocked })
        continue
      }
      if (p.category === "manual-only" && state.overrides[n] !== "enabled") {
        skipped.push({ name: n, reason: "manual-only (استخدم /router on " + n + ")" })
        continue
      }
      active.push(n)
    }
  }

  // Conflict rules
  for (const rule of cfg.conflictRules ?? []) {
    const inA = active.includes(rule.a)
    const inB = active.includes(rule.b)
    if (!inA || !inB) continue
    if (rule.taskScope && rule.taskScope.length && !rule.taskScope.includes(task)) continue
    const explicit = (rule.explicitPatterns ?? []).some((pattern) => rxTest(pattern, text))
    let winner: string
    let dropped: string
    if (explicit && rule.explicitFor && (rule.explicitFor === "a" || rule.explicitFor === "b" || rule.explicitFor === rule.a || rule.explicitFor === rule.b)) {
      winner = rule.explicitFor === "a" || rule.explicitFor === rule.a ? rule.a : rule.b
      dropped = winner === rule.a ? rule.b : rule.a
    } else {
      winner = rule.keep === "a" ? rule.a : rule.b
      dropped = winner === rule.a ? rule.b : rule.a
    }
    const droppedPlugin = byName.get(dropped)
    if (!droppedPlugin || droppedPlugin.category === "always-on" || dropped === GUARD) {
      // always-on / guard plugins are never dropped by a conflict
      continue
    }
    const idx = active.indexOf(dropped)
    if (idx >= 0) active.splice(idx, 1)
    const reason = rule.reason ?? `${rule.a} × ${rule.b}`
    conflicts.push({ pair: [rule.a, rule.b], winner, dropped, reason, explicit })
    skipped.push({ name: dropped, reason: `conflict: ${reason}${explicit ? " (طُبّق الطلب الصريح)" : ""}` })
  }

  // Cap on-demand plugins (after conflict resolution so explicit requests survive).
  while (active.length > cap) {
    const dropped = active.pop()!
    skipped.push({ name: dropped, reason: `cap: الحد الأقصى ${cap} بلاجنات on-demand` })
  }

  // Deferred guidance estimate: on-demand plugins not active this turn.
  const deferred = plugins.filter((p) => p.category === "on-demand" && !active.includes(p.name))
  const deferredChars = deferred.reduce((sum, p) => sum + (p.approxContextChars ?? 800), 0)
  const savedTokens = estimateTokens(deferredChars)

  // In manual mode "deferred" conceptually includes everything not active
  const deferredNames = deferred.map((p) => p.name)
  if (active.length) reasons.push(`نشط: ${active.join(" + ")}`)
  if (sensitive.flagged) reasons.push(`حساس: ${sensitive.categories.join(", ")} — probact-guard إلزامي`)
  if (conflicts.length) reasons.push(`تعارضات مُنعت: ${conflicts.map((c) => `${c.dropped} vs ${c.winner}`).join(", ")}`)

  const taskLabel = tasks[task]?.label ?? task
  const card = buildCard(manifest, task, taskLabel, state.mode, active, alwaysOn, deferredNames, sensitive, savedTokens)

  return {
    task,
    taskScore: taskInfo.score,
    mode: state.mode,
    active,
    alwaysOn,
    skipped,
    conflicts,
    guardActive,
    sensitive,
    estimatedDeferredChars: deferredChars,
    estimatedSavedTokens: savedTokens,
    card,
    reasons,
  }
}

// ---------------------------------------------------------------------------
// Manifest + state persistence
// ---------------------------------------------------------------------------

function normaliseManifest(raw: unknown): Manifest | null {
  if (!raw || typeof raw !== "object") return null
  const obj = raw as Record<string, unknown>
  if (!Array.isArray(obj.plugins)) return null
  return obj as unknown as Manifest
}

function readManifest(): Manifest {
  const candidates = [process.env.PROBACT_MANIFEST, INSTALLED_MANIFEST, join(process.cwd(), "manifest.json")]
  for (const p of candidates) {
    if (!p) continue
    try {
      if (existsSync(p)) {
        const m = normaliseManifest(JSON.parse(readFileSync(p, "utf8")))
        if (m && m.plugins.length) return m
      }
    } catch {}
  }
  return DEFAULT_MANIFEST
}

function ensureBase() {
  if (!existsSync(BASE)) mkdirSync(BASE, { recursive: true })
}

function readJson<T>(path: string, fallback: T): T {
  try {
    if (!existsSync(path)) return fallback
    return JSON.parse(readFileSync(path, "utf8")) as T
  } catch {
    return fallback
  }
}

function writeJson(path: string, value: unknown) {
  try {
    ensureBase()
    writeFileSync(path, JSON.stringify(value, null, 2), "utf8")
  } catch {}
}

function readState(manifest: Manifest): RouterState {
  const raw = readJson<Partial<RouterState>>(STATE_PATH, {})
  return {
    mode: raw.mode === "manual" ? "manual" : raw.mode === "auto" ? "auto" : (manifest.router?.defaultMode ?? "auto"),
    overrides: raw.overrides && typeof raw.overrides === "object" ? raw.overrides : {},
    breakers: raw.breakers && typeof raw.breakers === "object" ? raw.breakers : {},
    updatedAt: raw.updatedAt,
  }
}

function writeState(state: RouterState) {
  writeJson(STATE_PATH, { ...state, updatedAt: new Date().toISOString() })
}

function emptyCounters(): Counters {
  return {
    decisions: 0,
    activations: 0,
    skips: 0,
    conflictsPrevented: 0,
    sensitiveFlags: 0,
    estimatedSavedTokens: 0,
    breakersTripped: 0,
    manualCommands: 0,
  }
}

function appendLog(entry: Record<string, unknown>) {
  try {
    ensureBase()
    const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n"
    appendFileSync(LOG_PATH, line, "utf8")
    // Keep the log light: trim to the last 400 lines when it grows past ~256 KB.
    try {
      const st = statSync(LOG_PATH)
      if (st.size > 256 * 1024) {
        const lines = readFileSync(LOG_PATH, "utf8").split(/\r?\n/).filter(Boolean)
        writeFileSync(LOG_PATH, lines.slice(-400).join("\n") + "\n", "utf8")
      }
    } catch {}
  } catch {}
}

function oneLine(s: string, n = 160): string {
  const v = String(s ?? "").replace(/\s+/g, " ").trim()
  return v.length > n ? v.slice(0, n - 1) + "…" : v
}

// ---------------------------------------------------------------------------
// Plugin
// ---------------------------------------------------------------------------

export default Plugin.define({
  id: "plugin-router",
  async setup(ctx: any) {
    const instanceId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    let toolCollision = false
    const registeredTools: string[] = []
    const manifest = readManifest()
    const pluginNames = manifest.plugins.map((p) => p.name)
    const pluginsDir: string | undefined = process.env.PROBACT_PLUGINS_DIR || undefined

    const prevStatus = readJson<Record<string, any>>(STATUS_PATH, {})
    const counters: Counters = { ...emptyCounters(), ...(prevStatus.counters ?? {}) }
    const failureWindow: Map<string, { count: number; first: number }> = new Map()
    const pendingBySession = new Map<string, { key: string; decision: Decision }>()
    const injectedBySession = new Map<string, string>()

    function persistStatus(patch: Record<string, unknown> = {}) {
      writeJson(STATUS_PATH, {
        instanceId,
        loaded: true,
        version: VERSION,
        location: ctx?.location?.directory ?? null,
        opencode: ctx?.app?.version ?? null,
        registeredTools,
        toolCollision,
        commands: ["/router"],
        manifest: { suite: manifest.suite ?? null, version: manifest.version ?? null, plugins: pluginNames },
        counters,
        updatedAt: new Date().toISOString(),
        ...patch,
      })
    }

    function current() {
      return { manifest, state: readState(manifest), counters, pluginsDir }
    }

    function decideFor(text: string): Decision {
      const { state } = current()
      const d = decide(manifest, { text, state, pluginsDir })
      counters.decisions++
      counters.activations += d.active.length
      counters.skips += d.skipped.length
      counters.conflictsPrevented += d.conflicts.length
      if (d.sensitive.flagged) counters.sensitiveFlags++
      counters.estimatedSavedTokens += d.estimatedSavedTokens
      appendLog({
        type: "decision",
        mode: d.mode,
        task: d.task,
        active: d.active,
        skipped: d.skipped,
        conflicts: d.conflicts.map((c) => ({ pair: c.pair, winner: c.winner, dropped: c.dropped, explicit: c.explicit })),
        sensitive: d.sensitive.flagged ? d.sensitive.categories : [],
        savedTokensEst: d.estimatedSavedTokens,
      })
      if (d.conflicts.length) {
        appendLog({
          type: "conflict",
          prevented: d.conflicts.map((c) => ({ dropped: c.dropped, winner: c.winner, reason: c.reason })),
        })
      }
      if (d.sensitive.flagged) {
        appendLog({ type: "sensitive", categories: d.sensitive.categories, reasons: d.sensitive.reasons, secretHits: d.sensitive.secretHits })
      }
      persistStatus({
        lastTask: d.task,
        lastActive: d.active,
        lastSkipped: d.skipped,
        lastConflicts: d.conflicts,
        lastDeferredTokensEst: d.estimatedSavedTokens,
      })
      return d
    }

    function describe(d: Decision): string {
      const lines: string[] = []
      lines.push(`plugin-router v${VERSION} — mode=${d.mode} · task=${d.task}${d.taskScore ? ` (${d.taskScore})` : ""}`)
      lines.push(`نشط (on-demand): ${d.active.length ? d.active.join(" · ") : "لا شيء"}`)
      lines.push(`دائم: ${d.alwaysOn.filter((n) => n !== "plugin-router").join(" · ") || "—"} · guard=${d.guardActive ? "نشط" : "معطّل"}`)
      if (d.skipped.length) lines.push(`متخطّى: ${d.skipped.map((s) => `${s.name} (${s.reason})`).join("؛ ")}`)
      if (d.conflicts.length) lines.push(`تعارضات مُنعت: ${d.conflicts.map((c) => `${c.dropped}⟂${c.winner}`).join("، ")}`)
      if (d.sensitive.flagged) lines.push(`⚠️ حساس: ${d.sensitive.categories.join(", ")} — ${d.sensitive.reasons.join("؛ ")}`)
      lines.push(`تقدير السياق المؤجّل: ${d.estimatedDeferredChars} حرف ≈ ${d.estimatedSavedTokens} توكن (chars/4 — تقدير لا فاتورة)`)
      lines.push(`الأسباب: ${d.reasons.join(" | ")}`)
      return lines.join("\n")
    }

    function statusText(): string {
      const state = readState(manifest)
      const now = Date.now()
      const breakers = Object.entries(state.breakers).filter(([, b]) => b.until > now)
      const overrides = Object.entries(state.overrides)
      const c = counters
      return [
        `plugin-router v${VERSION} — mode=${state.mode} · plugins=${pluginNames.length}`,
        `تصنيف: always-on=${manifest.plugins.filter((p) => p.category === "always-on").map((p) => p.name).join(",") || "—"}`,
        `on-demand=${manifest.plugins.filter((p) => p.category === "on-demand").map((p) => p.name).join(",") || "—"}`,
        `manual-only=${manifest.plugins.filter((p) => p.category === "manual-only").map((p) => p.name).join(",") || "—"} · disabled=${manifest.plugins.filter((p) => p.category === "disabled").map((p) => p.name).join(",") || "—"}`,
        `تجاوزات: ${overrides.length ? overrides.map(([n, v]) => `${n}=${v}`).join(" · ") : "لا شيء"}`,
        `قواطع مفتوحة: ${breakers.length ? breakers.map(([n, b]) => `${n} (${b.reason}, حتى ${new Date(b.until).toISOString()})`).join(" · ") : "لا شيء"}`,
        `إحصاء: قرارات=${c.decisions} تفعيلات=${c.activations} تخطٍ=${c.skips} تعارضات_مُنعت=${c.conflictsPrevented} حساس=${c.sensitiveFlags} توكن_مقدّر_موفّر=${c.estimatedSavedTokens} قواطع=${c.breakersTripped}`,
        `الأوامر: /router status · /router on <name> · /router off <name> · /router auto|manual · /router why <name> · /router reset`,
      ].join("\n")
    }

    function setOverride(name: string, value: "enabled" | "disabled"): string {
      const p = manifest.plugins.find((x) => x.name === name)
      if (!p) return `بلاجن غير معروف: ${name}. المتاح: ${pluginNames.join(", ")}`
      if (name === GUARD && value === "disabled") {
        return "probact-guard محمي بأولوية الأمان — لا يمكن تعطيله."
      }
      if (name === "plugin-router") return "plugin-router هو الراوتر نفسه — لا يُعطّل من داخله."
      const state = readState(manifest)
      state.overrides[name] = value
      writeState(state)
      counters.manualCommands++
      appendLog({ type: "override", name, value })
      persistStatus({ lastOverride: { name, value } })
      return value === "enabled"
        ? `تم تفعيل ${name} يدويًا.`
        : `تم تعطيل ${name} (أوامره وأدواته قد تبقى ظاهرة لأن OpenCode يحمّل كل البلاجنات المثبتة).`
    }

    function setMode(mode: Mode): string {
      const state = readState(manifest)
      state.mode = mode
      writeState(state)
      counters.manualCommands++
      appendLog({ type: "mode", mode })
      persistStatus({ lastMode: mode })
      return mode === "manual"
        ? "plugin-router → manual: لن يُفعّل أي on-demand تلقائيًا؛ استخدم /router on <name>."
        : "plugin-router → auto: التفعيل حسب نوع المهمة مع سقف on-demand."
    }

    function whyText(name: string): string {
      const state = readState(manifest)
      const p = manifest.plugins.find((x) => x.name === name)
      if (!p) return `بلاجن غير معروف: ${name}`
      const last = readJson<Record<string, any>>(STATUS_PATH, {})
      const lastSkips: SkipNote[] = Array.isArray(last.lastSkipped) ? last.lastSkipped : []
      const hit = lastSkips.find((s) => s.name === name)
      const parts: string[] = [`${name}: category=${p.category} priority=${p.priority ?? 0} role=${p.role ?? "—"}`]
      parts.push(`triggers: ${(p.triggers ?? []).join(" | ") || "—"}`)
      if (state.overrides[name]) parts.push(`تجاوز يدوي: ${state.overrides[name]}`)
      const br = state.breakers[name]
      if (br) parts.push(`قاطع: حتى ${new Date(br.until).toISOString()} — ${br.reason}`)
      if (last.lastActive && Array.isArray(last.lastActive)) {
        parts.push(last.lastActive.includes(name) ? "في آخر قرار: نشط ✓" : "في آخر قرار: غير نشط")
      }
      if (hit) parts.push(`سبب التخطي: ${hit.reason}`)
      if (!last.lastActive) parts.push("لا قرار مسجّل بعد — أرسل رسالة عادية أو استخدم plugin_router(action=decide).")
      return parts.join("\n")
    }

    function resetState(): string {
      writeState({ mode: manifest.router?.defaultMode ?? "auto", overrides: {}, breakers: {} })
      counters.manualCommands++
      appendLog({ type: "reset" })
      persistStatus({ lastResetAt: new Date().toISOString() })
      return "تم تصفير التجاوزات والقواطع (mode=auto)."
    }

    function tripBreaker(name: string, reason: string): string {
      if (!pluginNames.includes(name)) return `بلاجن غير معروف: ${name}`
      const state = readState(manifest)
      const prev = state.breakers[name]
      state.breakers[name] = {
        until: Date.now() + 10 * 60 * 1000,
        reason,
        failures: (prev?.failures ?? 0) + 1,
        trippedAt: new Date().toISOString(),
      }
      writeState(state)
      counters.breakersTripped++
      appendLog({ type: "breaker", name, reason, until: new Date(state.breakers[name].until).toISOString() })
      persistStatus({ lastBreaker: { name, reason } })
      return `قاطع الدائرة فُتح لـ ${name} لمدة 10 دقائق — السبب: ${reason}`
    }

    function handleRouterCommand(args: string): string {
      const parts = args.trim().split(/\s+/).filter(Boolean)
      const sub = (parts[0] ?? "status").toLowerCase()
      const arg = parts[1] ?? ""
      if (sub === "status" || sub === "") return statusText()
      if (sub === "auto") return setMode("auto")
      if (sub === "manual") return setMode("manual")
      if (sub === "on" || sub === "enable") return arg ? setOverride(arg, "enabled") : "الاستخدام: /router on <name>"
      if (sub === "off" || sub === "disable") return arg ? setOverride(arg, "disabled") : "الاستخدام: /router off <name>"
      if (sub === "why") return arg ? whyText(arg) : "الاستخدام: /router why <name>"
      if (sub === "reset") return resetState()
      if (sub === "log") {
        try {
          const lines = existsSync(LOG_PATH) ? readFileSync(LOG_PATH, "utf8").split(/\r?\n/).filter(Boolean) : []
          return lines.slice(-8).map((l) => oneLine(l, 220)).join("\n") || "السجل فارغ."
        } catch {
          return "تعذر قراءة السجل."
        }
      }
      return "أوامر /router: status | auto | manual | on <name> | off <name> | why <name> | log | reset"
    }

    function safeDecide(text: string): Decision | { error: string } {
      try {
        return decideFor(text)
      } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) }
      }
    }

    // ---- Hook: prompt (capture the user's message, compute the decision once) ----
    try {
      await ctx.session.hook("prompt", async (event: any) => {
        try {
          const sid = String(event?.sessionID ?? event?.session?.id ?? "")
          const raw =
            typeof event?.prompt?.text === "string"
              ? event.prompt.text
              : typeof event?.message?.text === "string"
                ? event.message.text
                : typeof event?.text === "string"
                  ? event.text
                  : ""
          const text = raw.trim()
          if (!text || text.startsWith("/")) return
          const d = decideFor(text)
          const key = `${text.length}:${hashText(text)}:${counters.decisions}`
          pendingBySession.set(sid, { key, decision: d })
        } catch (e) {
          appendLog({ type: "error", where: "prompt", message: oneLine(e instanceof Error ? e.message : String(e), 200) })
        }
      })
    } catch (e) {
      appendLog({ type: "error", where: "session.hook(prompt)", message: oneLine(String(e), 200) })
    }

    // ---- Hook: context (inject a compact card once per user turn) ----
    try {
      await ctx.session.hook("context", async (event: any) => {
        try {
          const sid = String(event?.sessionID ?? event?.session?.id ?? "")
          const pending = pendingBySession.get(sid)
          if (!pending) return
          if (injectedBySession.get(sid) === pending.key) return
          injectedBySession.set(sid, pending.key)
          if (event?.system && typeof event.system.push === "function") {
            event.system.push({ type: "text", text: pending.decision.card })
          }
          persistStatus({ lastCardChars: pending.decision.card.length, lastInjectedAt: new Date().toISOString() })
        } catch (e) {
          appendLog({ type: "error", where: "context", message: oneLine(e instanceof Error ? e.message : String(e), 200) })
        }
      })
    } catch (e) {
      appendLog({ type: "error", where: "session.hook(context)", message: oneLine(String(e), 200) })
    }

    // ---- Hook: execute.after (observe failures to trip circuit breakers) ----
    try {
      await ctx.tool.hook("execute.after", async (event: any) => {
        try {
          if (event?.status !== "error") return
          const msg = oneLine(String(event?.error?.message ?? event?.error ?? ""), 400)
          if (!msg) return
          const named = msg.match(/\[([a-z0-9][a-z0-9-]{1,40})\]/i) ?? msg.match(/plugin[: ]+([a-z0-9][a-z0-9-]{1,40})/i)
          if (!named) return
          const name = named[1].toLowerCase()
          if (name === "plugin-router" || !pluginNames.includes(name)) return
          const now = Date.now()
          const cur = failureWindow.get(name)
          if (!cur || now - cur.first > 10 * 60 * 1000) failureWindow.set(name, { count: 1, first: now })
          else {
            cur.count++
            failureWindow.set(name, cur)
            if (cur.count >= 3) {
              failureWindow.delete(name)
              tripBreaker(name, `3 أخطاء خلال 10 دقائق: ${oneLine(msg, 120)}`)
            }
          }
        } catch {}
      })
    } catch (e) {
      appendLog({ type: "error", where: "tool.hook(execute.after)", message: oneLine(String(e), 200) })
    }

    // ---- Tool: plugin_router ----
    try {
      let before: string[] = []
      try {
        before = ((await ctx.tool.list()) || []).map((t: any) => String(t?.id ?? t?.name ?? ""))
      } catch {}
      toolCollision = before.includes("plugin_router")
      if (!toolCollision) {
        await ctx.tool.transform((editor: any) => {
          editor.add({
            name: "plugin_router",
            description:
              "Plugin Router (Probact gatekeeper): يدير تفعيل بلاجنات الحزمة لكل مهمة — status (الحالة والتصنيف والتجاوزات والقواطع والإحصاء)، " +
              "decide (قرار التفعيل/التخطي/التعارض لنص معيّن)، enable/disable (تفعيل أو تعطيل بلاجن يدويًا)، mode (auto|manual)، " +
              "why (سبب قرار بلاجن)، check (فحص أمان: أوامر خطيرة/تسريب مفاتيح/ملفات حساسة)، log (آخر السجل)، reset (تصفير التجاوزات). " +
              "للقراءة والتحكم في التوجيه فقط — لا ينفّذ أوامر ولا يحمّل/يحذف بلاجنات.",
            input: {
              type: "object",
              properties: {
                action: {
                  type: "string",
                  enum: ["status", "decide", "enable", "disable", "mode", "why", "check", "log", "reset"],
                  description: "الإجراء المطلوب",
                },
                text: { type: "string", description: "نص المهمة (لـ decide) أو النص/الأمر المطلوب فحصه (لـ check)" },
                name: { type: "string", description: "اسم البلاجن (لـ enable / disable / why)" },
                mode: { type: "string", enum: ["auto", "manual"], description: "الوضع (لـ mode)" },
                limit: { type: "number", description: "عدد سطور السجل (لـ log)" },
              },
              required: ["action"],
              additionalProperties: false,
            },
            options: { codemode: true },
            execute: async (input: any) => {
              try {
                const action = String(input?.action ?? "status")
                if (action === "status") return { content: statusText() }
                if (action === "decide") {
                  const d = safeDecide(String(input?.text ?? ""))
                  if ("error" in d) return { content: `decide failed: ${d.error}` }
                  return { content: describe(d) + "\n\n" + d.card }
                }
                if (action === "enable") return { content: setOverride(String(input?.name ?? ""), "enabled") }
                if (action === "disable") return { content: setOverride(String(input?.name ?? ""), "disabled") }
                if (action === "mode") {
                  const m = String(input?.mode ?? "")
                  if (m !== "auto" && m !== "manual") return { content: "mode يجب أن يكون auto أو manual" }
                  return { content: setMode(m as Mode) }
                }
                if (action === "why") return { content: whyText(String(input?.name ?? "")) }
                if (action === "reset") return { content: resetState() }
                if (action === "check") {
                  const r = scanSafety(String(input?.text ?? ""))
                  if (!r.flagged) return { content: "آمن: لا أعراض أوامر خطيرة/أسرار/ملفات حساسة." }
                  return {
                    content: `⚠️ حساس (${r.categories.join(", ")}): ${r.reasons.join("؛ ")} — probact-guard إلزامي. لا تنفّذ قبل المراجعة ولا تكشف أي قيمة سرية.`,
                  }
                }
                if (action === "log") {
                  const limit = Math.max(1, Math.min(50, Number(input?.limit ?? 10)))
                  try {
                    const lines = existsSync(LOG_PATH) ? readFileSync(LOG_PATH, "utf8").split(/\r?\n/).filter(Boolean) : []
                    return { content: lines.slice(-limit).map((l) => oneLine(l, 240)).join("\n") || "السجل فارغ." }
                  } catch {
                    return { content: "تعذر قراءة السجل." }
                  }
                }
                return { content: "إجراء غير معروف. استخدم: status | decide | enable | disable | mode | why | check | log | reset" }
              } catch (e) {
                return { content: `plugin_router error: ${e instanceof Error ? e.message : String(e)}` }
              }
            },
          })
        })
        registeredTools.push("plugin_router")
      }
    } catch (e) {
      appendLog({ type: "error", where: "tool.transform", message: oneLine(String(e), 200) })
    }

    // ---- Command: /router ----
    try {
      await ctx.command.transform((editor: any) => {
        editor.add({
          name: "router",
          description:
            "Plugin Router — /router [status|auto|manual|on <name>|off <name>|why <name>|log|reset]: يدير تفعيل بلاجنات الحزمة لكل مهمة مع منع التعارضات وسقف on-demand",
          execute: async ({ sessionID, prompt, delivery }: any) => {
            try {
              const userText = String(prompt?.text ?? "").trim()
              const m = userText.match(/^\/router\s*([\s\S]*)$/i)
              const reply = handleRouterCommand(m?.[1] ?? "")
              await ctx.session.prompt({ ...prompt, sessionID, text: reply, delivery })
            } catch (e) {
              try {
                await ctx.session.prompt({
                  sessionID,
                  text: `plugin-router error: ${e instanceof Error ? e.message : String(e)}`,
                  delivery,
                })
              } catch {}
            }
          },
        })
      })
    } catch (e) {
      appendLog({ type: "error", where: "command.transform", message: oneLine(String(e), 200) })
    }

    persistStatus({ loaded: true, manifestFound: manifest !== DEFAULT_MANIFEST })
    try {
      console.log(`[plugin-router] v${VERSION} loaded (mode=${readState(manifest).mode}, plugins=${pluginNames.length})`)
    } catch {}

    return () => {
      try {
        const cur = readJson<Record<string, any>>(STATUS_PATH, {})
        if (cur && cur.instanceId && cur.instanceId !== instanceId) return
        writeJson(STATUS_PATH, { ...cur, loaded: false, unloadedAt: new Date().toISOString() })
      } catch {}
    }
  },
})

// ---------------------------------------------------------------------------
// Test helpers (named exports only; OpenCode uses the default export)
// ---------------------------------------------------------------------------

function hashText(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return String(h)
}

export const __router = {
  VERSION,
  decide,
  classifyTask,
  scanSafety,
  estimateTokens,
  readManifest,
  DEFAULT_MANIFEST,
}
