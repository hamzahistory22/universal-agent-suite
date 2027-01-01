import { Plugin } from "@opencode/plugin"
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { delimiter, join } from "node:path"

const VERSION = "1.0.0"
const BASE = join(homedir(), ".config", "opencode", "self-improve")
const STATUS = join(BASE, ".creator-studio-status.json")

// ---------- detection ----------

const CREATOR_RE =
  /فيديو|فيديوهات|يوتيوب|شورت|ريلز|ريل\b|فايسبوك|فيسبوك|انستقرام|انستغرام|تيك\s?توك|سكربت|سيناريو|مونتاج|ترانزيشن|انتقالات|انتقال|انتاج|إنتاج|تصوير|ثمنيل|هاشتاق|هاشتاجات|كابشن|قناة|قناتي|مبدع|محتوى|محتوا|صانع محتوى|بودكاست|يوتيوبر|youtube|facebook|reels?\b|shorts?\b|tiktok|instagram|thumbnail|hashtags?|captions?\b|script|storyboard|montage|transition|vlog|podcast|content creator|video/i

const KIND_RULES: Array<[string, RegExp]> = [
  ["analysis", /تحليل|أداء|اداء|احتفاظ|retention|audit|مراجعة أداء|تقييم/i],
  ["plan", /خطة|خطه|جدول|تقويم|calendar|content plan|تخطيط/i],
  ["hooks", /هوك|hook|أول 3|اول 3|٣ ثوان|first 3/i],
  ["script", /سكربت|سيناريو|script|قصة|قصة|story|حوار|تعليق صوتي|voice\s?over/i],
  ["editing", /مونتاج|مونتيج|edit|مشهد|كولاج|b-?roll|cut|قطع/i],
  ["transitions", /ترانزيشن|انتقال|انتقالات|transitions?|ترانزيشنز/i],
  ["packaging", /عنوان|ثمنيل|thumbnail|وصف|description|هاشتاق|كابشن|caption|تغليف|seo|وسوم|tags?/i],
]

const KNOWN_SKILLS = [
  "youtube-viral-seo-hook",
  "facebook-viral-seo-hook",
  "yt-script",
  "yt-package",
  "yt-seo",
  "yt-chapters",
  "yt-shorts",
  "yt-retention",
  "yt-audit",
  "yt-viral",
  "yt-plan",
  "yt-edit",
  "yt-repurpose",
  "yt-chapters",
  "ig-reel",
  "ig-caption",
  "ig-plan",
  "ig-audit",
  "remocn-video",
  "remocn",
  "video",
  "social",
  "ad-creative",
  "copywriting",
  "content-strategy",
  "storytelling",
]

function skillExists(id: string): boolean {
  const h = homedir()
  const roots = [
    join(h, ".config", "opencode", "skills"),
    join(h, ".config", "opencode", "skill"),
    join(h, ".claude", "skills"),
    join(h, ".codex", "skills"),
    join(h, ".agents", "skills"),
  ]
  return roots.some((r) => existsSync(join(r, id, "SKILL.md")))
}

// ---------- safe external dependency probe (read-only: never installs, never spawns) ----------

function findOnPath(bin: string): { found: boolean; path: string | null } {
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

function detectRemotionLocal(cwd: string = process.cwd()): { installed: boolean; declaredInPackage: boolean; version: string | null } {
  let declaredInPackage = false
  try {
    const pkgPath = join(cwd, "package.json")
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, "utf8"))
      const deps = { ...(pkg?.dependencies ?? {}), ...(pkg?.devDependencies ?? {}) }
      declaredInPackage = Object.keys(deps).some((k) => k === "remotion" || k.startsWith("@remotion/"))
    }
  } catch {}
  let installed = false
  let version: string | null = null
  try {
    const rp = join(cwd, "node_modules", "remotion", "package.json")
    if (existsSync(rp)) {
      installed = true
      const parsed = JSON.parse(readFileSync(rp, "utf8"))
      if (typeof parsed?.version === "string") version = parsed.version
    }
  } catch {}
  return { installed, declaredInPackage, version }
}

function detectCreatorDependencies(cwd: string = process.cwd()): Record<string, unknown> {
  const ffmpeg = findOnPath("ffmpeg")
  const ffprobe = findOnPath("ffprobe")
  const remotion = detectRemotionLocal(cwd)
  const installedSkills = KNOWN_SKILLS.filter((s, i, a) => a.indexOf(s) === i && skillExists(s))
  return {
    plugin: "creator-studio",
    nature: "playbook / prompt-only — no external binary or npm package is required by this plugin itself",
    optional: [
      { name: "ffmpeg", found: ffmpeg.found, path: ffmpeg.path, usedBy: "optional routed skills (video/remocn-video) for rendering or audio checks" },
      { name: "ffprobe", found: ffprobe.found, path: ffprobe.path, usedBy: "optional routed skills for media inspection" },
      { name: "remotion", found: remotion.installed || remotion.declaredInPackage, installed: remotion.installed, declaredInPackage: remotion.declaredInPackage, version: remotion.version, cwd, usedBy: "remocn-video / remotion skills" },
    ],
    installedSkills,
    note: "read-only detection (PATH scan + package.json/node_modules + skills folders). Nothing is installed, executed or modified.",
    checkedAt: new Date().toISOString(),
  }
}

function suggestSkills(kind: string): string[] {
  const map: Record<string, string[]> = {
    hooks: ["youtube-viral-seo-hook", "facebook-viral-seo-hook", "yt-script", "ig-reel", "ig-caption"],
    script: ["yt-script", "youtube-viral-seo-hook", "facebook-viral-seo-hook", "ig-reel", "video"],
    editing: ["remocn-video", "video", "yt-edit", "remocn"],
    transitions: ["remocn-video", "video", "yt-edit"],
    packaging: ["youtube-viral-seo-hook", "yt-package", "yt-seo", "facebook-viral-seo-hook", "yt-chapters"],
    analysis: ["yt-retention", "yt-audit", "yt-viral", "ig-audit"],
    plan: ["yt-plan", "content-strategy", "ig-plan"],
    create: [
      "youtube-viral-seo-hook",
      "facebook-viral-seo-hook",
      "yt-script",
      "yt-package",
      "yt-seo",
      "remocn-video",
      "video",
      "ig-reel",
    ],
  }
  return (map[kind] || map.create).filter((s, i, a) => a.indexOf(s) === i).filter(skillExists)
}

// ---------- playbooks (grounded in the installed youtube/facebook hook skills + editing craft) ----------

const PLAYBOOKS: Record<string, string> = {
  hooks: `HOOK PLAYBOOK (0-3 seconds, three synchronized layers)
Rule: visual + audio/spoken + on-screen text deliver the SAME honest promise within 3s. Pay it off within 3-10s (short) or 15-30s (long). No intro, no logo, no "hey guys / أهلاً بكم".
Timing:
  0.0-1.0s: shocking shot / macro zoom / face with emotion / hard movement; first word = core promise; strong sound or deliberate silence; 3-4 big words on screen.
  1.0-3.0s: second cut (pattern interrupt), reveal partial result; curiosity line that is TRUE; keyword/number on screen.
  3.0-7.0s: start paying off, faster rhythm, visual proof, on-screen text completes the idea.
  3.0-10.0s (short): visual change every 1.5-3s; one idea per sentence; captions word-by-word.
Hook formulas: what-if, secret/riddle, shocking (verified) number, common mistake, stop-before-you-buy, direct question, before/after, historical story, start in the middle ("2 seconds before..."), comparison vs, challenge, impossible-looking, result-first, POV, redefinition, danger/warning, survivor story, why-is-X-faster.
Layer checklist: Visual (what changes the scroll?) - Audio (first 3 words + SFX/silence) - Text (3-6 words, one colored keyword, safe zone: ~140px top / ~220px bottom in 9:16).
Banned: fake clickbait, intro/logo, "subscribe" before value, engagement bait ("like if...").
Deliver: 3-5 hook options from different formulas, each with visual / spoken / on-screen text and the time beat.`,

  "script-short": `SHORT-FORM SCRIPT PLAYBOOK (15-60s; up to 3 min when story needs it)
Structure (vertical 9:16):
  0-3s HOOK: visual surprise + spoken punch + 3-6 word on-screen text = one honest promise.
  3-10s PROMISE/SETUP: why keep watching; preview the payoff without spoiling it; raise stakes.
  10-40s ESCALATION: 2-4 beats, each new info/visual; one idea per sentence; visual change every 1.5-3s; open loops between beats.
  Final 5-10s PAYOFF: deliver the promise fully; then loop line that connects back to the hook OR one clear CTA (follow/save/comment question).
Writing rules:
  - Short, muscular sentences; say it out loud; cut every word that does not add info, emotion or rhythm.
  - Write for 3 tracks: VO/audio, visual/shot, on-screen text (captions word-by-word or short lines).
  - Show, don't announce: concrete example, number, demo, before/after instead of adjectives.
  - Facts/numbers must be real or marked [UNVERIFIED]; do not invent statistics.
Deliver: full script with timecodes, VO, shot/visual notes, on-screen text, SFX/music cues, and a loop/CTA ending; plus 3 alternative hooks.`,

  "script-long": `LONG-FORM SCRIPT PLAYBOOK (YouTube 8-15 min+)
Structure:
  0-15/30s COLD OPEN: start inside the story/payoff, no intro; first 3s strongest moment; state the promise/stakes and what the viewer will get; open loop.
  ROADMAP (15-45s): preview 3-4 chapters with curiosity titles, not dry agenda.
  BODY: 3-5 chapters; each chapter = mini-story (setup -> conflict/evidence -> insight); open a new loop before closing the old one; pattern interrupt every 20-40s (b-roll, visual proof, zoom, map, graphic, sound change).
  Chapters must earn the promise: proof, examples, demos, sources; never pad.
  RECAP + PAYOFF: resolve all loops; summarize the one big takeaway.
  END: one CTA (next video / subscribe / resource); end-screen card.
Writing rules:
  - First draft in bullets per beat: timecode | VO | visual/proof | on-screen text.
  - Read aloud; cut filler; keep sentences short; vary sentence length.
  - Facts/numbers must be real or marked [UNVERIFIED]; cite sources for historical/scientific content.
  - Retention checkpoints: would a new viewer know why to keep watching at 0s, 30s, each chapter start?
Deliver: chapter titles + timestamps, full script with timecodes, visual/proof notes per beat, and suggested pattern interrupts.`,

  editing: `EDITING PLAYBOOK (rhythm, clarity, emotion)
Principles:
  - Cut on action and on the beat. Every cut must add information, energy, or emotion; if nothing changes, cut anyway.
  - Pacing by format: short-form visual change every 1.5-3s (or faster for montage); long-form pattern interrupt every 20-40s; hold shots longer when the content is strong (never cut for its own sake).
  - J-cuts and L-cuts: audio leads or trails picture so dialogue feels natural and transitions feel seamless.
  - Match cuts: match shape, motion, color, or sound between shots to make a transition disappear.
  - B-roll and text: cover talking-head gaps with relevant visuals; on-screen text 3-6 words, high contrast, bold font, one colored keyword, safe zones.
  - Sound design: whoosh on cuts, riser into payoff, bass drop/punch on the hook line, short silence before the key line; normalize audio (-14 LUFS typical for social), music ducked under VO.
  - Color: consistent grade, skin-tone safe, contrast for mobile; vertical 9:16 for Shorts/Reels, 16:9 for long-form.
  - Captions: accurate, word-by-word for short-form when possible, readable on mute.
  - Text-heavy UI: keep within safe zones (~140px top / ~220px bottom in 9:16).
Deliver an edit decision list (EDL): timecode | clip/shot | cut/transition | SFX/music | on-screen text | purpose. Flag what to cut.`,

  transitions: `TRANSITIONS PLAYBOOK (serve pacing, never decoration)
Core rule: a transition must be motivated by action, sound beat, or story shift. Pick ONE style per piece and use it consistently; hard cuts are the default and often the best.
Transition catalog — when to use which:
  1. Hard cut — default for pacing, dialogue, information; on action or beat.
  2. J-cut (next audio starts before its picture) / L-cut (audio continues over new picture) — dialogue, natural flow, seamless edits.
  3. Match cut — two shots with the same shape/motion/color; makes a jump feel invisible (e.g., round plate -> round moon).
  4. Whip pan / zoom blur — fast energy between scenes; 4-8 frames motion blur; pair with whoosh.
  5. Punch-in / zoom-out (1.2-1.5x) — emphasis on a word, reveal context; use on hook beats.
  6. Speed ramp (slow-mo -> normal, or normal -> fast) — reveal, action emphasis; sync ramp peak to beat.
  7. Object/mask wipe (hand, door, pillar, light streak) — in-camera seamless transition; shoot a matching swish and hide the cut behind the object.
  8. Seamless in-camera transition (whip to shake, cover lens, walk behind wall) — clean scene change without effects.
  9. Flash / light leak / white-out — time jump, memory, big reveal; keep short (4-10 frames), avoid strobe/flicker safety issues.
  10. Glitch / RGB split — tech, tension, error moment; use sparingly.
  11. Split screen — comparison or parallel action; morph between perspectives.
  12. Jump cut / stop-motion jump — fast comedic or energetic rhythm within one talking-head shot.
  13. Beat-synced LUT/color shift — mood change without cutting.
Technical rules:
  - Transition length: 4-12 frames (short-form), 6-16 frames (long-form); trim handles before applying.
  - Sound sells the cut: whoosh/riser/impact on the transition frame; silence before a big one.
  - Avoid stacking different transition effects back-to-back; avoid transitions that hide important information; avoid transitions on every cut (cap ~1 effectful transition per 5-8s in short-form, less in long-form).
Deliver: for each scene change, name the transition, timing/frames, audio cue, and why it fits; offer 2-3 options for key turning points.`,

  "packaging-youtube": `YOUTUBE PACKAGING PLAYBOOK
Title:
  - <=60-70 characters; front-load the search keyword; concrete promise/curiosity; human natural wording.
  - No ALL CAPS spam, no multiple exclamation marks, no clickbait that isn't paid off, no keyword stuffing.
  - Title + thumbnail + first frame = ONE promise, no contradiction; thumbnail text complements title (do not repeat it).
  - Give 3-5 variants with character counts + one recommendation.
Thumbnail:
  - 1280x720 (16:9), high contrast, readable on a phone; max 3-4 words in huge type; one dominant visual element; emotional face if available; one accent arrow/circle only if needed; no clutter.
  - Brief: concept (1 line) + text (<=4 words) + dominant element + colors/background + expression + mobile legibility. Do not mislead; only use images you have rights to.
Description:
  - First 1-2 lines above the fold: hook + keyword + what the viewer gets.
  - 2-3 short paragraphs of value with natural search terms.
  - Chapters: 0:00 mandatory + at least 3 chapters, each >=10s, format mm:ss at the start of the line.
  - Resources/sources, ONE CTA, 2-3 hashtags max (first 3 show above the title; do not auto-add #Shorts).
Tags: 5-10 only (500 chars max): primary keyword first, synonyms, common misspellings, related topics, channel/series name. Tags are a small signal; do not sacrifice title/thumbnail for them.
Captions: upload accurate SRT (Arabic + English when possible); they are indexed and help silent viewing.
Shorts: title <=100 chars with hook + keyword in first 40-50 chars; deliberate first frame; vertical 9:16; on-screen text in safe zones.`,

  "packaging-facebook": `FACEBOOK REELS PACKAGING PLAYBOOK
Caption structure (5 lines):
  1. Standalone hook line (visible before "...more", <=100-125 chars, keyword naturally included).
  2. Two short value/context sentences with audience search terms.
  3. One genuine engagement question (opinion/experience) — not "like if you agree".
  4. ONE CTA (follow/save/share/comment/link).
  5. 3-5 hashtags (1-2 broad + 2-3 niche, Arabic or English matching the audience; no unrelated trending tags, no 20-30 tag spam).
On-screen title: <=6 words, appears in first 3s, high contrast with shadow/background, clear of app buttons; video title matches the caption's first sentence.
Keywords: place naturally in caption (first 2 lines), on-screen text, spoken words, pinned comment; write how the audience searches ("كيف ...", "أفضل ...", topic + dialect).
Pinned comment: extension question, quick correction/detail, practical challenge, honest curiosity for part 2, or opinion poll; never "amen"/like-bait; reply to early comments.
Original content: no watermarks from other apps, no repost-without-value; add real value on quotes/stitches.
Loop ending: final line or visual connects back to the first frame so rewatch feels natural.
Trend snapshot: before writing hooks/captions, search 2-4 dated queries about current Reels patterns; record "Trend Snapshot (YYYY-MM-DD): ..." with source; if search fails, use stable rules and say so. Never invent numbers or trends.`,

  analysis: `CONTENT ANALYSIS PLAYBOOK (evidence-based)
Ask for or use real data only: retention curve, CTR, average view duration/percentage, rewatches, saves/shares, follows, traffic source, audience comments. Never invent metrics.
For YouTube:
  - CTR low + good average view duration -> packaging problem (title/thumbnail/first frame mismatch).
  - High CTR + early drop (first 30s) -> hook/promise delivery problem.
  - Dips mid-video -> chapter pacing, open loops closed too early, pattern interrupt gap, irrelevant tangent.
  - Rewatch spikes -> loop/payoff moments; reuse the pattern.
For Facebook Reels: watch-time/completion, rewatch, saves, shares, comments, follows; short 10-30s often highest interaction, longer works for stories.
For each finding: evidence -> likely cause -> ONE concrete next experiment -> how to measure it. Rank fixes by impact/effort. Label assumptions as [INFERRED] and missing data as MISSING.`,

  plan: `CONTENT PLAN PLAYBOOK
Size the plan to real capacity (number of videos/week the creator can sustain); consistency beats volume.
Choose 2-3 content pillars tied to audience + search demand; for each pillar define format (short/long), promise, and example series titles.
Weekly structure: e.g., 2-3 Shorts/Reels for discovery + 1 long-form or story Reel for depth; repurpose one long video into 3-5 shorts (yt-repurpose / yt-shorts).
For each slot specify: date, platform, format, pillar, hook idea, keyword/title direction, CTA, and reference/inspiration.
Batch: script day, shoot day, edit day, package day. Reserve one slot/week for a trend-reactive or community idea.
Include a simple review loop: after publishing, check retention/CTR/completion/saves and record one lesson.`,

  ideation: `IDEATION PLAYBOOK
Generate 10 distinct ideas fast, then rank them. Use angles x formats, not 10 variations of one idea:
  Angles: what-if scenario, common mistake, hidden story/history, before/after transformation, listicle with a twist, comparison/versus, challenge/experiment, myth vs reality, behind the scenes, personal lesson, tool/tutorial, reaction/breakdown, "why is X like that", prediction.
  Formats: talking head, voice-over + b-roll, screen/demo, animation/motion graphics, skit/POV, documentary mini-story, listicle countdown, map/diagram explainer.
For each idea: title/hook line, one-sentence promise, format, why it fits the audience, effort (low/med/high), viral potential vs depth.
Rank top 3 by (audience fit x hook strength x feasibility) and say which to make first. Ideas must be original or meaningfully transformed; never copy another creator's video 1:1.`,

  all: `CREATOR PLAYBOOK INDEX — call creator_playbook again with a specific task:
  hooks | script-short | script-long | editing | transitions | packaging-youtube | packaging-facebook | analysis | plan | ideation
Each returns a complete, actionable playbook.`,
}

const PROTOCOL = `<creator-studio-protocol>
Content creation mode is active (plugin: creator-studio). Act as an experienced creative director + scriptwriter + editor:
- Every piece serves Hook -> Retention -> Payoff. First 3 seconds carry a three-layer hook (visual + spoken + on-screen text) with one honest promise; pay it off fast.
- Be concrete and original: specific examples, numbers (only if real/verified), visual moments, sounds, and words that can be shot or edited today. No generic filler, no "أهلاً بكم", no long intros, no fake clickbait, no engagement bait.
- Think in three tracks: what the viewer SEES, HEARS, and READS. Short-form: one idea per sentence, visual change every 1.5-3s, loop or one CTA ending. Long-form: cold open, roadmap, open loops, pattern interrupts every 20-40s, payoff, one CTA.
- Editing & transitions are storytelling tools: cut on action/beat, J/L cuts, match cuts, motivated transitions (4-12 frames), whoosh/impact synced to cuts, never decorate without purpose.
- Use the installed skills listed below with the skill tool when they fit; call creator_playbook for deeper checklists before scripting, editing or packaging.
- Deliver complete, ready-to-use output: 3-5 hook options, timestamped script/shot list or EDL, packaging (title/thumbnail/caption/hashtags), and one clear next step.
- Never invent analytics, trends or sources; mark unverified claims [UNVERIFIED].
</creator-studio-protocol>`

// ---------- status / helpers ----------

function ensureBase() {
  if (!existsSync(BASE)) mkdirSync(BASE, { recursive: true })
}

function oneLine(s: string): string {
  return (s || "").replace(/\s+/g, " ").trim()
}

function clip(s: string, n: number): string {
  const v = oneLine(s)
  return v.length > n ? v.slice(0, n - 1) + "…" : v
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
    console.error(`[creator-studio] ${where}: ${e instanceof Error ? e.message : String(e)}`)
  } catch {}
}

interface CState {
  kind: string
  platform: string
  format: string
  brief: string
  ts: number
}

function detectKind(text: string): string {
  for (const [kind, re] of KIND_RULES) if (re.test(text)) return kind
  return "create"
}

function detectPlatform(text: string): string {
  const yt = /youtube|يوتيوب/i.test(text)
  const fb = /facebook|فيسبوك|فايسبوك/i.test(text)
  if (yt && fb) return "youtube+facebook"
  if (yt) return "youtube"
  if (fb) return "facebook"
  if (/tiktok|تيك\s?توك/i.test(text)) return "tiktok"
  if (/instagram|انستقرام|انستغرام/i.test(text)) return "instagram"
  return "general"
}

function detectFormat(text: string): string {
  if (/شورت|شورتس|ريلز|ريل\b|reels?\b|shorts?\b|تيك\s?توك|tiktok|قصير|قصيره|قصيرة|vertical|عمودي/i.test(text)) return "short"
  if (/طويل|طويله|طويلة|long-form|long form|فيديو كامل|متر\b|دقيقة|10 دقائق/i.test(text)) return "long"
  return "unspecified"
}

function quickCard(kind: string, platform: string, format: string): string {
  let task = kind
  if (kind === "create") task = format === "long" ? "script-long" : "script-short"
  if (kind === "hooks" || kind === "script") task = kind === "hooks" ? "hooks" : format === "long" ? "script-long" : "script-short"
  if (kind === "packaging") task = platform === "facebook" ? "packaging-facebook" : "packaging-youtube"
  const pb = PLAYBOOKS[task] || PLAYBOOKS["script-short"]
  // keep the injected card compact: first 1200 chars of the playbook
  return clip(pb.replace(/\s+/g, " "), 1200)
}

// ---------- plugin ----------

export default Plugin.define({
  id: "creator-studio",
  async setup(ctx: any) {
    const instanceId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    const sessions = new Map<string, CState>()
    const stats = { promptHooks: 0, activations: 0, contextHooks: 0 }
    statusBase = {
      instanceId,
      loaded: false,
      location: ctx?.location?.directory ?? null,
      opencode: ctx?.app?.version ?? null,
    }

    // 1) Tool: creator_playbook
    try {
      let beforeNames: string[] = []
      try {
        beforeNames = ((await ctx.tool.list()) || []).map((t: any) => String(t?.id ?? t?.name ?? ""))
      } catch {}
      await ctx.tool.transform((editor: any) => {
        editor.add({
          name: "creator_playbook",
          description:
            "Get a detailed, actionable content-creation playbook from the creator-studio toolkit: viral hooks (0-3s, three layers), short-form and long-form script structures, editing craft, transitions catalog, YouTube/Facebook packaging, retention analysis, content planning, ideation. " +
            "Call before scripting, editing or packaging YouTube/Facebook videos to follow proven checklists.",
          input: {
            type: "object",
            properties: {
              task: {
                type: "string",
                enum: [
                  "hooks",
                  "script-short",
                  "script-long",
                  "editing",
                  "transitions",
                  "packaging-youtube",
                  "packaging-facebook",
                  "analysis",
                  "plan",
                  "ideation",
                  "deps",
                  "all",
                ],
                description: "Which playbook to load. Use 'all' to see the index; 'deps' returns a read-only probe of optional external tools (ffmpeg/ffprobe/Remotion) and installed skills.",
              },
            },
            required: ["task"],
            additionalProperties: false,
          },
          options: { codemode: true },
          execute: async (input: any) => {
            try {
              const task = String(input?.task ?? "all")
              if (task === "deps") return { content: JSON.stringify(detectCreatorDependencies(), null, 2) }
              const pb = PLAYBOOKS[task] || PLAYBOOKS["all"]
              return { content: pb }
            } catch (e) {
              return { content: `creator_playbook failed: ${e instanceof Error ? e.message : String(e)}` }
            }
          },
        })
      })
      statusBase.toolCollision = beforeNames.includes("creator_playbook")
    } catch (e) {
      logErr("tool.transform", e)
    }

    // 2) Command: /creator
    try {
      await ctx.command.transform((editor: any) => {
        editor.add({
          name: "creator",
          description: "Start a guided content-creation workflow (YouTube/Facebook video, script, editing, packaging); /creator deps = فحص قراءة فقط لأدوات ffmpeg/Remotion والمهارات المثبتة",
          execute: async ({ sessionID, prompt, delivery }: any) => {
            const rawCmd = String(prompt?.text ?? "").trim()
            if (/^\/creator\s+deps\b/i.test(rawCmd)) {
              const deps = detectCreatorDependencies()
              await ctx.session.prompt({
                ...prompt,
                sessionID,
                text: "creator-studio — فحص اعتماديات (قراءة فقط، بلا تثبيت/تشغيل):\n" + JSON.stringify(deps, null, 2),
                delivery,
              })
              return
            }
            const text = oneLine(rawCmd)
            const brief = text
              ? `The user's creative brief (keep language and meaning):\n"""${text}"""`
              : `The user opened creator mode without a brief yet — ask 2-3 quick questions max (platform, format/length, topic or goal), then proceed.`
            const body =
              `You are now in CREATOR MODE as a creative director, scriptwriter and editor. ${brief}\n` +
              `Steps: (1) detect platform (YouTube / Facebook / both) and format (short 15-60s / long-form); if a key detail is missing and cannot be inferred, ask at most 1-2 short questions, otherwise pick sensible defaults and state them. ` +
              `(2) Load the relevant installed skills with the skill tool (youtube-viral-seo-hook or facebook-viral-seo-hook first, then yt-script / ig-reel / remocn-video / video as needed). ` +
              `(3) Call creator_playbook for the matching task(s) (hooks, script-short/long, editing, transitions, packaging, ideation). ` +
              `(4) Deliver the complete package in the user's language: 3-5 hook options (visual/audio/text), timestamped script or shot list (what we see, hear, read), edit/transition notes, on-screen text, SFX/music cues, packaging (title/thumbnail brief or caption/hashtags), and one clear next step. ` +
              `Never invent facts or analytics; mark unverified claims [UNVERIFIED].`
            await ctx.session.prompt({ ...prompt, sessionID, text: body, delivery })
          },
        })
      })
    } catch (e) {
      logErr("command.transform", e)
    }

    // 3) Prompt hook: detect content-creation intent per session
    try {
      await ctx.session.hook("prompt", async (event: any) => {
        try {
          stats.promptHooks++
          const sid = String(event?.sessionID ?? event?.session?.id ?? "")
          const raw = String(event?.prompt?.text ?? "")
          const text = oneLine(raw)
          if (text && !raw.trimStart().startsWith("/") && text.length >= 4 && CREATOR_RE.test(text)) {
            const kind = detectKind(text)
            const platform = detectPlatform(text)
            const format = detectFormat(text)
            sessions.set(sid, { kind, platform, format, brief: clip(text, 280), ts: Date.now() })
            stats.activations++
            bumpStatus({
              promptHooks: stats.promptHooks,
              activations: stats.activations,
              lastMode: { kind, platform, format },
            })
            console.log(`[creator-studio] mode on (${kind}/${platform}/${format})`)
          } else {
            bumpStatus({ promptHooks: stats.promptHooks })
          }
        } catch (e) {
          logErr("prompt hook", e)
        }
      })
    } catch (e) {
      logErr("session.hook(prompt)", e)
    }

    // 4) Context hook: inject protocol + tailored quick card + suggested skills while creator mode is active
    try {
      await ctx.session.hook("context", async (event: any) => {
        try {
          const sid = String(event?.sessionID ?? "")
          const st = sessions.get(sid)
          if (!st) return
          // stay active for 2 hours after last detected creator request
          if (Date.now() - st.ts > 2 * 60 * 60 * 1000) {
            sessions.delete(sid)
            return
          }
          const skills = suggestSkills(st.kind)
          const lines: string[] = []
          lines.push(`Detected mode: ${st.kind} | platform: ${st.platform} | format: ${st.format}`)
          if (st.brief) lines.push(`Current brief: ${st.brief}`)
          if (skills.length) {
            lines.push(
              "Recommended installed skills — load the fitting ones with the skill tool (do not ask permission): " +
                skills.map((s) => s).join(", "),
            )
          }
          lines.push("Quick card — " + quickCard(st.kind, st.platform, st.format))
          const out =
            PROTOCOL +
            "\n\n<creator-studio-context>\n" +
            lines.join("\n") +
            "\n</creator-studio-context>"
          event.system.push({ type: "text", text: out })
          stats.contextHooks++
          bumpStatus({
            contextHooks: stats.contextHooks,
            lastContextAt: new Date().toISOString(),
            lastContextChars: out.length,
          })
          console.log(`[creator-studio] context injected (${out.length} chars, kind=${st.kind})`)
        } catch (e) {
          logErr("context hook", e)
        }
      })
    } catch (e) {
      logErr("session.hook(context)", e)
    }

    // Warm status marker
    try {
      ensureBase()
      let registered: string[] = []
      try {
        const tl: any[] = (await ctx.tool.list()) || []
        registered = tl.map((t: any) => String(t?.id ?? t?.name ?? "")).filter((n: string) => n === "creator_playbook")
      } catch {}
      writeStatus({
        ...statusBase,
        loaded: true,
        registeredTools: registered,
        contextHooks: stats.contextHooks,
        promptHooks: stats.promptHooks,
        activations: stats.activations,
      })
      console.log(`[creator-studio] v${VERSION} loaded`)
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
