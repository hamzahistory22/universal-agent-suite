/**
 * 3D Studio — plugin that activates on every 3D request.
 *
 * Composes two installed skills BY REFERENCE (no copies, no renames, R4-safe):
 *  - 3d-games-video    : chisel modeling workflow + games + video routing
 *  - awesome-3d-skills : 267-entry security-graded external 3D tool catalog
 *
 * Provides:
 *  - session "prompt" hook  -> auto-activation note when a 3D request appears
 *  - tool `studio_3d`       -> status | route | plan (router/planner only)
 *  - command `/3d`          -> shortcut to the same router
 *
 * The plugin never models, renders, or downloads anything itself: modeling
 * runs through the chisel_* MCP tools, external installs require explicit
 * user approval (R3), and every success claim needs real run evidence (R6).
 */
import { Plugin } from "@opencode/plugin"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const VERSION = "0.1.0"
const BASE = join(homedir(), ".config", "opencode", "self-improve")
const STATUS = join(BASE, ".3d-studio-status.json")
const SKILLS_DIR = join(homedir(), ".config", "opencode", "skills")
const BUNDLED = ["3d-games-video", "awesome-3d-skills"]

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
    writeFileSync(
      STATUS,
      JSON.stringify({ ...extra, version: VERSION, updatedAt: new Date().toISOString() }, null, 2),
      "utf8"
    )
  } catch {}
}

function bumpStatus(patch: Record<string, unknown>) {
  try {
    writeStatus({ ...readStatus(), ...patch })
  } catch {}
}

/** Core 3D signals — the hook fires only when one of these is present. */
const CORE_3D =
  /(\b3d\b|three[\s-]?d|chisel|\bglb\b|\bgltf\b|blender|godot|unreal|three\.?js|\bcad\b|\bstl\b|مجسم|مجسمات|نمادج|نموذج|نماذج|نمذجة|ثلاثي[\s-]?الأبعاد|csg)/i

type Route = {
  route: string
  label: string
  skills: string[]
  checklist: string[]
  notes: string[]
}

const ROUTES: Record<string, Route> = {
  model: {
    route: "model",
    label: "بناء مجسم 3D محلي عبر chisel (بدون GPU)",
    skills: ["3d-games-video", "chisel MCP (add_box/sphere/cylinder/cone, CSG, render, export)"],
    checklist: [
      "reset — مشهد فاضي لكل مهمة (session مستقل إن وجد أكثر من نموذج)",
      "أضف الأشكال الأولية: add_box / add_sphere / add_cylinder / add_cone",
      "اعرض/اقطع: union / subtract / intersect (التجويف عبر subtract مثل داخل الكوب)",
      "mirror للتناظر بدل بناء القطعتين يدويًا",
      "render بعد كل مرحلة — افحص الـ PNG الأربع زوايا قبل المتابعة",
      "export_model بصيغة glb أو obj إلى مجلد التصدير الذي يحدده المستخدم (أو CSG_OUTPUT_DIR إن ضبطه chisel MCP)",
      "سلّم: مسار الملف + وصف الشكل + صورة الـrender (R6: لا ادعاء بلا فحص)",
    ],
    notes: ["الأبعاد بالنسبة الواحدة لكل أجزاء الجسم نفسه", "الإخفاء هو العدو: كل زاوية ما تخفي نصف المجسم"],
  },
  external: {
    route: "external",
    label: "أداة 3D خارجية (Blender / CAD / محرك / توليد) — اختر من الكتالوج",
    skills: ["awesome-3d-skills", "3d-games-video"],
    checklist: [
      "حدّد المخرج المطلوب أولًا: .blend → mcp-for-blender · index.html → threejs-skills · .glb → threejs-game-skills · STL → OpenSCAD-MCP-Server · STEP → build123d-mcp",
      "اقرأ الدرجة الأمنية في الكتالوج: SAFE يُثبَّت · CAUTION يُراجع كوده · UNSAFE لا يُثبَّت أبدًا",
      "اسأل المستخدم قبل أي تحميل/تثبيت (R3) — متحمّلش من عندك",
      "بيئة الاختبار الأصلية Linux وبمفاتيح مدفوعة — تحقق من توافره على جهازك قبل الوعد",
    ],
    notes: ["الكتالوج مكمّل للمهارة 3d-games-video وليس بديلًا عنها"],
  },
  game: {
    route: "game",
    label: "لعبة 3D — كود ومحرك",
    skills: ["3d-games-video", "blocky-3d-story-video", "maven-3d-v2", "stickman-code"],
    checklist: [
      "لعبة بلوكية/قصصية بـThree.js → مهارة blocky-3d-story-video أو maven-3d-v2",
      "لعبة كود صريح (صفحة/ميني جيم) → stickman-code وأي مهارة لعب في الـRegistry",
      "أصول المجسمات: ابنِها بـchisel وصدّرها glb ثم استوردها داخل المحرك",
      "لأصول خارجية/محرك (Unity/Godot/Unreal) → awesome-3d-skills مع قواعد الأمان",
    ],
    notes: ["مجسمات chisel تُصدَّر glb وتُستعمل كأصول داخل اللعبة"],
  },
  video: {
    route: "video",
    label: "فيديو يتضمن أصولًا/مشاهد 3D",
    skills: ["3d-games-video", "blocky-3d-story-video", "anime-maker", "remocn-video"],
    checklist: [
      "خطوة 0 إلزامية: بحث ويب سريع عن أنماط الفيروسية الحالية + Trend Snapshot أو [UNVERIFIED]",
      "فيديو قصة 3D → blocky-3d-story-video (9 مراحل + مراجعة جودة) أو anime-maker",
      "ريلز/شورتس → remocn-video + مهارات المنصات (facebook/youtube-viral-seo-hook)",
      "المجسمات من chisel تُستعمل كأصول داخل المشاهد",
    ],
    notes: ["كل فيديو يُسلَّم بمسار ملف حقيقي + ما تم التحقق منه فعليًا"],
  },
}

function pickRoute(goal: string): Route {
  const g = String(goal || "")
  if (/(لعبة|العاب|ألعاب|game|unity|godot|unreal|محرك)/i.test(g)) return ROUTES.game
  if (/(فيديو|ريلز|شورت|reel|short|video|remotion|مونتاج)/i.test(g)) return ROUTES.video
  if (/(blender|cad|step|stl|طباعة|threejs|three\.js|توليد|generate)/i.test(g)) return ROUTES.external
  return ROUTES.model
}

function buildPlan(goal: string): string {
  const r = pickRoute(goal)
  const lines = [
    `3D Studio — المسار: ${r.label} [${r.route}]`,
    `الهدف: ${String(goal || "(غير محدد)").slice(0, 300)}`,
    "المهارات المرشحة:",
    ...r.skills.map((s) => `  - ${s}`),
    "Checklist:",
    ...r.checklist.map((c, i) => `  ${i + 1}. ${c}`),
    ...r.notes.map((n) => `  ملاحظة: ${n}`),
    "التالي: نفّذ خطوة بخطوة مع فحص بعد كل مرحلة (R6)، ولا تحمل أي أداة خارجية بدون إذن (R3).",
  ]
  return lines.join("\n")
}

function skillPresence() {
  return BUNDLED.map((n) => ({ name: n, present: existsSync(join(SKILLS_DIR, n, "SKILL.md")) }))
}

function hashText(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return String(h)
}

export default Plugin.define({
  id: "3d-studio",
  async setup(ctx: any) {
    const instanceId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    let registeredTool = false
    let toolCollision = false

    // ---- auto-activation: fire a short routing note on every 3D request ----
    const injected = new Map<string, { textHash: string; at: number }>()
    try {
      await ctx.session.hook("prompt", async (event: any) => {
        try {
          const sid = String(event?.sessionID ?? event?.session?.id ?? "")
          const text = typeof event?.prompt?.text === "string" ? event.prompt.text : ""
          if (!text.trim() || text.trim().startsWith("/")) return
          if (!CORE_3D.test(text)) return
          const h = hashText(text)
          const prev = injected.get(sid)
          if (prev && prev.textHash === h) return
          injected.set(sid, { textHash: h, at: Date.now() })
          event.system?.push?.({
            type: "text",
            text:
              "<3d-studio> طلب 3D — المهارتان المزمَلتان: `3d-games-video` (دورة chisel للنمذجة + الألعاب + الفيديو) " +
              "و`awesome-3d-skills` (كتالوج 267 أداة خارجية مصنفة أمنيًا). للنموذج المحلي ابدأ بـ chisel_* مباشرة؛ " +
              "لأداة خارجية (Blender/CAD/محرك) راجع الكتالوج واختر حسب ملف المخرج، ولا تحمّل شيء بدون إذن المستخدم (R3). " +
              "اختياري: أداة studio_3d أو أمر /3d لخطة جاهزة.",
          })
          bumpStatus({ lastPrompt: text.slice(0, 200), lastInjectedAt: new Date().toISOString() })
        } catch (e) {
          try {
            bumpStatus({ lastHookError: e instanceof Error ? e.message : String(e) })
          } catch {}
        }
      })
    } catch {}

    // ---- router tool ----
    try {
      let before: string[] = []
      try {
        before = ((await ctx.tool.list()) || []).map((t: any) => String(t?.id ?? t?.name ?? ""))
      } catch {}
      toolCollision = before.includes("studio_3d")
      if (!toolCollision) {
        await ctx.tool.transform((editor: any) => {
          editor.add({
            name: "studio_3d",
            description:
              "3D Studio: موجّه مهارات الـ3D — يربط الهدف بالمهارات المزمَلة `3d-games-video` (نمذجة chisel/ألعاب/فيديو) " +
              "و`awesome-3d-skills` (كتالوج الأدوات الخارجية المصنف أمنيًا) ويعيد مسارًا + checklist جاهزًا. مخطِّط فقط: " +
              "لا يبني ولا يصدّر ولا يحمّل شيئًا بنفسه.",
            input: {
              type: "object",
              properties: {
                action: {
                  type: "string",
                  enum: ["status", "route", "plan"],
                  description: "status=حالة البلاغ والمهارات · route=اختيار المسار والمهارات · plan=خطة تنفيذ كاملة بالخطوات",
                },
                goal: { type: "string", description: "وصف هدف الـ3D (مجسم/لعبة/فيديو/أداة خارجية)" },
              },
              additionalProperties: false,
            },
            options: { codemode: true },
            execute: async (input: any) => {
              try {
                const action = String(input?.action || "route")
                const goal = typeof input?.goal === "string" ? input.goal : ""
                if (action === "status") {
                  const st = readStatus()
                  const skills = skillPresence()
                  return {
                    content: [
                      `3D Studio v${VERSION} — ${st.loaded ? "محمَّل" : "لم يُسجَّل بعد"}${toolCollision ? " (تعارض أداة studio_3d)" : ""}`,
                      `المهارات: ${skills.map((s) => `${s.name}=${s.present ? "✅" : "❌"}`).join(" · ")}`,
                      `آخر تفعيل: ${st.lastInjectedAt || "—"} · آخر هدف: ${st.lastGoal || "—"}`,
                      "الأوامر: /3d أو /3d plan <هدف> · الأدوات: chisel_* للنمذجة",
                    ].join("\n"),
                  }
                }
                const r = pickRoute(goal)
                bumpStatus({ lastAction: action, lastGoal: goal.slice(0, 200), lastRoute: r.route })
                if (action === "route") {
                  return {
                    content: [
                      `3D Studio — المسار: ${r.label} [${r.route}]`,
                      `المهارات: ${r.skills.join(" · ")}`,
                      "Checklist:",
                      ...r.checklist.map((c, i) => `${i + 1}. ${c}`),
                    ].join("\n"),
                  }
                }
                return { content: buildPlan(goal) }
              } catch (e) {
                return { content: `خطأ في studio_3d: ${e instanceof Error ? e.message : String(e)}` }
              }
            },
          })
        })
        registeredTool = true
      }
    } catch (e) {
      try {
        console.error("[3d-studio] tool: " + (e instanceof Error ? e.message : String(e)))
      } catch {}
    }

    // ---- /3d command ----
    try {
      await ctx.command.transform((editor: any) => {
        editor.add({
          name: "3d",
          description:
            "3D Studio — /3d [plan|route|status] <هدف> : يعطي مسارًا ومهارات وchecklist جاهزًا لأي طلب 3D (chisel/ألعاب/فيديو/كتالوج)",
          execute: async ({ sessionID, prompt, delivery }: any) => {
            try {
              const userText = String(prompt?.text ?? "").trim()
              const m = userText.match(/^\/3d\s*([\s\S]*)$/i)
              const rest = (m?.[1] ?? "").trim()
              let reply: string
              if (!rest || rest === "status") {
                const skills = skillPresence()
                reply =
                  `3D Studio v${VERSION} — المسارات: model (chisel) · external (كتالوج) · game · video.\n` +
                  `المهارات: ${skills.map((s) => `${s.name}=${s.present ? "✅" : "❌"}`).join(" · ")}\n` +
                  "الاستخدام: /3d plan <هدف> أو /3d route <هدف>، أو الأداة studio_3d."
              } else {
                const isPlan = /^plan\b/i.test(rest)
                const goal = rest.replace(/^(plan|route|status)\s*/i, "").trim() || rest
                if (isPlan) {
                  reply = buildPlan(goal)
                } else {
                  const r = pickRoute(goal)
                  reply = [
                    `3D Studio — المسار: ${r.label} [${r.route}]`,
                    `المهارات: ${r.skills.join(" · ")}`,
                    "لخطة كاملة بالـchecklist: /3d plan <هدف>",
                  ].join("\n")
                }
              }
              await ctx.session.prompt({ ...prompt, sessionID, text: reply, delivery })
            } catch {}
          },
        })
      })
    } catch {}

    writeStatus({
      instanceId,
      loaded: true,
      location: ctx?.location?.directory ?? null,
      opencode: ctx?.app?.version ?? null,
      registeredTools: registeredTool ? ["studio_3d"] : [],
      toolCollision,
      commands: ["/3d"],
      bundledSkills: skillPresence(),
      routes: Object.keys(ROUTES),
      note: "router/planner only — composes 3d-games-video + awesome-3d-skills by reference (no copies, R4-safe)",
    })
    try {
      console.log(
        `[3d-studio] v${VERSION} loaded (tool studio_3d, command /3d, skills: ${BUNDLED.join(", ")})`
      )
    } catch {}

    return () => {
      try {
        const cur = readStatus()
        if (cur && cur.instanceId && cur.instanceId !== instanceId) return
        writeStatus({ ...cur, loaded: false, unloadedAt: new Date().toISOString() })
      } catch {}
    }
  },
})
