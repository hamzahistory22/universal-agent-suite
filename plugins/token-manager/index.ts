/**
 * token-manager — real measurement of injected system-context size, with warn-only guidance.
 *
 * - Measures the characters actually pushed into the system context during the "context" hook
 *   (sums string entries and { text } entries) and reports an ESTIMATE in tokens (chars / 4).
 * - Modes: off | small (20,000 chars) | medium (48,000 chars) | mega (measure only, no cap)
 *   | auto (chat → small, anything task-like → medium).
 * - A manual mode chosen with /token expires after 30 minutes and falls back to auto.
 * - Warn-only: when injected chars exceed the cap it appends ONE short warning card per turn.
 *   It NEVER edits or deletes other plugins' injections.
 *
 * Honest limit: chars/4 is a direction indicator, not provider billing. It counts characters
 * visible in the "context" hook event, not the model's hidden tokenizer tokens.
 */
import { Plugin } from "@opencode/plugin"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const VERSION = "0.1.0-beta"
const BASE = join(homedir(), ".config", "opencode", "self-improve")
const STATUS_PATH = join(BASE, ".token-manager-status.json")
const STATE_PATH = join(BASE, ".token-manager-state.json")

export type TokenMode = "off" | "small" | "medium" | "mega" | "auto"
const MODES: TokenMode[] = ["off", "small", "medium", "mega", "auto"]
const MANUAL_MS = 30 * 60 * 1000
const SMALL_CAP = 20_000
const MEDIUM_CAP = 48_000
const LONG_MESSAGE_CHARS = 3000

const TASK_RE =
  /برمجة|كود|دالة|function|class|refactor|typescript|javascript|python|react|node\b|bug|error|خطأ|أصلح|اصلح|صلّح|صلح|ديباج|debug|test|اختبار|فيديو|ريلز|شورت|video|سكريبت|script|محتوى|content|بوست|post|كابشن|caption|راجع|مراجعة|review|تدقيق|audit|تغليف|تصميم|design|مجسم|3d|تحليل|analysis|عصف|brainstorm|أفكار|افكار/i

export interface TokenState {
  requested: TokenMode
  manual: boolean
  until: number | null
}

export interface TokenStats {
  lastContextChars: number
  peakContextChars: number
  measuredTurns: number
  injectedTurns: number
  lastWhy: string
  lastMode: string
  lastTokensEst: number
  totalSavedWarnings: number
}

export function estimateTokens(chars: number): number {
  return Math.ceil(Math.max(0, chars) / 4)
}

export function capForMode(mode: TokenMode): number {
  if (mode === "small") return SMALL_CAP
  if (mode === "medium") return MEDIUM_CAP
  return 0 // off / mega / auto (auto resolves to small or medium before this is called)
}

export function autoModeFor(text: string): "small" | "medium" {
  const s = String(text ?? "")
  if (s.length >= LONG_MESSAGE_CHARS) return "medium"
  if (TASK_RE.test(s)) return "medium"
  return "small"
}

export function resolveEffectiveMode(text: string, state: TokenState, now: number): { mode: TokenMode; manual: boolean; manualExpiresAt: string | null; requested: TokenMode } {
  const manualActive = state.manual && state.until !== null && state.until > now && state.requested !== "auto"
  const requested: TokenMode = manualActive ? state.requested : "auto"
  const mode: TokenMode = requested === "auto" ? autoModeFor(text) : requested
  return {
    mode,
    manual: manualActive,
    manualExpiresAt: manualActive && state.until ? new Date(state.until).toISOString() : null,
    requested,
  }
}

export function systemChars(system: unknown): number {
  if (!system) return 0
  if (typeof system === "string") return system.length
  let total = 0
  const arr = Array.isArray(system) ? system : null
  if (!arr) {
    const maybe = system as any
    if (typeof maybe.text === "string") return maybe.text.length
    return 0
  }
  for (const entry of arr) {
    if (typeof entry === "string") total += entry.length
    else if (entry && typeof entry === "object") {
      const e = entry as any
      if (typeof e.text === "string") total += e.text.length
      else if (typeof e.content === "string") total += e.content.length
    }
  }
  return total
}

function warningCard(chars: number, mode: TokenMode, cap: number): string {
  const tokens = estimateTokens(chars)
  return (
    `<token-manager> السياق المحقون ${chars} حرف (~${tokens} توكن تقديريًا) تجاوز حد ${mode} (${cap} حرف). ` +
    "لخّص أو أجّل الحقن غير الضروري. تحذير فقط — لم يُحذف أي بروتوكول.</token-manager>"
  )
}

// ---------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------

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
    if (!existsSync(BASE)) mkdirSync(BASE, { recursive: true })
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

function normaliseMode(v: unknown): TokenMode | null {
  const m = String(v ?? "").trim().toLowerCase()
  return (MODES as string[]).includes(m) ? (m as TokenMode) : null
}

// ---------------------------------------------------------------------------
// Plugin
// ---------------------------------------------------------------------------

export default Plugin.define({
  id: "token-manager",
  async setup(ctx: any) {
    const instanceId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    const registeredTools: string[] = []
    const commands = ["/token"]
    let toolCollision = false

    const prevStatus = readJson<Record<string, any>>(STATUS_PATH, {})
    const stats: TokenStats = {
      lastContextChars: 0,
      peakContextChars: 0,
      measuredTurns: 0,
      injectedTurns: 0,
      lastWhy: "لم يُقس بعد",
      lastMode: "auto",
      lastTokensEst: 0,
      totalSavedWarnings: 0,
      ...(prevStatus?.stats ?? {}),
    }

    function readState(): TokenState {
      const raw = readJson<Partial<TokenState>>(STATE_PATH, {})
      const requested = normaliseMode(raw.requested) ?? "auto"
      const manual = raw.manual === true && requested !== "auto"
      const until = typeof raw.until === "number" ? raw.until : null
      return { requested, manual, until }
    }

    function writeState(state: TokenState) {
      writeJson(STATE_PATH, state)
    }

    function currentResolution(text: string) {
      const state = readState()
      const now = Date.now()
      const res = resolveEffectiveMode(text, state, now)
      // Expired manual override falls back to auto lazily.
      if (state.manual && !res.manual) {
        writeState({ requested: "auto", manual: false, until: null })
      }
      return res
    }

    function statusSnapshot(extra: Record<string, unknown> = {}) {
      const state = readState()
      const res = resolveEffectiveMode("", state, Date.now())
      // For auto with no text, report the last resolved auto mode (small/medium).
      const mode: TokenMode = res.mode === "auto" ? "small" : res.mode
      const effective: TokenMode = res.requested === "auto" ? (stats.lastMode === "medium" ? "medium" : stats.lastMode === "small" ? "small" : mode) : res.mode
      const capChars = capForMode(effective)
      return {
        instanceId,
        loaded: true,
        location: ctx?.location?.directory ?? null,
        opencode: ctx?.app?.version ?? null,
        registeredTools,
        toolCollision,
        commands,
        modeRequested: state.manual && res.manual ? state.requested : "auto",
        mode: effective,
        manual: res.manual,
        manualExpiresAt: res.manualExpiresAt,
        capChars,
        warnAtChars: capChars,
        lastContextChars: stats.lastContextChars,
        peakContextChars: stats.peakContextChars,
        injectedTurns: stats.injectedTurns,
        measuredTurns: stats.measuredTurns,
        lastTokensEst: stats.lastTokensEst,
        lastWhy: stats.lastWhy,
        version: VERSION,
        updatedAt: new Date().toISOString(),
        ...extra,
      }
    }

    function persist(extra: Record<string, unknown> = {}) {
      writeJson(STATUS_PATH, { ...statusSnapshot(), stats, ...extra })
    }

    function describe(): string {
      const s = statusSnapshot()
      const tokensNow = estimateTokens(stats.lastContextChars)
      const capLine = s.capChars ? `${s.capChars} حرف (~${estimateTokens(s.capChars)} توكن)` : "بلا حد (قياس فقط)"
      const manualLine = s.manual ? ` يدوي حتى ${s.manualExpiresAt}` : " تلقائي"
      return [
        `token-manager v${VERSION} — mode=${s.mode} (${s.manual ? "manual" : "auto"}) · cap=${capLine}`,
        `آخر سياق محقون: ${stats.lastContextChars} حرف ≈ ${tokensNow} توكن (تقدير chars/4) · الذروة: ${stats.peakContextChars} · قياسات: ${stats.measuredTurns} · تحذيرات: ${stats.injectedTurns}`,
        `السبب: ${stats.lastWhy}`,
        `الأوضاع: off | small (${SMALL_CAP}) | medium (${MEDIUM_CAP}) | mega (بلا حد) | auto (محادثة→small، مهمة→medium)${manualLine}`,
      ].join("\n")
    }

    function setMode(input: unknown): string {
      const mode = normaliseMode(input)
      if (!mode) return `وضع غير معروف. المتاح: ${MODES.join(" | ")}`
      if (mode === "auto") {
        writeState({ requested: "auto", manual: false, until: null })
        persist()
        return "token-manager → auto: المحادثة تحدّد small والمهام تحدّد medium."
      }
      const until = Date.now() + MANUAL_MS
      writeState({ requested: mode, manual: true, until })
      stats.lastMode = mode === "off" || mode === "mega" ? mode : mode
      stats.lastWhy = `وضع يدوي: ${mode}`
      persist()
      return `token-manager → ${mode} يدويًا حتى ${new Date(until).toISOString()} (30 دقيقة) ثم يعود auto.${mode === "off" ? " التحذيرات موقوفة." : mode === "mega" ? " قياس فقط بلا تحذير." : ""}`
    }

    function measureText(text: string): string {
      const chars = String(text ?? "").length
      return `الطول: ${chars} حرف ≈ ${estimateTokens(chars)} توكن (تقدير chars/4 — ليس فاتورة).`
    }

    function resetStats(): string {
      stats.lastContextChars = 0
      stats.peakContextChars = 0
      stats.measuredTurns = 0
      stats.injectedTurns = 0
      stats.lastTokensEst = 0
      stats.lastMode = "auto"
      stats.lastWhy = "تمت إعادة الضبط"
      writeState({ requested: "auto", manual: false, until: null })
      persist()
      return "تم تصفير إحصاءات token-manager وإعادة الوضع إلى auto."
    }

    function handleTokenCommand(args: string): string {
      const raw = String(args ?? "").trim()
      const parts = raw.split(/\s+/).filter(Boolean)
      const sub = (parts[0] ?? "status").toLowerCase()
      if (sub === "status") return describe()
      if (sub === "measure") return measureText(raw.slice(parts[0].length).trim())
      if (sub === "reset") return resetStats()
      if (sub === "help") return "أوامر /token: status | auto | small | medium | mega | off | measure <text> | reset"
      if ((MODES as string[]).includes(sub)) return setMode(sub)
      return "أوامر /token: status | auto | small | medium | mega | off | measure <text> | reset"
    }

    // Per-session turn tracking
    const promptTextBySession = new Map<string, string>()
    const turnBySession = new Map<string, number>()
    const warnedTurnBySession = new Map<string, number>()

    // ---- Hook: prompt — remember the user text for auto classification, start new turn ----
    try {
      await ctx.session.hook("prompt", async (event: any) => {
        try {
          const sid = sessionIdOf(event)
          const text = eventText(event)
          if (text.trim().startsWith("/")) return
          promptTextBySession.set(sid, text)
          turnBySession.set(sid, (turnBySession.get(sid) ?? 0) + 1)
        } catch {}
      })
    } catch {}

    // ---- Hook: context — measure injected chars, warn once per turn if over cap ----
    try {
      await ctx.session.hook("context", async (event: any) => {
        try {
          const sid = sessionIdOf(event)
          const text = promptTextBySession.get(sid) ?? ""
          const res = currentResolution(text)
          const chars = systemChars(event?.system)
          stats.lastContextChars = chars
          stats.peakContextChars = Math.max(stats.peakContextChars, chars)
          stats.lastTokensEst = estimateTokens(chars)
          stats.measuredTurns++
          stats.lastMode = res.mode

          const cap = capForMode(res.mode)
          if (res.mode === "off") {
            stats.lastWhy = "الوضع off — لا تحذيرات"
          } else if (res.mode === "mega") {
            stats.lastWhy = "الوضع mega — قياس فقط بلا حد"
          } else if (chars <= cap) {
            stats.lastWhy = `داخل الحد (${chars} ≤ ${cap} حرف)`
          } else {
            const turn = turnBySession.get(sid) ?? 0
            if (warnedTurnBySession.get(sid) !== turn) {
              const pushed = pushSystem(event, warningCard(chars, res.mode, cap))
              if (pushed) {
                warnedTurnBySession.set(sid, turn)
                stats.injectedTurns++
                stats.lastWhy = `تجاوز حد ${res.mode}: ${chars} > ${cap} حرف — أُرسل تحذير واحد هذه الجولة`
              } else {
                stats.lastWhy = `تجاوز حد ${res.mode}: ${chars} > ${cap} حرف — تعذّر إلحاق التحذير`
              }
            } else {
              stats.lastWhy = `تجاوز حد ${res.mode}: ${chars} > ${cap} حرف — سبق التحذير هذه الجولة`
            }
          }
          persist({ lastMeasuredAt: new Date().toISOString() })
        } catch (e) {
          stats.lastWhy = `خطأ قياس: ${oneLine(e instanceof Error ? e.message : String(e), 120)}`
        }
      })
    } catch {}

    // ---- Tool: token_status ----
    try {
      let before: string[] = []
      try {
        before = ((await ctx.tool.list()) || []).map((t: any) => String(t?.id ?? t?.name ?? ""))
      } catch {}
      toolCollision = before.includes("token_status")
      if (!toolCollision) {
        await ctx.tool.transform((editor: any) => {
          editor.add({
            name: "token_status",
            description:
              "Token Manager: قياس حجم السياق المحقون فعليًا بالحروف وتقدير التوكنات (chars/4) — status (الحالة والوضع والحد والذروة)، " +
              "measure (تقدير نص)، mode (auto|small|medium|mega|off — اليدوي ينتهي بعد 30 دقيقة)، reset (تصفير الإحصاءات). " +
              "تحذير فقط: لا يحذف ولا يعدّل حقن أي بلاجن آخر.",
            input: {
              type: "object",
              properties: {
                action: { type: "string", enum: ["status", "measure", "mode", "reset"], description: "الإجراء (الافتراضي status)" },
                text: { type: "string", description: "نص للقياس (لـ measure)" },
                mode: { type: "string", enum: ["auto", "small", "medium", "mega", "off"], description: "الوضع (لـ mode)" },
              },
              additionalProperties: false,
            },
            options: { codemode: true },
            execute: async (input: any) => {
              try {
                const action = String(input?.action ?? "status")
                if (action === "status") return { content: describe() + "\n" + JSON.stringify(statusSnapshot(), null, 2).slice(0, 1500) }
                if (action === "measure") return { content: measureText(String(input?.text ?? "")) }
                if (action === "mode") return { content: setMode(input?.mode) }
                if (action === "reset") return { content: resetStats() }
                return { content: "إجراء غير معروف. استخدم: status | measure | mode | reset" }
              } catch (e) {
                return { content: `token_status error: ${oneLine(e instanceof Error ? e.message : String(e), 200)}` }
              }
            },
          })
        })
        registeredTools.push("token_status")
      }
    } catch {}

    // ---- Command: /token ----
    try {
      await ctx.command.transform((editor: any) => {
        editor.add({
          name: "token",
          description:
            "Token Manager — /token [status|auto|small|medium|mega|off|measure <text>|reset]: يقيس حجم السياق المحقون فعليًا ويحذّر عند تخطي الحد (تحذير فقط)",
          execute: async ({ sessionID, prompt, delivery }: any) => {
            try {
              const userText = String(prompt?.text ?? "").trim()
              const m = userText.match(/^\/token\s*([\s\S]*)$/i)
              const reply = handleTokenCommand(m?.[1] ?? "")
              await ctx.session.prompt({ ...prompt, sessionID, text: reply, delivery })
            } catch (e) {
              try {
                await ctx.session.prompt({
                  sessionID,
                  text: `token-manager error: ${oneLine(e instanceof Error ? e.message : String(e), 200)}`,
                  delivery,
                })
              } catch {}
            }
          },
        })
      })
    } catch {}

    persist({ startedAt: new Date().toISOString() })
    try {
      console.log(`[token-manager] v${VERSION} loaded (tool token_status, command /token, warn-only)`)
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

export const __token = {
  VERSION,
  MODES,
  MANUAL_MS,
  SMALL_CAP,
  MEDIUM_CAP,
  estimateTokens,
  capForMode,
  autoModeFor,
  resolveEffectiveMode,
  systemChars,
}
