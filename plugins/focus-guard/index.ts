/**
 * Focus Guard — proprietary commercial OpenCode plugin.
 * Copyright (c) 2026 hamzahistory22. All rights reserved. See LICENSE in the repo.
 * Use beyond the 14-day trial requires a signed commercial license:
 * FG1.<payload>.<signature> in ~/.config/opencode/focus-guard.license
 * (or env FOCUS_GUARD_LICENSE_KEY). Redistribution/resale is prohibited.
 */
import { Plugin } from "@opencode/plugin"
import { createPublicKey, verify } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const VERSION = "1.0.0"
const BASE = join(homedir(), ".config", "opencode", "self-improve")
const STATUS = join(BASE, ".focus-guard-status.json")

const RETAIN_MS = 30 * 60 * 1000

// --- commercial licensing (Ed25519-signed tokens; private key stays with the seller) ---
const LICENSE_PRODUCT = "focus-guard"
const LICENSE_FILE = join(homedir(), ".config", "opencode", "focus-guard.license")
const TRIAL_MS = 14 * 24 * 60 * 60 * 1000
const LICENSE_PUBLIC_KEY_B64 = "MCowBQYDK2VwAyEAWSm3AFUGjC3aICTb99SAF4d0GS1DSisId24gZ3b8v7Y="

type Mode = "code" | "debug" | "content" | "analysis" | "chat"

const MODE_LABEL: Record<Mode, string> = {
  code: "تنفيذ كود",
  debug: "تصحيح خطأ",
  content: "محتوى/تغليف",
  analysis: "تحليل/بحث",
  chat: "محادثة",
}

// Ordered rules — checked top to bottom, first hit wins. Arabic + English keywords.
const RULES: { mode: Mode; re: RegExp; why: string }[] = [
  {
    mode: "debug",
    re: /debug|بچ|bug|crash|error|stack ?trace|ما يشتغل|ما اشتغل|لا يعمل|مش شغال|ينهار|يتعطل|فشل|خطأ|عطل|انهيار|exception|traceback/i,
    why: "debug keywords",
  },
  {
    mode: "code",
    re: /كود|code|نفّذ|نفذ|عدّل|عدل|أصلح|اصلح|ابنِ|ابني|أنشئ|انشئ|install|build|implement|refactor|بلاغن|plugin|سكربت|script|دالة|function|ملف|file|مشروع|project/i,
    why: "code keywords",
  },
  {
    mode: "content",
    re: /فيديو|ريلز|شورت|هوك|هوک|عنوان|ثمنيل|كابشن|يوتيوب|فيسبوك|تيك ?توك|youtube|facebook|tiktok|reel|shorts|script|سكربت فيديو|-hook|packaging|تغليف|محتوى|نشر|تصوير/i,
    why: "content keywords",
  },
  {
    mode: "analysis",
    re: /تحليل|قارن|مقارنة|لخّص|لخص|قيّم|قيم|اشرح|شرح|بحث|راجع|رأيك|لماذا|كيف يعمل|explain|analyze|compare|summarize|evaluate|review|research/i,
    why: "analysis keywords",
  },
]

type Sess = {
  mode: Mode
  why: string
  manual: boolean
  updatedAt: number
  injected: boolean
  ctxHooks: number
}

function classify(text: string): { mode: Mode; why: string } {
  const t = String(text ?? "")
  for (const r of RULES) {
    if (r.re.test(t)) return { mode: r.mode, why: r.why }
  }
  return { mode: "chat", why: "no keyword hit" }
}

function extractLastUserText(messages: any): string {
  if (!Array.isArray(messages)) return ""
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (!m || m.role !== "user") continue
    const c = m.content
    if (typeof c === "string" && c.trim()) return c
    if (Array.isArray(c)) {
      const parts: string[] = []
      for (const p of c) {
        if (typeof p?.text === "string") parts.push(p.text)
        else if (typeof p === "string") parts.push(p)
      }
      const joined = parts.join("\n").trim()
      if (joined) return joined
    }
    if (typeof m.text === "string" && m.text.trim()) return m.text
  }
  return ""
}

// Short arbitration card — mode-conditional OFF/DEFERRED lines. Deliberately tiny:
// this plugin must not become part of the dilution problem.
function cardFor(mode: Mode, manual: boolean): string {
  const offLine = (m: Mode): string | null => {
    switch (m) {
      case "code":
      case "debug":
        return "creator-studio OFF this turn (no Hook/Retention framing). selfhood voice OFF (no persona/opinion remarks). reward DEFERRED to the final step only."
      case "content":
        return "creator-studio ON (hook/packaging framing fits). veritas stays ON for numbers, dates and claims. selfhood voice limited. reward DEFERRED to the final step only."
      case "analysis":
        return "veritas STRONG this turn (verify before claims). creator-studio ON only if the topic is platforms/content. selfhood minimal. reward DEFERRED to the final step only."
      case "chat":
        return "creator-studio OFF. selfhood brief and natural (no persona performance). veritas light. reward DEFERRED to the final step only."
    }
  }
  return [
    `<focus-guard>`,
    `Active mode: ${mode.toUpperCase()}${manual ? " (manual /focus)" : " (auto)"}. If injected protocols conflict, priority is: 1) user's explicit instruction + safety 2) veritas (truth / verify before claims) 3) the task + its loaded skill 4) content framing ONLY when mode=content 5) selfhood voice ONLY when asked 6) reward/meta — silent until the final step.`,
    offLine(mode) ?? "",
    `self-evolve matched rules still apply. If the user explicitly requests content, persona, or reward now, that request OVERRIDES this card.`,
    `</focus-guard>`,
  ].join("\n")
}

function readStatus(): any {
  try {
    return existsSync(STATUS) ? JSON.parse(readFileSync(STATUS, "utf8")) : {}
  } catch {
    return {}
  }
}

function writeStatus(extra: Record<string, unknown>) {
  try {
    if (!existsSync(BASE)) mkdirSync(BASE, { recursive: true })
    // extra first, version/updatedAt last so a stale `version` in extra can never win.
    writeFileSync(STATUS, JSON.stringify({ ...extra, version: VERSION, updatedAt: new Date().toISOString() }, null, 2), "utf8")
  } catch {}
}

function bumpStatus(patch: Record<string, unknown>) {
  try {
    const cur = readStatus()
    writeStatus({ ...cur, ...patch })
  } catch {}
}

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

function logErr(where: string, e: unknown) {
  try {
    console.error(`[focus-guard] ${where}: ${msg(e)}`)
  } catch {}
}

type LicenseInfo = {
  state: string
  entitled: boolean
  customer: string | null
  expires: string | null
  licenseId: string | null
  trialStartedAt: string
  trialDaysLeft: number
}

function evalLicense(): LicenseInfo {
  const prev = readStatus()
  const startedAt =
    typeof prev?.trialStartedAt === "string" && prev.trialStartedAt ? prev.trialStartedAt : new Date().toISOString()
  const startMs = Date.parse(startedAt)
  const trialEnd = Number.isFinite(startMs) ? startMs + TRIAL_MS : Date.now() + TRIAL_MS
  const daysLeft = Math.max(0, Math.ceil((trialEnd - Date.now()) / 86400000))
  const withinTrial = Date.now() < trialEnd
  let token = String(process.env.FOCUS_GUARD_LICENSE_KEY ?? "").trim()
  if (!token) {
    try {
      token = existsSync(LICENSE_FILE) ? readFileSync(LICENSE_FILE, "utf8").trim() : ""
    } catch {}
  }
  let invalidKey = false
  if (token) {
    try {
      const parts = token.split(".")
      if (parts.length !== 3 || parts[0] !== "FG1") throw new Error("bad format")
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"))
      const pub = createPublicKey({ key: Buffer.from(LICENSE_PUBLIC_KEY_B64, "base64"), format: "der", type: "spki" })
      const okSig = verify(null, Buffer.from(`FG1.${parts[1]}`, "utf8"), pub, Buffer.from(parts[2], "base64url"))
      if (!okSig || payload?.product !== LICENSE_PRODUCT) throw new Error("bad signature/product")
      const exp = payload?.expires ?? null
      if (exp && Date.parse(exp) <= Date.now()) {
        return {
          state: "expired",
          entitled: withinTrial,
          customer: String(payload?.customer ?? ""),
          expires: String(exp),
          licenseId: String(payload?.licenseId ?? ""),
          trialStartedAt: startedAt,
          trialDaysLeft: daysLeft,
        }
      }
      return {
        state: "licensed",
        entitled: true,
        customer: String(payload?.customer ?? ""),
        expires: exp ? String(exp) : null,
        licenseId: String(payload?.licenseId ?? ""),
        trialStartedAt: startedAt,
        trialDaysLeft: daysLeft,
      }
    } catch {
      invalidKey = true
    }
  }
  return {
    state: invalidKey ? (withinTrial ? "invalid-key (trial)" : "invalid-key") : withinTrial ? "trial" : "expired",
    entitled: withinTrial,
    customer: null,
    expires: null,
    licenseId: null,
    trialStartedAt: startedAt,
    trialDaysLeft: daysLeft,
  }
}

export default Plugin.define({
  id: "focus-guard",
  async setup(ctx: any) {
    const instanceId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    const sessions = new Map<string, Sess>()
    let registeredTool = false
    let toolCollision = false
    let contextHooks = 0
    let injectedTurns = 0

    const applyText = (sid: string, text: string) => {
      const now = Date.now()
      const prev = sessions.get(sid)
      if (prev?.manual) {
        prev.injected = false
        prev.updatedAt = now
        return prev
      }
      const c = classify(text)
      let mode = c.mode
      let why = c.why
      // Follow-up retention: a bare "تمام كمّل" keeps the previous mode inside the window.
      if (mode === "chat" && prev && prev.mode !== "chat" && now - prev.updatedAt < RETAIN_MS) {
        mode = prev.mode
        why = "retained previous mode (follow-up)"
      }
      const s: Sess = { mode, why, manual: false, updatedAt: now, injected: false, ctxHooks: prev?.ctxHooks ?? 0 }
      sessions.set(sid, s)
      bumpStatus({ lastMode: mode, lastWhy: why, lastSid: sid, lastTextAt: new Date(now).toISOString() })
      return s
    }

    // --- prompt hook: classify every user turn (creator-studio pattern) ---
    try {
      await ctx.session.hook("prompt", async (event: any) => {
        try {
          const sid = String(event?.sessionID ?? event?.session?.id ?? "")
          const text = String(event?.prompt?.text ?? "")
          if (!sid || !text || text.startsWith("/")) return
          applyText(sid, text)
        } catch (e) {
          logErr("prompt hook", e)
        }
      })
    } catch (e) {
      logErr("hook prompt register", e)
    }

    // --- context hook: inject the arbitration card once per user turn ---
    try {
      await ctx.session.hook("context", async (event: any) => {
        try {
          contextHooks++
          const sid = String(event?.sessionID ?? event?.session?.id ?? "")
          let s = sid ? sessions.get(sid) : undefined
          if (!s) {
            const text = extractLastUserText(event?.messages)
            if (sid && text) s = applyText(sid, text)
          }
          if (!s || s.injected) return
          const licNow = evalLicense()
          if (!licNow.entitled) return
          const sysLen = Array.isArray(event?.system) ? event.system.length : -1
          const card = cardFor(s.mode, s.manual)
          if (Array.isArray(event?.system)) {
            event.system.push({ type: "text", text: card })
          }
          s.injected = true
          s.ctxHooks++
          injectedTurns++
          bumpStatus({
            lastMode: s.mode,
            lastWhy: s.why,
            manual: s.manual,
            systemEntriesAtEntry: sysLen,
            lastContextChars: card.length,
            contextHooks,
            injectedTurns,
            lastInjectAt: new Date().toISOString(),
            licenseState: licNow.state,
            licenseEntitled: licNow.entitled,
            licenseCustomer: licNow.customer,
            licenseExpires: licNow.expires,
            trialStartedAt: licNow.trialStartedAt,
            trialDaysLeft: licNow.trialDaysLeft,
          })
        } catch (e) {
          logErr("context hook", e)
        }
      })
    } catch (e) {
      logErr("hook context register", e)
    }

    // --- read-only tool: classification test harness + status snapshot ---
    try {
      let before: string[] = []
      try {
        before = ((await ctx.tool.list()) || []).map((t: any) => String(t?.id ?? t?.name ?? ""))
      } catch {}
      toolCollision = before.includes("focus_guard_status")
      await ctx.tool.transform((editor: any) => {
        editor.add({
          name: "focus_guard_status",
          description:
            "Focus Guard: سياق/تصنيف وضع المهمة الحالي (code/debug/content/analysis/chat) + لقطة حالة الحارس. مرّر text لاختبار تصنيف جملة، أو اتركه فارغًا لقراءة الحالة. للقراءة فقط — لا يغيّر الوضع (التجاوز اليدوي بأمر /focus).",
          input: {
            type: "object",
            properties: {
              text: { type: "string", description: "جملة لاختبار تصنيفها (اختياري)" },
            },
            additionalProperties: false,
          },
          options: { codemode: true },
          execute: async (input: any) => {
            try {
              const st = readStatus()
              const out: any = {
                loaded: st?.loaded ?? null,
                lastMode: st?.lastMode ?? null,
                lastWhy: st?.lastWhy ?? null,
                manual: st?.manual ?? null,
                systemEntriesAtEntry: st?.systemEntriesAtEntry ?? null,
                lastContextChars: st?.lastContextChars ?? null,
                contextHooks: contextHooks,
                injectedTurns,
                licenseState: st?.licenseState ?? null,
                licenseEntitled: st?.licenseEntitled ?? null,
                licenseCustomer: st?.licenseCustomer ?? null,
                licenseExpires: st?.licenseExpires ?? null,
                trialDaysLeft: st?.trialDaysLeft ?? null,
                sessions: [...sessions.entries()].map(([sid, s]) => ({
                  sid: sid.slice(0, 24),
                  mode: s.mode,
                  why: s.why,
                  manual: s.manual,
                  injected: s.injected,
                })),
              }
              const t = String(input?.text ?? "")
              if (t.trim()) out.classification = classify(t)
              return { content: JSON.stringify(out, null, 2) }
            } catch (e) {
              logErr("tool execute", e)
              return { content: `تعذّر قراءة حالة Focus Guard: ${msg(e)}` }
            }
          },
        })
      })
      registeredTool = true
    } catch (e) {
      logErr("tool.transform", e)
      bumpStatus({ lastError: msg(e) })
    }

    // --- command /focus [<mode>|auto] ---
    try {
      await ctx.command.transform((editor: any) => {
        editor.add({
          name: "focus",
          description: "Focus Guard — /focus [code|debug|content|analysis|chat|auto] لتثبيت وضع المهمة في هذه الجلسة أو إرجاع التصنيف التلقائي",
          execute: async ({ sessionID, prompt, delivery }: any) => {
            try {
              const sid = String(sessionID ?? "")
              const raw = String(prompt?.text ?? "")
              const arg = raw.replace(/^\/focus\s*/i, "").trim().toLowerCase()
              const valid: Mode[] = ["code", "debug", "content", "analysis", "chat"]
              const licCmd = evalLicense()
              if (!licCmd.entitled) {
                const licText = `أكد للمستخدم (بسطر واحد قصير) أن Focus Guard يحتاج تفعيلًا: انتهت التجربة (${licCmd.state}). قل له يضع مفتاح الترخيص في الملف focus-guard.license داخل مجلد .config/opencode ثم يعيد تشغيل OpenCode.`
                await ctx.session.prompt({ ...prompt, sessionID, text: licText, delivery })
                return
              }
              let note = ""
              if (sid && arg === "auto") {
                const prev = sessions.get(sid)
                sessions.set(sid, {
                  mode: prev?.mode ?? "chat",
                  why: "manual cleared (/focus auto)",
                  manual: false,
                  updatedAt: Date.now(),
                  injected: false,
                  ctxHooks: prev?.ctxHooks ?? 0,
                })
                bumpStatus({ lastMode: sessions.get(sid)?.mode ?? null, manual: false, lastWhy: "manual cleared (/focus auto)" })
                note = "رجع التصنيف التلقائي (auto). رسالتك القادمة ستُصنّف من جديد."
              } else if (sid && (valid as string[]).includes(arg)) {
                const prev = sessions.get(sid)
                sessions.set(sid, { mode: arg as Mode, why: "manual /focus", manual: true, updatedAt: Date.now(), injected: false, ctxHooks: prev?.ctxHooks ?? 0 })
                bumpStatus({ lastMode: arg, manual: true, lastWhy: "manual /focus", lastSid: sid })
                note = `ثُبّت وضع الجلسة يدويًا: ${arg} — بطاقة الحَكَم ستعلن هذا الوضع حتى تغيّره بـ/focus auto.`
              } else {
                note = "الاستخدام: ‎/focus code‎ أو ‎/focus debug‎ أو ‎/focus content‎ أو ‎/focus analysis‎ أو ‎/focus chat‎ أو ‎/focus auto‎"
              }
              const text = `أكد للمستخدم (بسطر واحد قصير) نتيجة أمر Focus Guard التالية حرفيًا بدون إضافة: ${note}`
              await ctx.session.prompt({ ...prompt, sessionID, text, delivery })
            } catch (e) {
              logErr("command /focus", e)
            }
          },
        })
      })
    } catch (e) {
      logErr("command.transform", e)
    }

    try {
      const prev = readStatus()
      const lic = evalLicense()
      writeStatus({
        ...prev,
        instanceId,
        loaded: true,
        registeredTools: registeredTool ? ["focus_guard_status"] : [],
        toolCollision,
        commands: ["/focus"],
        modes: ["code", "debug", "content", "analysis", "chat"],
        contextHooks: Number(prev?.contextHooks || 0),
        injectedTurns: Number(prev?.injectedTurns || 0),
        lastMode: prev?.lastMode ?? null,
        mutateEnabled: false,
        mutateNote: "disabled in v1.0.0 — array mutation requires a live order/shared-array probe first",
        licenseState: lic.state,
        licenseEntitled: lic.entitled,
        licenseCustomer: lic.customer,
        licenseExpires: lic.expires,
        licenseId: lic.licenseId,
        trialStartedAt: lic.trialStartedAt,
        trialDaysLeft: lic.trialDaysLeft,
      })
      console.log(`[focus-guard] v${VERSION} loaded (tool focus_guard_status, command /focus, once-per-turn arbitration card, license=${lic.state})`)
    } catch (e) {
      logErr("setup status", e)
    }

    return () => {
      try {
        const cur = readStatus()
        // instanceId guard: an old instance must never overwrite a newer load with loaded:false
        if (cur && cur.instanceId && cur.instanceId !== instanceId) return
        writeStatus({ ...cur, loaded: false, unloadedAt: new Date().toISOString() })
      } catch {}
    }
  },
})



