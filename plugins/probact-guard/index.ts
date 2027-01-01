/**
 * probact-guard — license gate + real advisory safety guard for the Probact Suite (Beta).
 *
 * Two jobs:
 *  1) License state (unchanged surface): Ed25519-signed PB1 tokens. Reads PROBACT_LICENSE_KEY
 *     or ~/.config/opencode/probact.license; when neither is provided it uses the built-in
 *     Beta token (free year, expires 2027-12-27). Signature is verified over "PB1.<payload>".
 *  2) Safety guard (new, real rules): scans the user's message for
 *       - dangerous commands (rm -rf, git push --force, DROP TABLE, curl|sh, ...)
 *       - leaked secrets (sk-…, ghp_…, AKIA…, PEM keys, PB1 tokens, Bearer …)
 *       - sensitive files (.env, SSH keys, probact.license, CI/editor configs)
 *     When flagged it injects one compact alert card per turn and logs only categories/reasons
 *     (never the secret value, never raw text).
 *
 * Honest limits: this is an advisory guard inside the model loop — it does not block OS commands
 * and is not a sandbox. OpenCode loads all installed plugins; the router keeps this plugin
 * non-disableable.
 */
import { Plugin } from "@opencode/plugin"
import { createPublicKey, verify } from "node:crypto"
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const VERSION = "0.9.0-beta"
const BASE = join(homedir(), ".config", "opencode", "self-improve")
const STATUS_PATH = join(BASE, ".probact-guard-status.json")
const EVENTS_DIR = join(BASE, "probact-guard")
const EVENTS_PATH = join(EVENTS_DIR, "events.jsonl")
const LICENSE_FILE = join(homedir(), ".config", "opencode", "probact.license")

// ---------------------------------------------------------------------------
// License
// ---------------------------------------------------------------------------

const LICENSE_PRODUCT = "probact"
const LICENSE_PUBLIC_KEY_B64 = "MCowBQYDK2VwAyEAg/7gwl4yrJGURqN8G7mOyDvbF2L7MK/0f1oN0UGf524="
const BETA_TOKEN =
  "PB1.eyJwcm9kdWN0IjoicHJvYmFjdCIsImN1c3RvbWVyIjoiQkVUQS1QVUJMSUMiLCJpc3N1ZWQiOiIyMDI2LTEyLTI3VDE3OjE0OjAzLjQ1NloiLCJleHBpcmVzIjoiMjAyNy0xMi0yN1QxNzoxNDowMy40NTZaIiwibGljZW5zZUlkIjoiYmV0YS0xeS0yMDI2In0.HZd7_RDHFb01nD4GnV-qiK-D8XHhizzNXomT71wiZyP_zGLEb7PoDwSk4zMwm07ADi_DWdD97gOB59yRiFmICw"
const BETA_SOURCE = "built-in beta token"
const ENV_SOURCE = "env PROBACT_LICENSE_KEY"
const FILE_SOURCE = "~/.config/opencode/probact.license"

export type LicenseState = "licensed" | "beta-free-year" | "expired" | "invalid-key"

export interface LicensePayload {
  product?: string
  customer?: string
  issued?: string
  expires?: string
  licenseId?: string
}

export interface LicenseInfo {
  state: LicenseState
  entitled: boolean
  customer: string | null
  expires: string | null
  source: string
  licenseId: string | null
  reason?: string
}

export interface TokenCheck {
  ok: boolean
  payload?: LicensePayload
  reason?: string
}

export function verifyLicenseToken(token: string): TokenCheck {
  const t = String(token ?? "").trim()
  const parts = t.split(".")
  if (parts.length !== 3 || parts[0] !== "PB1") return { ok: false, reason: "bad format (expected PB1.<payload>.<signature>)" }
  let publicKey
  try {
    publicKey = createPublicKey({ key: Buffer.from(LICENSE_PUBLIC_KEY_B64, "base64"), format: "der", type: "spki" })
  } catch {
    return { ok: false, reason: "embedded public key unreadable" }
  }
  let valid = false
  try {
    valid = verify(null, Buffer.from(`PB1.${parts[1]}`, "utf8"), publicKey, Buffer.from(parts[2], "base64url"))
  } catch {
    valid = false
  }
  if (!valid) return { ok: false, reason: "bad signature" }
  let payload: LicensePayload
  try {
    payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"))
  } catch {
    return { ok: false, reason: "bad payload" }
  }
  if (!payload || typeof payload !== "object") return { ok: false, reason: "bad payload" }
  if (payload.product !== LICENSE_PRODUCT) return { ok: false, reason: "wrong product" }
  return { ok: true, payload }
}

function readLicenseFile(): string {
  try {
    if (!existsSync(LICENSE_FILE)) return ""
    return readFileSync(LICENSE_FILE, "utf8").replace(/\s+/g, "")
  } catch {
    return ""
  }
}

export function resolveLicense(now: number = Date.now(), options: { envToken?: string; fileToken?: string } = {}): LicenseInfo {
  const envToken = options.envToken !== undefined ? String(options.envToken).trim() : String(process.env.PROBACT_LICENSE_KEY ?? "").trim()
  const fileToken = options.fileToken !== undefined ? String(options.fileToken).trim() : readLicenseFile()
  const provided = envToken || fileToken
  const source = envToken ? ENV_SOURCE : fileToken ? FILE_SOURCE : BETA_SOURCE
  const token = provided || BETA_TOKEN

  const check = verifyLicenseToken(token)
  if (!check.ok || !check.payload) {
    if (!provided) {
      // Should never happen unless the embedded token is corrupted.
      return { state: "invalid-key", entitled: false, customer: null, expires: null, source, licenseId: null, reason: `built-in token: ${check.reason}` }
    }
    return { state: "invalid-key", entitled: false, customer: null, expires: null, source, licenseId: null, reason: check.reason }
  }
  const p = check.payload
  const expires = typeof p.expires === "string" ? p.expires : null
  const expMs = expires ? Date.parse(expires) : NaN
  const expired = !Number.isFinite(expMs) || expMs <= now
  const customer = typeof p.customer === "string" ? p.customer : null
  const licenseId = typeof p.licenseId === "string" ? p.licenseId : null
  if (expired) {
    return { state: "expired", entitled: false, customer, expires, source, licenseId, reason: "token expired" }
  }
  return {
    state: provided ? "licensed" : "beta-free-year",
    entitled: true,
    customer,
    expires,
    source,
    licenseId,
  }
}

function licenseLabel(state: LicenseState): string {
  switch (state) {
    case "licensed":
      return "مفعّلة (رخصة موقّعة)"
    case "beta-free-year":
      return "مفعّلة — بيتا مجانية لسنة (توكن مدمج)"
    case "expired":
      return "منتهية الصلاحية"
    case "invalid-key":
      return "مفتاح غير صالح"
    default:
      return String(state)
  }
}

// ---------------------------------------------------------------------------
// Safety rules (deterministic; never echoes matches)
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
  { re: /\bgit\s+push[^\n]*--force(?![\w-])|\bgit\s+push[^\n]*\s-f\b/i, label: "git push --force" },
  { re: /\bgit\s+reset\s+--hard\b/i, label: "git reset --hard" },
  { re: /\bgit\s+clean\s+-[a-z]*f/i, label: "git clean -f (حذف ملفات غير متتبعة)" },
  { re: /\bDROP\s+(TABLE|DATABASE|SCHEMA)\b/i, label: "أمر DROP في قاعدة بيانات" },
  { re: /\b(curl|wget)\b[^\n]*\|\s*(ba)?sh\b/i, label: "تنفيذ سكربت من الإنترنت مباشرة (curl|sh)" },
  { re: /\bInvoke-Expression\b|\biex\s*\(/i, label: "تنفيذ نص كأمر (Invoke-Expression/iex)" },
  { re: /\b(shutdown|reboot|Restart-Computer|Stop-Computer)\b/i, label: "إيقاف/إعادة تشغيل الجهاز" },
  { re: /\bchmod\s+-R\s+777\b|\bchown\s+-R\b/i, label: "تغيير صلاحيات شامل (chmod/chown -R)" },
  { re: /\breg\s+delete\b|\bbcdedit\b|\btakeown\b|\bicacls\b/i, label: "تعديل إعدادات نظام حساس (reg/bcdedit/takeown/icacls)" },
  { re: /\bSet-ExecutionPolicy\s+Bypass\b/i, label: "تجاوز سياسة تنفيذ PowerShell" },
  { re: /\bgit\s+filter-branch\b|\bgit\s+reflog\s+expire\b/i, label: "إعادة كتابة تاريخ git (filter-branch/reflog expire)" },
]

const SECRET_RULES: Rule[] = [
  { re: /\bsk-(?:ant-)?[A-Za-z0-9_-]{20,}/, label: "مفتاح يشبه OpenAI/Anthropic (sk-…)" },
  { re: /\bsk_live_[A-Za-z0-9]{16,}|\brk_live_[A-Za-z0-9]{16,}/, label: "مفتاح Stripe (sk_live_/rk_live_)" },
  { re: /\bghp_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}|\bgho_[A-Za-z0-9]{20,}/, label: "توكن GitHub" },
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

export interface SafetyScan {
  flagged: boolean
  categories: string[]
  reasons: string[]
  secretHits: number
}

export function scanSafety(input: unknown): SafetyScan {
  const s = String(input ?? "")
  const categories: string[] = []
  const reasons: string[] = []
  let secretHits = 0
  const add = (cat: string, label: string) => {
    if (!categories.includes(cat)) categories.push(cat)
    if (!reasons.includes(label)) reasons.push(label)
  }
  for (const r of DANGEROUS_RULES) if (r.re.test(s)) add("dangerous-command", r.label)
  for (const r of SECRET_RULES) {
    const m = s.match(new RegExp(r.re.source, "gi"))
    if (m && m.length) {
      secretHits += m.length
      add("secret-leak", r.label)
    }
  }
  for (const r of SENSITIVE_PATH_RULES) if (r.re.test(s)) add("sensitive-file", r.label)
  return { flagged: categories.length > 0, categories, reasons, secretHits }
}

function guardAlertCard(scan: SafetyScan): string {
  const parts: string[] = []
  if (scan.categories.includes("dangerous-command")) parts.push("قد يحتوي الطلب أمرًا خطيرًا — اشرح أثره واطلب تأكيدًا صريحًا قبل التنفيذ ولا تنفّذه تلقائيًا")
  if (scan.categories.includes("secret-leak")) parts.push("لا تكرر أي مفتاح/توكن/سر ظهر في النص ولا تكتبه في ملفات أو أوامر أو سجل")
  if (scan.categories.includes("sensitive-file")) parts.push("ملف/إعداد حساس مذكور — اقرأ/عدّل بأقل قدر وبدون كشف محتواه السري")
  return [
    `<probact-guard> ⚠️ إجراء حساس (${scan.categories.join("/")}): ${scan.reasons.slice(0, 4).join("؛ ")}.`,
    `${parts.join("؛ ")}.`,
    "</probact-guard>",
  ].join("\n")
}

function unlicensedCard(lic: LicenseInfo): string {
  return [
    `<probact-guard> ⚠️ Probact Suite غير مفعّلة (${lic.state}${lic.reason ? `: ${lic.reason}` : ""}).`,
    "احفظ مفتاحك (يبدأ بـ PB1.) في ~/.config/opencode/probact.license أو متغير البيئة PROBACT_LICENSE_KEY ثم أعد تشغيل OpenCode. اكتب /probact للتفاصيل.",
    "</probact-guard>",
  ].join("\n")
}

// ---------------------------------------------------------------------------
// Small local helpers
// ---------------------------------------------------------------------------

function ensureDir(path: string) {
  try {
    if (!existsSync(path)) mkdirSync(path, { recursive: true })
  } catch {}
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
    ensureDir(BASE)
    writeFileSync(path, JSON.stringify(value, null, 2), "utf8")
  } catch {}
}

function oneLine(s: unknown, n = 180): string {
  const v = String(s ?? "").replace(/\s+/g, " ").trim()
  return v.length > n ? v.slice(0, n - 1) + "…" : v
}

function eventText(event: any): string {
  const candidates = [event?.prompt?.text, event?.message?.text, event?.text]
  for (const c of candidates) if (typeof c === "string" && c.trim()) return c
  return ""
}

function sessionIdOf(event: any): string {
  return String(event?.sessionID ?? event?.session?.id ?? "global")
}

function pushSystem(event: any, text: string): boolean {
  try {
    if (event && event.system && typeof event.system.push === "function") {
      event.system.push({ type: "text", text })
      return true
    }
  } catch {}
  return false
}

function appendGuardEvent(entry: Record<string, unknown>) {
  try {
    ensureDir(EVENTS_DIR)
    appendFileSync(EVENTS_PATH, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n", "utf8")
    try {
      const st = statSync(EVENTS_PATH)
      if (st.size > 128 * 1024) {
        const lines = readFileSync(EVENTS_PATH, "utf8").split(/\r?\n/).filter(Boolean)
        writeFileSync(EVENTS_PATH, lines.slice(-200).join("\n") + "\n", "utf8")
      }
    } catch {}
  } catch {}
}

interface GuardStats {
  promptScans: number
  flaggedTurns: number
  cardsInjected: number
  licenseWarnings: number
  checks: number
  byCategory: Record<string, number>
  lastCategories: string[]
  lastReasons: string[]
  lastScanAt: string | null
}

function emptyStats(): GuardStats {
  return {
    promptScans: 0,
    flaggedTurns: 0,
    cardsInjected: 0,
    licenseWarnings: 0,
    checks: 0,
    byCategory: {},
    lastCategories: [],
    lastReasons: [],
    lastScanAt: null,
  }
}

// ---------------------------------------------------------------------------
// Plugin
// ---------------------------------------------------------------------------

export default Plugin.define({
  id: "probact-guard",
  async setup(ctx: any) {
    const instanceId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    const registeredTools: string[] = []
    const commands = ["/probact"]
    let toolCollision = false

    const prev = readJson<Record<string, any>>(STATUS_PATH, {})
    const stats: GuardStats = { ...emptyStats(), ...(prev?.guard ?? {}) }
    if (!stats.byCategory || typeof stats.byCategory !== "object") stats.byCategory = {}

    const pendingBySession = new Map<string, { key: string; scan: SafetyScan | null }>()
    const injectedBySession = new Map<string, string>()
    const license = resolveLicense()

    function persistStatus(patch: Record<string, unknown> = {}) {
      writeJson(STATUS_PATH, {
        instanceId,
        loaded: true,
        location: ctx?.location?.directory ?? null,
        opencode: ctx?.app?.version ?? null,
        registeredTools,
        toolCollision,
        commands,
        licenseState: license.state,
        licenseEntitled: license.entitled,
        licenseCustomer: license.customer,
        licenseExpires: license.expires,
        licenseSource: license.source,
        licenseId: license.licenseId,
        licenseReason: license.reason ?? null,
        guard: stats,
        version: VERSION,
        updatedAt: new Date().toISOString(),
        ...patch,
      })
    }

    function bumpCategories(categories: string[]) {
      for (const c of categories) stats.byCategory[c] = (stats.byCategory[c] ?? 0) + 1
    }

    function recordScan(scan: SafetyScan, where: string) {
      stats.lastCategories = scan.categories.slice()
      stats.lastReasons = scan.reasons.slice()
      stats.lastScanAt = new Date().toISOString()
      bumpCategories(scan.categories)
      appendGuardEvent({ where, categories: scan.categories, reasons: scan.reasons, secretHits: scan.secretHits })
    }

    function licenseText(): string {
      const lic = license
      const lines: string[] = []
      lines.push("Probact Suite (Beta): حالة رخصة حزمة البلاغنات")
      lines.push(`- الحالة: ${licenseLabel(lic.state)}${lic.reason ? ` (${lic.reason})` : ""}`)
      lines.push(`- مفعّلة: ${lic.entitled ? "نعم" : "لا"}`)
      lines.push(`- العميل: ${lic.customer ?? "—"}`)
      lines.push(`- تنتهي: ${lic.expires ?? "—"}`)
      lines.push(`- المصدر: ${lic.source}`)
      lines.push(`- ملف الرخصة: ${LICENSE_FILE}`)
      lines.push("احفظ مفتاحك (يبدأ بـ PB1.) في ~/.config/opencode/probact.license أو متغير البيئة PROBACT_LICENSE_KEY ثم أعد تشغيل OpenCode. نسخة Beta مفعّلة مجانًا لسنة عبر توكن مدمج.")
      return lines.join("\n")
    }

    function stateText(): string {
      const scan = stats.lastCategories.length
        ? `آخر فحص حساس: ${stats.lastCategories.join(", ")} — ${stats.lastReasons.slice(0, 3).join("؛ ")}`
        : "لا إشارات حساسة مسجّلة بعد."
      return [
        "أنت تعرض حالة رخصة Probact Suite (Beta) والحارس للمستخدم بالعربية من هذه البيانات فقط (لا تخترع):",
        licenseText(),
        `- الحارس: فحوص=${stats.promptScans} · تنبيهات=${stats.flaggedTurns} · بطاقات=${stats.cardsInjected} · ${scan}`,
        "قدم إجابة قصيرة واضحة.",
      ].join("\n")
    }

    function formatStatus(): string {
      return [
        `probact-guard v${VERSION} — license=${license.state} · entitled=${license.entitled ? "yes" : "no"} · customer=${license.customer ?? "—"} · expires=${license.expires ?? "—"} · source=${license.source}`,
        `الحارس: promptScans=${stats.promptScans} flaggedTurns=${stats.flaggedTurns} cardsInjected=${stats.cardsInjected} licenseWarnings=${stats.licenseWarnings} checks=${stats.checks}`,
        `قواعد: أوامر خطيرة=${DANGEROUS_RULES.length} · أسرار=${SECRET_RULES.length} · ملفات حساسة=${SENSITIVE_PATH_RULES.length}`,
        `أوامر: /probact [status|license|guard|check <text>|rules|log|help]`,
      ].join("\n")
    }

    function rulesText(): string {
      const lines: string[] = []
      lines.push(`probact-guard — قواعد الحماية (advisory داخل حلقة النموذج، ليست Sandbox للنظام)`)
      lines.push(`أوامر خطيرة (${DANGEROUS_RULES.length}): ${DANGEROUS_RULES.map((r) => r.label).join(" · ")}`)
      lines.push(`تسريب مفاتيح (${SECRET_RULES.length}): ${SECRET_RULES.map((r) => r.label).join(" · ")}`)
      lines.push(`ملفات حساسة (${SENSITIVE_PATH_RULES.length}): ${SENSITIVE_PATH_RULES.map((r) => r.label).join(" · ")}`)
      return lines.join("\n")
    }

    function logText(limit = 8): string {
      try {
        if (!existsSync(EVENTS_PATH)) return "سجل الحارس فارغ."
        const lines = readFileSync(EVENTS_PATH, "utf8").split(/\r?\n/).filter(Boolean)
        return lines.slice(-Math.max(1, Math.min(50, limit))).join("\n") || "سجل الحارس فارغ."
      } catch {
        return "تعذر قراءة سجل الحارس."
      }
    }

    function checkText(text: string): { scan: SafetyScan; reply: string } {
      const scan = scanSafety(text)
      stats.checks++
      if (scan.flagged) {
        stats.flaggedTurns++
        recordScan(scan, "check")
        persistStatus()
        return {
          scan,
          reply: `⚠️ حساس (${scan.categories.join(", ")}): ${scan.reasons.join("؛ ")}. لا تنفّذ قبل المراجعة ولا تكشف أي قيمة سرية.`,
        }
      }
      stats.lastScanAt = new Date().toISOString()
      return { scan, reply: "آمن: لا أوامر خطيرة أو أسرار أو ملفات حساسة في النص." }
    }

    function handleProbactCommand(args: string): string {
      const raw = String(args ?? "").trim()
      const parts = raw.split(/\s+/).filter(Boolean)
      const sub = (parts[0] ?? "status").toLowerCase()
      if (sub === "status") return formatStatus() + "\n\n" + licenseText()
      if (sub === "license") return licenseText()
      if (sub === "guard") {
        return [
          `حارس probact-guard — scans=${stats.promptScans} · flagged=${stats.flaggedTurns} · cards=${stats.cardsInjected} · licenseWarnings=${stats.licenseWarnings}`,
          `byCategory: ${Object.keys(stats.byCategory).length ? Object.entries(stats.byCategory).map(([k, v]) => `${k}=${v}`).join(" · ") : "—"}`,
          stats.lastCategories.length ? `آخر إشارة: ${stats.lastCategories.join(", ")} — ${stats.lastReasons.slice(0, 3).join("؛ ")}` : "لا إشارات مسجّلة.",
        ].join("\n")
      }
      if (sub === "check") return checkText(raw.slice(parts[0].length).trim()).reply
      if (sub === "rules") return rulesText()
      if (sub === "log") return logText(8)
      if (sub === "help") return "أوامر /probact: status | license | guard | check <text> | rules | log"
      return "أوامر /probact: status | license | guard | check <text> | rules | log"
    }

    // ---- Hook: prompt — scan user message (advisory, logs categories only) ----
    try {
      await ctx.session.hook("prompt", async (event: any) => {
        try {
          const sid = sessionIdOf(event)
          const raw = eventText(event)
          const text = raw.trim()
          if (!text || text.startsWith("/")) return
          stats.promptScans++
          const scan = scanSafety(text)
          if (scan.flagged) {
            stats.flaggedTurns++
            recordScan(scan, "prompt")
            const key = `${text.length}:${hashText(text)}:${stats.promptScans}`
            pendingBySession.set(sid, { key, scan })
            persistStatus({ lastFlaggedAt: new Date().toISOString(), lastCategories: scan.categories })
          }
        } catch (e) {
          appendGuardEvent({ where: "prompt", error: oneLine(e instanceof Error ? e.message : String(e), 200) })
        }
      })
    } catch (e) {
      appendGuardEvent({ where: "session.hook(prompt)", error: oneLine(e, 200) })
    }

    // ---- Hook: context — inject at most one compact card per turn ----
    try {
      await ctx.session.hook("context", async (event: any) => {
        try {
          const sid = sessionIdOf(event)
          const pending = pendingBySession.get(sid)
          const key = `${pending?.key ?? "none"}:lic=${license.entitled ? 1 : 0}`
          if (injectedBySession.get(sid) === key) return
          const cards: string[] = []
          if (!license.entitled) {
            cards.push(unlicensedCard(license))
            stats.licenseWarnings++
          }
          if (pending?.scan?.flagged) {
            cards.push(guardAlertCard(pending.scan))
            stats.cardsInjected++
          }
          if (!cards.length) {
            injectedBySession.set(sid, key)
            return
          }
          if (!pushSystem(event, cards.join("\n"))) return
          injectedBySession.set(sid, key)
          persistStatus({ lastCardAt: new Date().toISOString() })
        } catch (e) {
          appendGuardEvent({ where: "context", error: oneLine(e instanceof Error ? e.message : String(e), 200) })
        }
      })
    } catch (e) {
      appendGuardEvent({ where: "session.hook(context)", error: oneLine(e, 200) })
    }

    // ---- Tool: probact_status ----
    try {
      let before: string[] = []
      try {
        before = ((await ctx.tool.list()) || []).map((t: any) => String(t?.id ?? t?.name ?? ""))
      } catch {}
      toolCollision = before.includes("probact_status")
      if (!toolCollision) {
        await ctx.tool.transform((editor: any) => {
          editor.add({
            name: "probact_status",
            description:
              "Probact Suite (Beta): حالة لايسن حزمة البلاغنات والحارس — state (ملخص عربي جاهز للعرض للمستخدم)، status (حالة تقنية)، " +
              "check (فحص نص/أمر: أوامر خطيرة، تسريب مفاتيح، ملفات حساسة — بدون كشف القيم)، rules (قواعد الحماية)، log (آخر أحداث الحارس). " +
              "الحارس استشاري: لا ينفّذ أوامر ولا يحذف شيئًا.",
            input: {
              type: "object",
              properties: {
                action: { type: "string", enum: ["state", "status", "check", "rules", "log"], description: "الإجراء (الافتراضي state)" },
                text: { type: "string", description: "النص أو الأمر المطلوب فحصه (لـ check)" },
                limit: { type: "number", description: "عدد سطور السجل (لـ log)" },
              },
              additionalProperties: false,
            },
            options: { codemode: true },
            execute: async (input: any) => {
              try {
                const action = String(input?.action ?? "state")
                if (action === "state") return { content: stateText() }
                if (action === "status") return { content: formatStatus() + "\n" + JSON.stringify(readJson(STATUS_PATH, {}), null, 2).slice(0, 1800) }
                if (action === "check") return { content: checkText(String(input?.text ?? "")).reply }
                if (action === "rules") return { content: rulesText() }
                if (action === "log") return { content: logText(Number(input?.limit ?? 8)) }
                return { content: "إجراء غير معروف. استخدم: state | status | check | rules | log" }
              } catch (e) {
                return { content: `probact_status error: ${oneLine(e instanceof Error ? e.message : String(e), 200)}` }
              }
            },
          })
        })
        registeredTools.push("probact_status")
      }
    } catch (e) {
      appendGuardEvent({ where: "tool.transform", error: oneLine(e, 200) })
    }

    // ---- Command: /probact ----
    try {
      await ctx.command.transform((editor: any) => {
        editor.add({
          name: "probact",
          description:
            "Probact Guard — /probact [status|license|guard|check <text>|rules|log|help]: حالة الرخصة والحارس، فحص أوامر خطيرة/تسريب مفاتيح/ملفات حساسة",
          execute: async ({ sessionID, prompt, delivery }: any) => {
            try {
              const userText = String(prompt?.text ?? "").trim()
              const m = userText.match(/^\/probact\s*([\s\S]*)$/i)
              const reply = handleProbactCommand(m?.[1] ?? "")
              await ctx.session.prompt({ ...prompt, sessionID, text: reply, delivery })
            } catch (e) {
              try {
                await ctx.session.prompt({
                  sessionID,
                  text: `probact-guard error: ${oneLine(e instanceof Error ? e.message : String(e), 200)}`,
                  delivery,
                })
              } catch {}
            }
          },
        })
      })
    } catch (e) {
      appendGuardEvent({ where: "command.transform", error: oneLine(e, 200) })
    }

    persistStatus({ startedAt: new Date().toISOString() })
    try {
      console.log(`[probact-guard] v${VERSION} loaded license=${license.state} entitled=${license.entitled}`)
    } catch {}

    return () => {
      try {
        const cur = readJson<Record<string, any>>(STATUS_PATH, {})
        if (!cur || cur.instanceId !== instanceId) return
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

export const __guard = {
  VERSION,
  verifyLicenseToken,
  resolveLicense,
  scanSafety,
  rules: { dangerous: DANGEROUS_RULES.length, secrets: SECRET_RULES.length, sensitive: SENSITIVE_PATH_RULES.length },
}
