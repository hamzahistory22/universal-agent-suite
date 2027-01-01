/**
 * Skill Manager — Probact Suite (Beta).
 * Read-only skill discovery: scans the Skill Finder registry and local skill
 * roots, then RECOMMENDS the best-fit installed skill for a query with the
 * matched terms as reasons. It NEVER downloads, executes, or writes skills.
 * When nothing fits, it returns a PROPOSAL (missing capability + suggested
 * search terms + safety checklist + allowed sources) that requires the
 * user's explicit approval before any download happens manually.
 * No model calls — deterministic keyword matching only.
 */
import { Plugin } from "@opencode/plugin"
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const VERSION = "0.11.0-beta"
const BASE = join(homedir(), ".config", "opencode", "self-improve")
const STATUS = join(BASE, ".skill-manager-status.json")
const INDEX_FILE = join(homedir(), ".claude", "skills", "skill-orchestrator", "SKILL_INDEX.md")
const ROOTS = [
  join(homedir(), ".config", "opencode", "skills"),
  join(homedir(), ".claude", "skills"),
]
const SUGGEST_THRESHOLD = 2

type SkillEntry = { name: string; description: string; source: string }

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
    writeFileSync(STATUS, JSON.stringify({ ...extra, version: VERSION, updatedAt: new Date().toISOString() }, null, 2), "utf8")
  } catch {}
}

function bumpStatus(patch: Record<string, unknown>) {
  try {
    writeStatus({ ...readStatus(), ...patch })
  } catch {}
}

function cleanYamlValue(v: string): string {
  let s = String(v || "").trim()
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) s = s.slice(1, -1)
  return s.trim()
}

function parseFrontmatter(text: string): { name: string; description: string } | null {
  try {
    const m = String(text || "").match(/^---\r?\n([\s\S]*?)\r?\n---/)
    if (!m) return null
    let name = ""
    let description = ""
    for (const line of m[1].split(/\r?\n/)) {
      const nm = line.match(/^name:\s*(.+)$/)
      if (nm && !name) name = cleanYamlValue(nm[1])
      const dm = line.match(/^description:\s*(.+)$/)
      if (dm && !description) description = cleanYamlValue(dm[1])
    }
    if (!name) return null
    return { name, description }
  } catch {
    return null
  }
}

const STOP = new Set([
  "the", "and", "for", "with", "this", "that", "from", "into", "your", "you", "are", "can", "all", "any",
  "في", "من", "إلى", "على", "أن", "إن", "ما", "لا", "هو", "هي", "مع", "عن", "بعد", "قبل", "لدى", "لدي", "هذا", "هذه", "ذلك",
])

function tokenizeQuery(q: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const pushTok = (t: string) => {
    if (t.length >= 2 && !STOP.has(t) && !seen.has(t)) {
      seen.add(t)
      out.push(t)
    }
  }
  for (const raw of String(q || "").toLowerCase().split(/[^\p{L}\p{N}_-]+/u)) {
    const t = raw.trim()
    pushTok(t)
    // Arabic attached articles/prepositions: "لهوك" -> "هوك", "الفيديو" -> "فيديو"
    if (t.startsWith("ال") && t.length > 4) pushTok(t.slice(2))
    else if (t.startsWith("ل") && t.length > 3) pushTok(t.slice(1))
  }
  return out
}

function scoreEntry(e: SkillEntry, terms: string[]): { score: number; matched: string[] } {
  const nameL = (e.name || "").toLowerCase()
  const descL = (e.description || "").toLowerCase()
  const matched: string[] = []
  let score = 0
  for (const t of terms) {
    let hit = 0
    if (nameL === t) hit += 4
    else if (nameL.includes(t)) hit += 3
    const nameParts = nameL.split(/[^a-z0-9]+/).filter(Boolean)
    if (nameParts.includes(t)) hit += 1
    if (descL.includes(t)) hit += 2
    if (hit > 0) {
      score += hit
      matched.push(t)
    }
  }
  return { score, matched }
}

function recommend(query: string, entries: SkillEntry[], limit = 5): { name: string; score: number; matched: string[]; source: string; description: string }[] {
  const terms = tokenizeQuery(query)
  const scored: { name: string; score: number; matched: string[]; source: string; description: string }[] = []
  for (const e of entries) {
    const s = scoreEntry(e, terms)
    if (s.score > 0) scored.push({ name: e.name, score: s.score, matched: s.matched, source: e.source, description: e.description })
  }
  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
  return scored.slice(0, limit)
}

function parseIndexMd(text: string): SkillEntry[] {
  const out: SkillEntry[] = []
  const seen = new Set<string>()
  for (const line of String(text || "").split(/\r?\n/)) {
    const cells = line.split("|").map((c) => c.trim().replace(/`/g, ""))
    if (cells.length < 3) continue
    const nameCell = cells.find((c) => /^[a-z0-9][a-z0-9-]{1,63}$/.test(c))
    if (!nameCell || seen.has(nameCell)) continue
    const descCell = cells.filter((c) => c !== nameCell && c.length > 12 && !/^\d+$/.test(c)).sort((a, b) => b.length - a.length)[0] || ""
    seen.add(nameCell)
    out.push({ name: nameCell, description: descCell, source: "SKILL_INDEX.md" })
  }
  return out
}

function scanSkills(): { entries: SkillEntry[]; skillCount: number; registry: Record<string, unknown> } {
  const entries: SkillEntry[] = []
  const seen = new Set<string>()
  const push = (e: SkillEntry) => {
    if (e.name && !seen.has(e.name)) {
      seen.add(e.name)
      entries.push(e)
    }
  }
  let indexFound = false
  try {
    if (existsSync(INDEX_FILE)) {
      indexFound = true
      for (const e of parseIndexMd(readFileSync(INDEX_FILE, "utf8"))) push(e)
    }
  } catch {}
  const rootsScanned: string[] = []
  for (const root of ROOTS) {
    try {
      if (!existsSync(root)) continue
      rootsScanned.push(root)
      for (const dir of readdirSync(root, { withFileTypes: true })) {
        if (!dir.isDirectory()) continue
        const skillFile = join(root, dir.name, "SKILL.md")
        try {
          if (!existsSync(skillFile)) continue
          const fm = parseFrontmatter(readFileSync(skillFile, "utf8").slice(0, 4000))
          if (fm) push({ name: fm.name, description: fm.description, source: join(root, dir.name) })
        } catch {}
      }
    } catch {}
  }
  return { entries, skillCount: entries.length, registry: { indexFound, indexFile: INDEX_FILE, rootsScanned, skillCount: entries.length } }
}

function buildProposal(query: string): { capability: string; searchTerms: string[]; safetyChecklist: string[]; allowedSources: string[]; approvalText: string } {
  const terms = tokenizeQuery(query)
  return {
    capability: String(query || "").trim(),
    searchTerms: terms.slice(0, 6),
    safetyChecklist: [
      "اقرأ SKILL.md كاملة قبل أي تثبيت؛ تحقق أن frontmatter صالح (name + description) وأن الاسم فريد وغير مكرر في الـRegistry.",
      "افحص المصدر والرخصة والأذونات التي تطلبها المهارة؛ سجّل بصمة sha256 للملفات قبل التثبيت.",
      "ممنوع تعديل/حذف أي SKILL.md أصلية — التثبيت يكون في مجلد جديد فقط بالمكان الصحيح (الافتراضي ~/.config/opencode/skills/<name>/).",
      "بعد التثبيت اليدوي: شغّل train_skills.py وحدّث الذاكرة، ثم تحقق من التحميل الفعلي (loaded:true).",
    ],
    allowedSources: [
      "مستودعات GitHub العامة لمهارات OpenCode/Claude معروفة المصدر",
      "المهارات المثبتة أصلًا في هذا الجهاز (لا حاجة لتنزيل)",
    ],
    approvalText: "للموافقة الصريحة اكتب: «حمّلها» (+ اسم المهارة والمصدر) — لن يتم أي تنزيل قبل موافقتك، وهذا الأداة لا تنزّل ولا تنفّذ شيئًا بنفسها.",
  }
}

function envNote(): string {
  return "بيئة التكيّف: على OpenCode هذه الإضافة أصلية. على Claude Code استخدم النماذج التي يأمر بها المستخدم (مثل Sonnet/Opus) مع تقسيم المهام حسب قدرة كل نموذج؛ وعوامل أخرى (Codex/Antigravity) تثبّت الحزمة على OpenCode عبر INSTALL_FOR_AGENT.md — لا دعم native مُدّعى."
}

export default Plugin.define({
  id: "skill-manager",
  async setup(ctx: any) {
    const instanceId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    let registeredTool = false
    let toolCollision = false
    const injected = new Map<string, { textHash: number; at: number }>()

    function hashText(s: string): number {
      let h = 0
      for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
      return h
    }

    function doRecommend(query: string) {
      const { entries, registry } = scanSkills()
      const recs = recommend(query, entries)
      const topScore = recs.length ? recs[0].score : 0
      const proposal = topScore < SUGGEST_THRESHOLD ? buildProposal(query) : null
      return { recs, registry, proposal, skillCount: entries.length }
    }

    function resultText(query: string, r: ReturnType<typeof doRecommend>): string {
      const lines: string[] = []
      lines.push(`Skill Manager — نتائج البحث عن: «${String(query || "").trim()}» (${r.skillCount} مهارة معروفة)`)
      if (r.recs.length) {
        lines.push("أنسب المهارات المثبتة (مرتبة):")
        r.recs.forEach((x, i) => {
          lines.push(`${i + 1}. ${x.name} — تطابق: ${x.matched.join(", ")} (score ${x.score}) — ${clipDesc(x.description)} [${x.source}]`)
        })
      } else {
        lines.push("لا توجد مهارة مثبتة مطابقة.")
      }
      if (r.proposal) {
        lines.push("", "لا يوجد تطابق كافٍ — مقترح (يحتاج موافقتك الصريحة قبل أي تنزيل):")
        lines.push(`- القدرة الناقصة المحتملة: ${r.proposal.capability}`)
        lines.push(`- عبارات بحث مقترحة: ${r.proposal.searchTerms.join(", ") || "—"}`)
        lines.push("- قائمة أمان المصدر:", ...r.proposal.safetyChecklist.map((s) => `  • ${s}`))
        lines.push(`- ${r.proposal.approvalText}`)
      }
      lines.push("", envNote())
      return lines.join("\n")
    }

    function clipDesc(s: string): string {
      const t = String(s || "").replace(/\s+/g, " ").trim()
      return t.length > 160 ? t.slice(0, 160) + "…" : t
    }

    try {
      await ctx.session.hook("prompt", async (event: any) => {
        try {
          const sid = String(event?.sessionID ?? event?.session?.id ?? "")
          const text = typeof event?.prompt?.text === "string" ? event.prompt.text : ""
          if (!text.trim() || text.trim().startsWith("/")) return
          const r = doRecommend(text)
          bumpStatus({
            lastQuery: text.slice(0, 200),
            recommended: r.recs.map((x) => x.name),
            proposedMissing: r.proposal ? r.proposal.capability : null,
            registry: r.registry,
            note: "read-only: never downloads, executes, or writes skills",
          })
          const top = r.recs[0]
          if (top && top.score >= SUGGEST_THRESHOLD + 2) {
            const h = hashText(text)
            const prev = injected.get(sid)
            if (!prev || prev.textHash !== h) {
              injected.set(sid, { textHash: h, at: Date.now() })
              event.system?.push?.({ type: "text", text: `<skill-manager> مهارة مثبتة مناسبة لهذه المهمة: ${top.name} (تطابق: ${top.matched.join(", ")}). حمّلها بأداة skill أو اسألني قبل أي شيء آخر. التفاصيل: /skills` })
            }
          }
        } catch (e) {
          try { bumpStatus({ lastError: e instanceof Error ? e.message : String(e) }) } catch {}
        }
      })
    } catch {}

    try {
      let before: string[] = []
      try {
        before = ((await ctx.tool.list()) || []).map((t: any) => String(t?.id ?? t?.name ?? ""))
      } catch {}
      toolCollision = before.includes("skill_manager")
      if (!toolCollision) {
        await ctx.tool.transform((editor: any) => {
          editor.add({
            name: "skill_manager",
            description:
              "Skill Manager (Probact Beta): يوصي بأفضل مهارة مثبتة من Skill Finder Registry وسجل المهارات المحلي لمهمة/استفسار معطى، مع أسباب التطابق. للقراءة فقط — لا ينزّل ولا ينفّذ ولا يكتب أي مهارة. إذا لم يوجد تطابق كافٍ يرجع مقترح مهارة ناقصة مع قائمة أمان ونص موافقة صريحة (propose-before-download).",
            input: {
              type: "object",
              properties: {
                action: { type: "string", enum: ["status", "recommend", "propose"], description: "status=حالة الأداة والـRegistry · recommend=أفضل المهارات المثبتة · propose=مقترح مهارة ناقصة إن لم يوجد تطابق" },
                query: { type: "string", description: "وصف المهمة/الطلب للبحث عن مهارة مناسبة" },
              },
              additionalProperties: false,
            },
            options: { codemode: true },
            execute: async (input: any) => {
              try {
                const action = String(input?.action || "recommend")
                const query = String(input?.query || "")
                if (action === "status" || !query.trim()) {
                  const { registry, skillCount } = scanSkills()
                  const st = readStatus()
                  return {
                    content: JSON.stringify({
                      loaded: true,
                      version: VERSION,
                      registry,
                      skillCount,
                      lastQuery: st?.lastQuery ?? null,
                      recommended: st?.recommended ?? [],
                      proposedMissing: st?.proposedMissing ?? null,
                      note: "read-only discovery; never downloads/executes/writes skills. Propose-before-download requires explicit user approval.",
                    }),
                  }
                }
                const r = doRecommend(query)
                const text = resultText(query, r)
                bumpStatus({ lastQuery: query.slice(0, 200), recommended: r.recs.map((x) => x.name), proposedMissing: r.proposal ? r.proposal.capability : null, registry: r.registry })
                return { content: text }
              } catch (e) {
                return { content: `تعذّر تشغيل Skill Manager: ${e instanceof Error ? e.message : String(e)}` }
              }
            },
          })
        })
        registeredTool = true
      }
    } catch (e) {
      try { console.error("[skill-manager] tool: " + (e instanceof Error ? e.message : String(e))) } catch {}
    }

    try {
      await ctx.command.transform((editor: any) => {
        editor.add({
          name: "skills",
          description: "Skill Manager — /skills <وصف المهمة> (يوصي بأنسب مهارة مثبتة؛ وبلا وسيط يعرض حالة الـRegistry)",
          execute: async ({ sessionID, prompt, delivery }: any) => {
            try {
              const userText = String(prompt?.text ?? "").trim()
              const m = userText.match(/^\/skills\s*([\s\S]*)$/i)
              const query = (m?.[1] ?? "").trim()
              let reply: string
              if (!query) {
                const { registry, skillCount } = scanSkills()
                reply = `حالة Skill Manager — مهارة معروفة: ${skillCount} · فهرس Skill Finder: ${registry.indexFound ? "موجود" : "غير موجود"} · الجذور الممسوحة: ${(registry.rootsScanned as string[]).join("، ") || "—"}. للبحث: /skills <وصف المهمة>.`
              } else {
                const r = doRecommend(query)
                reply = resultText(query, r)
              }
              await ctx.session.prompt({ ...prompt, sessionID, text: `أعرض الرد التالي للمستخدم كما هو (بلا إضافة):\n${reply}`, delivery })
            } catch {}
          },
        })
      })
    } catch {}

    try {
      const { registry, skillCount } = scanSkills()
      writeStatus({
        instanceId,
        loaded: true,
        location: ctx?.location?.directory ?? null,
        opencode: ctx?.app?.version ?? null,
        registeredTools: registeredTool ? ["skill_manager"] : [],
        toolCollision,
        commands: ["/skills"],
        registry,
        skillCount,
        lastQuery: null,
        recommended: [],
        proposedMissing: null,
        note: "read-only: never downloads, executes, or writes skills; propose-before-download",
      })
    } catch {}
    try { console.log(`[skill-manager] v${VERSION} loaded (tool skill_manager, command /skills, read-only propose-before-download)`) } catch {}

    return () => {
      try {
        const cur = readStatus()
        if (cur && cur.instanceId && cur.instanceId !== instanceId) return
        writeStatus({ ...cur, loaded: false, unloadedAt: new Date().toISOString() })
      } catch {}
    }
  },
})
