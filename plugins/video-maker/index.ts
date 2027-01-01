/**
 * Shadow Video Maker — Probact Suite (Beta). Display name: Shadow (شادو).
 * Style router + planner for video work: maps a goal/platform/style to the
 * right installed skills and an execution checklist. It plans and routes
 * only — it never renders, generates media, or runs FFmpeg/Remotion itself;
 * rendering happens through the routed skills/pipelines, and any success
 * claim requires real run evidence. Display aliases only: any original
 * skill whose name contains "maven" is shown as "Shadow …"; originals are
 * never renamed, edited, or deleted.
 */
import { Plugin } from "@opencode/plugin"
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { delimiter, join } from "node:path"

const VERSION = "0.11.0-beta"
const BASE = join(homedir(), ".config", "opencode", "self-improve")
const STATUS = join(BASE, ".video-maker-status.json")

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

const DISPLAY_ALIASES: Record<string, string> = {
  "maven-reels-skill-creator": "Shadow Reels",
}

function displayAlias(name: string): string {
  if (DISPLAY_ALIASES[name]) return DISPLAY_ALIASES[name]
  if (/maven/i.test(name)) return "Shadow" + name.replace(/maven/gi, "").replace(/^[-_\s]+/, " - ")
  return name
}

type Route = {
  route: string
  label: string
  skills: string[]
  checklist: string[]
  notes: string[]
}

const ROUTES: Record<string, Route> = {
  blocky3d: {
    route: "blocky3d",
    label: "Blocky 3D story short (مجسمات 3D)",
    skills: ["blocky-3d-story-video"],
    checklist: [
      "عناوين/مرشحو قصص → سكريبت حسب hook قواعد المنصة",
      "تعليق صوتي (VO) بالأسلوب المطلوب + ترجمة كلمة-كلمة",
      "Character sheets + beat table + storyboard ثم رندر",
      "مراجعة جودة مسجلة الدرجات قبل أي ادعاء نجاح (qa/align)",
    ],
    notes: ["الرندر عبر خط أنابيب المهارة (Three.js/Remotion) — هذه الإضافة تخطط وتوجّه فقط."],
  },
  cartoon2d3d: {
    route: "cartoon2d3d",
    label: "Cartoon 2D-in-3D (كرتون ثنائي داخل عالم ثلاثي)",
    skills: ["anime-maker"],
    checklist: [
      "قصة قصيرة ~55-70 ثانية عمودي + راوٍ صوتي + موسيقى مسيرة",
      "شخصيات كرتون مسطحة داخل عالم 3D ملون بخطوط حبر + عمق ميداني",
      "كاميرات منزلقة ومؤثرات صوتية مركّبة (SFX)",
      "تصدير ومعاينة إطارات مفتاحية قبل النشر",
    ],
    notes: ["مهارة anime-maker (cartoon-3d-short) هي المنفّذ؛ القرار بالمسار هنا."],
  },
  remotion: {
    route: "remotion",
    label: "Motion graphics / Remotion (موشن جرافيك)",
    skills: ["remocn", "remocn-video"],
    checklist: [
      "حدّد المدة والأبعاد (مثلًا 10 ثوانٍ عمودي 1080×1920 @30fps = 300 إطار)",
      "قسّم: هوك 0-3ث، قلب 3-7ث، حسم/لوب 7-10ث + SFX عند الحركات",
      "رندر stills لإطارات مفتاحية وتحقق بصريًا (نص عربي/خطوط) قبل الرندر الكامل",
      "رندر كامل + ffprobe (مدة/أبعاد/صوت) + استخراج إطارات للفحص",
    ],
    notes: ["Remotion يحتاج تخطي/معاينة بـstills أولًا حتى لا تضيع الموارد على أخطاء بصرية."],
  },
  shorts: {
    route: "shorts",
    label: "Reels / Shorts packaging (تغليف قصير)",
    skills: ["ig-reel", "yt-shorts", "facebook-viral-seo-hook", "youtube-viral-seo-hook"],
    checklist: [
      "هوك أول 3 ثوانٍ بثلاث طبقات (بصري/صوتي/نصي) + عنوان وكابشن SEO",
      "سكريبت قصير بضربات زمنية ونص على الشاشة",
      "قيّم التغليف قبل التصوير بأداة grade_pack (أضعف معيار + إعادة كتابة واحدة) — جودة ≠ انتشار",
    ],
    notes: ["Shadow Reels (display alias) = maven-reels-skill-creator الأصلي دون أي تعديل."],
  },
  packaging: {
    route: "packaging",
    label: "Packaging grade-before-film (تقييم قبل التصوير)",
    skills: ["creator-studio", "blind-grader"],
    checklist: [
      "اجمع الحقول الإلزامية: هوك منطوق/نص شاشة/بصري، عنوان، كابشن، ثمنيل، منصة، لغة",
      "شغّل grade_pack: 3 محكّمين أعمى، أدلة حرفية، علاج الأضعف فقط",
      "لا ادعاءات انتشار — الحكم استشاري و«جودة تغليف ≠ انتشار»",
    ],
    notes: ["الدرجات رأي نماذج وصفي غير معاير؛ القرار النهائي بشري."],
  },
  editing: {
    route: "editing",
    label: "Editing & transitions (مونتاج وانتقالات)",
    skills: ["creator-studio"],
    checklist: [
      "استرجع playbook من creator_playbook (editing + transitions)",
      "قصّ الميت/الحشو عند الضربات، احفظ إيقاع الهوك",
      "تحقق من شاشات بدون صوت (silent check) أول 5 ثوانٍ",
    ],
    notes: ["هذه الإضافة ترشد للمهارة ولا تنتج الفيديو بنفسها."],
  },
  generic: {
    route: "generic",
    label: "Video plan (خطة عامة)",
    skills: ["creator-studio"],
    checklist: [
      "حدّد: المنصة؟ المدة؟ الستايل (blocky 3D / كرتون 2D-in-3D / موشن / قصير)؟",
      "ثم أعد التوجيه بستايل واضح: /shadow route style=blocky3d|cartoon2d3d|remotion|shorts",
    ],
    notes: ["لا رندر مباشر من هذه الإضافة — تخطيط وتوجيه فقط."],
  },
}

const STYLE_ALIASES: Record<string, string> = {
  blocky3d: "blocky3d", blocky: "blocky3d", "3d-story": "blocky3d", "blocky-3d": "blocky3d",
  cartoon2d3d: "cartoon2d3d", cartoon: "cartoon2d3d", "2d3d": "cartoon2d3d", anime: "cartoon2d3d",
  remotion: "remotion", motion: "remotion", remocn: "remotion",
  shorts: "shorts", reels: "shorts", short: "shorts", reel: "shorts",
  packaging: "packaging", grade: "packaging", grader: "packaging",
  editing: "editing", edit: "editing",
}

const KEYWORD_RULES: { route: string; re: RegExp }[] = [
  { route: "blocky3d", re: /blocky|روبلكس|مجسم|بلوك/i },
  { route: "cartoon2d3d", re: /كرتون|cartoon|2d.*3d|anime|أنمي/i },
  { route: "remotion", re: /موشن|motion|remotion|remocn|جرافيك.*حركة/i },
  { route: "packaging", re: /قيّم|قيم|تغليف|grade|grader|ثمنيل|عنوان.*قبل.*تصوير/i },
  { route: "editing", re: /مونتاج|انتقالات|editing|transitions|قص.*فيديو/i },
  { route: "shorts", re: /ريلز|شورتس|reels|shorts|هوك|hook/i },
]

function routeVideo(input: { goal?: string; platform?: string; style?: string }): Route {
  const styleKey = String(input?.style || "").trim().toLowerCase()
  if (styleKey && STYLE_ALIASES[styleKey]) return ROUTES[STYLE_ALIASES[styleKey]]
  const g = String(input?.goal || "")
  for (const r of KEYWORD_RULES) {
    if (r.re.test(g)) return ROUTES[r.route]
  }
  const p = String(input?.platform || "").trim().toLowerCase()
  if (p === "fb" || p === "yt" || p === "ig" || p === "facebook" || p === "youtube" || p === "instagram") {
    if (/قصير|short|reel/i.test(g)) return ROUTES.shorts
  }
  return ROUTES.generic
}

function envAdaptNote(): string {
  return "تكيّف البيئة: أصلية على OpenCode V2 فقط. على Claude Code يُستخدم النموذج الذي يأمر به المستخدم (مثل Sonnet/Opus) مع تقسيم المهام حسب قدرة كل نموذج؛ وعوامل أخرى (Codex/Antigravity) تثبّت الحزمة على OpenCode عبر INSTALL_FOR_AGENT.md — لا يوجد دعم native مُدّعى للمنصات الأخرى."
}

// ---------- safe external dependency detection (read-only: never installs, never spawns) ----------

interface PathProbe {
  found: boolean
  path: string | null
}

interface RemotionProbe {
  cwd: string
  packageJsonFound: boolean
  declaredInPackage: boolean
  installed: boolean
  version: string | null
  cliInstalled: boolean
}

interface VideoDeps {
  ffmpeg: PathProbe
  ffprobe: PathProbe
  remotion: RemotionProbe
  optionalSkills: { name: string; installed: boolean }[]
  note: string
  checkedAt: string
}

function findOnPath(bin: string): PathProbe {
  const dirs = String(process.env.PATH ?? "").split(delimiter).filter(Boolean)
  const exts = process.platform === "win32" ? String(process.env.PATHEXT ?? ".EXE;.CMD;.BAT;.COM").split(";").filter(Boolean) : [""]
  for (const dir of dirs) {
    for (const ext of exts) {
      try {
        const cand = join(dir, bin + ext)
        if (existsSync(cand) && statSync(cand).isFile()) return { found: true, path: cand }
      } catch {}
    }
  }
  return { found: false, path: null }
}

function readJsonFile(path: string): any | null {
  try {
    if (!existsSync(path)) return null
    return JSON.parse(readFileSync(path, "utf8"))
  } catch {
    return null
  }
}

function detectRemotion(cwd: string = process.cwd()): RemotionProbe {
  const pkgPath = join(cwd, "package.json")
  const pkg = readJsonFile(pkgPath)
  const deps: Record<string, unknown> = { ...(pkg?.dependencies ?? {}), ...(pkg?.devDependencies ?? {}) }
  const declaredInPackage = Object.keys(deps).some((k) => k === "remotion" || k.startsWith("@remotion/"))
  const remotionPkg = readJsonFile(join(cwd, "node_modules", "remotion", "package.json"))
  const cliPkg = readJsonFile(join(cwd, "node_modules", "@remotion", "cli", "package.json"))
  return {
    cwd,
    packageJsonFound: existsSync(pkgPath),
    declaredInPackage,
    installed: !!remotionPkg,
    version: typeof remotionPkg?.version === "string" ? remotionPkg.version : null,
    cliInstalled: !!cliPkg,
  }
}

function skillInstalled(id: string): boolean {
  const h = homedir()
  const roots = [
    join(h, ".config", "opencode", "skills"),
    join(h, ".claude", "skills"),
    join(h, ".codex", "skills"),
    join(h, ".agents", "skills"),
  ]
  return roots.some((r) => existsSync(join(r, id, "SKILL.md")))
}

function detectVideoDependencies(cwd: string = process.cwd()): VideoDeps {
  return {
    ffmpeg: findOnPath("ffmpeg"),
    ffprobe: findOnPath("ffprobe"),
    remotion: detectRemotion(cwd),
    optionalSkills: ["blocky-3d-story-video", "anime-maker", "remocn-video", "video"].map((name) => ({ name, installed: skillInstalled(name) })),
    note: "read-only detection (PATH scan + package.json/node_modules check). Nothing is installed, executed or modified.",
    checkedAt: new Date().toISOString(),
  }
}

function depsSummaryLine(d: VideoDeps): string {
  const ff = d.ffmpeg.found ? "موجود" : "غير موجود"
  const fp = d.ffprobe.found ? "موجود" : "غير موجود"
  const rm = d.remotion.installed
    ? `مثبت${d.remotion.version ? " v" + d.remotion.version : ""}`
    : d.remotion.declaredInPackage
      ? "معلن في package.json بلا node_modules"
      : "غير موجود في المجلد الحالي"
  const skills = d.optionalSkills.map((s) => `${s.name}=${s.installed ? "موجودة" : "غير مثبتة"}`).join(" · ")
  return `فحص اعتماديات (قراءة فقط — بلا تثبيت/تشغيل): ffmpeg=${ff} · ffprobe=${fp} · remotion=${rm} · مهارات: ${skills}`
}

function buildPlan(input: { goal?: string; platform?: string; style?: string; durationSec?: number }): string {
  const r = routeVideo(input)
  const skillLabels = r.skills.map((s) => (DISPLAY_ALIASES[s] ? `${displayAlias(s)} (${s})` : s))
  const lines: string[] = []
  lines.push(`Shadow Video Maker (شادو) — المسار: ${r.label} [${r.route}]`)
  if (input?.goal) lines.push(`الهدف: ${String(input.goal).trim()}`)
  if (typeof input?.durationSec === "number" && input.durationSec > 0) lines.push(`المدة المطلوبة: ${input.durationSec} ثانية`)
  lines.push(`المهارات للتحميل: ${skillLabels.join("، ")}`)
  lines.push("خطة التنفيذ:")
  r.checklist.forEach((c, i) => lines.push(`${i + 1}. ${c}`))
  for (const n of r.notes) lines.push(`ملاحظة: ${n}`)
  lines.push("حد صريح: هذه الإضافة تخطّط وتوجّه فقط — لا ترندر ولا تولّد وسائط. أي ادعاء نجاح يكون بعد دليل تشغيل فعلي من المهارة المنفّذة.")
  lines.push(depsSummaryLine(detectVideoDependencies()))
  lines.push(envAdaptNote())
  return lines.join("\n")
}

export default Plugin.define({
  id: "video-maker",
  async setup(ctx: any) {
    const instanceId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    let registeredTool = false
    let toolCollision = false

    try {
      let before: string[] = []
      try {
        before = ((await ctx.tool.list()) || []).map((t: any) => String(t?.id ?? t?.name ?? ""))
      } catch {}
      toolCollision = before.includes("shadow_video")
      if (!toolCollision) {
        await ctx.tool.transform((editor: any) => {
          editor.add({
            name: "shadow_video",
            description:
              "Shadow Video Maker (شادو — Probact Beta): موجّه ومخطّط فيديو لكل ستايلاتنا (blocky 3D story، كرتون 2D-in-3D، Remotion motion graphics، ريلز/شورتس، تقييم تغليف قبل التصوير، مونتاج/انتقالات). يرجع المسار + المهارات للتحميل + Checklist تنفيذ. لا يرندر ولا يولّد وسائط بنفسه — التنفيذ عبر المهارات الموجّهة. " +
              "action=deps يفحص الاعتماديات الخارجية (ffmpeg/ffprobe على PATH وRemotion في المجلد الحالي) فحص قراءة فقط بلا تثبيت أو تشغيل. أسماء «maven» تُعرض باسم Shadow (alias عرض فقط، الأصول لا تُلمس).",
            input: {
              type: "object",
              properties: {
                action: { type: "string", enum: ["status", "route", "plan", "deps"], description: "status=حالة وأنماط متاحة · route=المسار والمهارات · plan=خطة تنفيذ كاملة · deps=فحص اعتماديات ffmpeg/Remotion (قراءة فقط)" },
                goal: { type: "string", description: "هدف الفيديو بالنص الحر (عربي/إنجليزي)" },
                platform: { type: "string", enum: ["fb", "yt", "ig", "generic"], description: "المنصة إن عُرفت" },
                style: { type: "string", enum: ["blocky3d", "cartoon2d3d", "remotion", "shorts", "packaging", "editing"], description: "ستايل صريح يتجاوز تصنيف النص" },
                durationSec: { type: "number", description: "المدة المطلوبة بالثواني (اختياري)" },
              },
              additionalProperties: false,
            },
            options: { codemode: true },
            execute: async (input: any) => {
              try {
                const action = String(input?.action || "route")
                const payload = {
                  goal: typeof input?.goal === "string" ? input.goal : undefined,
                  platform: typeof input?.platform === "string" ? input.platform : undefined,
                  style: typeof input?.style === "string" ? input.style : undefined,
                  durationSec: typeof input?.durationSec === "number" ? input.durationSec : undefined,
                }
                if (action === "status") {
                  const st = readStatus()
                  return {
                    content: JSON.stringify({
                      loaded: true,
                      version: VERSION,
                      displayName: "Shadow Video Maker (شادو)",
                      styles: Object.keys(ROUTES),
                      routes: Object.values(ROUTES).map((r) => ({ route: r.route, label: r.label, skills: r.skills })),
                      displayAliases: DISPLAY_ALIASES,
                      lastRoute: st?.lastRoute ?? null,
                      dependencies: detectVideoDependencies(),
                      note: "router/planner only — rendering via routed skills, never direct",
                      env: envAdaptNote(),
                    }),
                  }
                }
                if (action === "deps") {
                  const d = detectVideoDependencies()
                  bumpStatus({ lastAction: "deps", lastDepsAt: d.checkedAt })
                  return { content: JSON.stringify(d, null, 2) + "\n" + depsSummaryLine(d) }
                }
                const r = routeVideo(payload)
                bumpStatus({ lastRoute: r.route, lastGoal: String(payload.goal || "").slice(0, 200), lastAction: action })
                if (action === "plan") return { content: buildPlan(payload) }
                const skillLabels = r.skills.map((s) => (DISPLAY_ALIASES[s] ? `${displayAlias(s)} (${s})` : s))
                return {
                  content: [
                    `Shadow Video Maker (شادو) — المسار: ${r.label} [${r.route}]`,
                    `المهارات للتحميل: ${skillLabels.join("، ")}`,
                    "Checklist:",
                    ...r.checklist.map((c, i) => `${i + 1}. ${c}`),
                    ...r.notes.map((n) => `ملاحظة: ${n}`),
                    envAdaptNote(),
                  ].join("\n"),
                }
              } catch (e) {
                return { content: `تعذّر تشغيل Shadow Video Maker: ${e instanceof Error ? e.message : String(e)}` }
              }
            },
          })
        })
        registeredTool = true
      }
    } catch (e) {
      try { console.error("[video-maker] tool: " + (e instanceof Error ? e.message : String(e))) } catch {}
    }

    try {
      await ctx.command.transform((editor: any) => {
        editor.add({
          name: "shadow",
          description: "Shadow Video Maker — /shadow [plan|route|deps] <هدف الفيديو> (موجّه ستايلات الفيديو + خطة؛ deps=فحص ffmpeg/Remotion قراءة فقط؛ بلا وسيط = الحالة)",
          execute: async ({ sessionID, prompt, delivery }: any) => {
            try {
              const userText = String(prompt?.text ?? "").trim()
              const m = userText.match(/^\/shadow\s*([\s\S]*)$/i)
              const rest = (m?.[1] ?? "").trim()
              let reply: string
              if (!rest) {
                const styles = Object.values(ROUTES).map((r) => `${r.route}: ${r.label}`).join(" · ")
                reply = `Shadow Video Maker (شادو) — جاهز. الأنماط: ${styles}. للاستخدام: /shadow plan <هدف الفيديو> أو /shadow deps (فحص ffmpeg/Remotion) أو بأداة shadow_video. ملاحظة: مخطّط/موجّه فقط — الرندر عبر مهارات المسار.`
              } else if (/^deps\b/i.test(rest)) {
                reply = depsSummaryLine(detectVideoDependencies())
              } else {
                const isPlan = /^plan\b/i.test(rest)
                const goal = rest.replace(/^(plan|route)\s*/i, "").trim() || rest
                reply = buildPlan({ goal })
                if (!isPlan) reply = reply.replace("خطة التنفيذ:", "المسار والمهارات (للخطة الكاملة استخدم plan):")
              }
              await ctx.session.prompt({ ...prompt, sessionID, text: `أعرض الرد التالي للمستخدم كما هو (بلا إضافة):\n${reply}`, delivery })
            } catch {}
          },
        })
      })
    } catch {}

    try {
      writeStatus({
        instanceId,
        loaded: true,
        location: ctx?.location?.directory ?? null,
        opencode: ctx?.app?.version ?? null,
        registeredTools: registeredTool ? ["shadow_video"] : [],
        toolCollision,
        commands: ["/shadow"],
        displayName: "Shadow Video Maker (شادو)",
        styles: Object.keys(ROUTES),
        displayAliases: DISPLAY_ALIASES,
        lastRoute: null,
        lastGoal: null,
        note: "router/planner only — never renders directly; maven->Shadow display aliases only, originals untouched",
      })
    } catch {}
    try { console.log(`[video-maker] v${VERSION} loaded (Shadow Video Maker شادو — tool shadow_video, command /shadow, router only)`) } catch {}

    return () => {
      try {
        const cur = readStatus()
        if (cur && cur.instanceId && cur.instanceId !== instanceId) return
        writeStatus({ ...cur, loaded: false, unloadedAt: new Date().toISOString() })
      } catch {}
    }
  },
})
