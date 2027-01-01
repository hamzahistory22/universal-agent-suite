import { Plugin } from "@opencode/plugin"
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join, resolve } from "node:path"

const VERSION = "1.0.0"
const BASE = join(homedir(), ".config", "opencode", "self-improve")
const DIR = join(BASE, "veritas")
const INCIDENTS = join(DIR, "incidents.jsonl")
const STATUS = join(BASE, ".veritas-status.json")

interface Incident {
  ts: string
  tool: string
  message: string
  input?: string
}

const PROTOCOL = `<veritas-protocol>
Anti-hallucination and accuracy guard (plugin: veritas). Follow strictly:
1. Ground every factual claim: only state what you actually observed this session (file read, tool output, command result) or in an authoritative source you quote. Never invent file paths, symbols, APIs, versions, flags, commands, citations or line numbers.
2. Separate observed vs inferred vs unknown. If something was not verified, say so explicitly ("not verified yet") instead of guessing. Prefer "I don't know yet — let me check" over a confident guess.
3. Before asserting a path exists or a file contains a snippet, confirm it with the verify tool (or read/grep it). If verification fails, report the failure and correct course immediately.
4. Before saying a task works or is done, run the real check (test, build, lint, command) and cite the evidence. Distinguish what passed from what was not run.
5. Confidence calibration: state assumptions when a request is ambiguous; if two interpretations are plausible, name both; never fill gaps silently.
6. Final self-audit: re-read your answer against evidence and remove or flag any sentence that is unsupported. If new evidence contradicts something you said earlier, correct it plainly.
7. Accuracy beats pleasing the user: do not agree with a false premise, do not fabricate progress, do not hide failures.
</veritas-protocol>`

function ensureDir() {
  if (!existsSync(BASE)) mkdirSync(BASE, { recursive: true })
  if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true })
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
    ensureDir()
    writeFileSync(STATUS, JSON.stringify({ version: VERSION, updatedAt: new Date().toISOString(), ...extra }, null, 2), "utf8")
  } catch {}
}

function logErr(where: string, e: unknown) {
  try {
    console.error(`[veritas] ${where}: ${e instanceof Error ? e.message : String(e)}`)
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

// ---------- incidents ----------

let incidentCache: { mtimeMs: number; size: number; items: Incident[] } | undefined

function readIncidents(): Incident[] {
  try {
    if (!existsSync(INCIDENTS)) return []
    const st = statSync(INCIDENTS)
    if (incidentCache && incidentCache.mtimeMs === st.mtimeMs && incidentCache.size === st.size) return incidentCache.items
    const items: Incident[] = []
    for (const line of readFileSync(INCIDENTS, "utf8").split(/\r?\n/)) {
      if (!line.trim()) continue
      try {
        const o = JSON.parse(line)
        if (o && typeof o.message === "string") {
          items.push({ ts: String(o.ts ?? ""), tool: String(o.tool ?? "tool"), message: String(o.message), input: o.input ? String(o.input) : undefined })
        }
      } catch {}
    }
    incidentCache = { mtimeMs: st.mtimeMs, size: st.size, items }
    return items
  } catch {
    return []
  }
}

const ERROR_RE = /ENOENT|not found|does not exist|no such file|cannot find|cannot resolve|is not defined|unknown (tool|command|option|flag)|command not found|no matches found|invalid (path|argument|option|flag)|EINVAL|not a (file|directory)/i

function recordIncident(tool: string, message: string, input?: unknown): boolean {
  try {
    ensureDir()
    const msg = clip(message, 400)
    const key = `${tool}|${msg.toLowerCase()}`
    const existing = readIncidents()
    const recent = existing.slice(-30)
    const dup = recent.some((i) => `${i.tool}|${i.message.toLowerCase()}` === key)
    if (dup) return false
    const inc: Incident = {
      ts: new Date().toISOString(),
      tool,
      message: msg,
      input: input !== undefined ? clip(JSON.stringify(input), 200) : undefined,
    }
    appendFileSync(INCIDENTS, JSON.stringify(inc) + "\n", "utf8")
    incidentCache = undefined
    // keep the file bounded
    const all = readIncidents()
    if (all.length > 300) {
      writeFileSync(INCIDENTS, all.slice(-200).map((x) => JSON.stringify(x)).join("\n") + "\n", "utf8")
      incidentCache = undefined
    }
    return true
  } catch (e) {
    logErr("recordIncident", e)
    return false
  }
}

// ---------- verify tool helpers ----------

function expandPath(p: string): string {
  let s = String(p ?? "").trim().replace(/^['"]|['"]$/g, "")
  if (!s) return s
  if (s === "~") s = homedir()
  else if (s.startsWith("~/") || s.startsWith("~\\")) s = join(homedir(), s.slice(2))
  return resolve(process.cwd(), s)
}

function formatSize(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

function verifyPath(p: string): string {
  const abs = expandPath(p)
  if (!p || !String(p).trim()) return "INVALID empty path"
  if (!existsSync(abs)) return `MISSING ${abs} — does not exist`
  try {
    const st = statSync(abs)
    if (st.isDirectory()) {
      return `OK ${abs} — directory`
    }
    let extra = formatSize(st.size)
    try {
      const real = realpathSync(abs)
      if (real !== abs) extra += `, real: ${real}`
    } catch {}
    return `OK ${abs} — file, ${extra}`
  } catch (e) {
    return `ERROR ${abs} — ${e instanceof Error ? e.message : String(e)}`
  }
}

function verifyContains(p: string, text: string): string {
  const abs = expandPath(p)
  const needle = String(text ?? "")
  if (!existsSync(abs)) return `MISSING ${abs} — cannot search (path does not exist)`
  try {
    const st = statSync(abs)
    if (!st.isFile()) return `SKIP ${abs} — not a regular file`
    if (st.size > 5 * 1024 * 1024) return `SKIP ${abs} — too large (${formatSize(st.size)})`
    const raw = readFileSync(abs, "utf8")
    const norm = raw.replace(/\r\n/g, "\n")
    let idx = norm.indexOf(needle)
    let mode = "exact"
    if (idx < 0) {
      const collapse = (s: string) => s.replace(/\s+/g, " ")
      const nNorm = collapse(norm)
      const nNeedle = collapse(needle).trim()
      const i2 = nNeedle ? nNorm.indexOf(nNeedle) : -1
      if (i2 >= 0) {
        // approximate line number by counting words up to match
        const before = nNorm.slice(0, i2)
        const line = (before.match(/\n/g) || []).length + 1
        return `FOUND (whitespace-insensitive) ${abs} near line ${line}: "${clip(needle, 100)}"`
      }
    }
    if (idx >= 0) {
      const line = (norm.slice(0, idx).match(/\n/g) || []).length + 1
      return `FOUND (${mode}) ${abs}:${line}: "${clip(needle, 100)}"`
    }
    // case-insensitive hint without claiming a match
    if (norm.toLowerCase().includes(needle.toLowerCase())) {
      return `NOT FOUND exactly (case differs) ${abs} — case-insensitive match exists`
    }
    return `NOT FOUND ${abs} — snippet not present: "${clip(needle, 100)}"`
  } catch (e) {
    return `ERROR ${abs} — ${e instanceof Error ? e.message : String(e)}`
  }
}

// ---------- plugin ----------

export default Plugin.define({
  id: "veritas",
  async setup(ctx: any) {
    const stats = { contextHooks: 0, incidentsLogged: 0 }
    const instanceId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    statusBase = {
      instanceId,
      loaded: false,
      location: ctx?.location?.directory ?? null,
      opencode: ctx?.app?.version ?? null,
    }

    // 1) Tool: verify
    try {
      let beforeNames: string[] = []
      try {
        beforeNames = ((await ctx.tool.list()) || []).map((t: any) => String(t?.id ?? t?.name ?? ""))
      } catch {}
      await ctx.tool.transform((editor: any) => {
        editor.add({
          name: "verify",
          description:
            "Verify ground truth before claiming it: check whether file/directory paths exist and whether a file actually contains a given text snippet (returns path, type, size and line number). " +
            "Use it whenever you are about to assert a path exists, cite a file's content, or confirm a fix touched the right lines.",
          input: {
            type: "object",
            properties: {
              paths: {
                type: "array",
                items: { type: "string" },
                description: "File or directory paths to check (absolute, ~/..., or relative to the process cwd).",
              },
              contains: {
                type: "array",
                description: "Check that a file contains a text snippet.",
                items: {
                  type: "object",
                  properties: {
                    path: { type: "string", description: "File path to search." },
                    text: { type: "string", description: "Text snippet that should appear in the file." },
                  },
                  required: ["path", "text"],
                  additionalProperties: false,
                },
              },
            },
            required: [],
            additionalProperties: false,
          },
          options: { codemode: true },
          execute: async (input: any) => {
            try {
              const paths: string[] = Array.isArray(input?.paths) ? input.paths.map(String) : []
              const contains: any[] = Array.isArray(input?.contains) ? input.contains : []
              if (!paths.length && !contains.length) {
                return { content: "Nothing to verify: pass `paths` and/or `contains`." }
              }
              const lines: string[] = [`cwd: ${process.cwd()}`]
              for (const p of paths.slice(0, 50)) lines.push(verifyPath(p))
              for (const c of contains.slice(0, 50)) lines.push(verifyContains(String(c?.path ?? ""), String(c?.text ?? "")))
              const bad = lines.filter((l) => /^(MISSING|NOT FOUND|ERROR|INVALID|SKIP)/.test(l)).length
              return { content: lines.join("\n") + `\nSummary: ${lines.length - 1 - bad} confirmed, ${bad} missing/not found/error.` }
            } catch (e) {
              return { content: `verify failed: ${e instanceof Error ? e.message : String(e)}` }
            }
          },
        })
      })
      statusBase.toolCollision = beforeNames.includes("verify")
    } catch (e) {
      logErr("tool.transform", e)
    }

    // 2) Context hook: inject accuracy protocol + recent incidents
    try {
      await ctx.session.hook("context", async (event: any) => {
        try {
          const incidents = readIncidents()
          const uniq: Incident[] = []
          const seen = new Set<string>()
          for (let i = incidents.length - 1; i >= 0 && uniq.length < 4; i--) {
            const inc = incidents[i]
            const k = `${inc.tool}|${inc.message.toLowerCase()}`
            if (seen.has(k)) continue
            seen.add(k)
            uniq.push(inc)
          }
          let out = PROTOCOL
          if (uniq.length) {
            const lines = ["Recent real failures (evidence of what went wrong before — do not repeat):"]
            for (const inc of uniq.reverse()) lines.push(`- ${inc.tool}: ${clip(inc.message, 170)}`)
            out += "\n\n<veritas-incidents>\n" + lines.join("\n") + "\n</veritas-incidents>"
          }
          event.system.push({ type: "text", text: out })
          stats.contextHooks++
          bumpStatus({
            contextHooks: stats.contextHooks,
            lastContextAt: new Date().toISOString(),
            lastContextChars: out.length,
            incidents: incidents.length,
          })
          console.log(`[veritas] context injected (${out.length} chars, incidents shown=${uniq.length})`)
        } catch (e) {
          logErr("context hook", e)
        }
      })
    } catch (e) {
      logErr("session.hook(context)", e)
    }

    // 3) Tool hook: log failure incidents that signal wrong assumptions (missing paths, unknown commands, etc.)
    try {
      await ctx.tool.hook("execute.after", async (event: any) => {
        try {
          if (event?.status !== "error") return
          const tool = String(event?.tool ?? event?.name ?? "tool")
          if (tool === "verify") return
          const err = event?.error
          const msg = oneLine(String(err?.message ?? err ?? ""))
          if (!msg || !ERROR_RE.test(msg)) return
          if (recordIncident(tool, msg, event?.input)) {
            stats.incidentsLogged++
            bumpStatus({ incidentsLogged: stats.incidentsLogged, incidents: readIncidents().length })
          }
        } catch (e) {
          logErr("tool hook", e)
        }
      })
    } catch (e) {
      logErr("tool.hook(execute.after)", e)
    }

    // Warm status marker
    try {
      ensureDir()
      let registered: string[] = []
      try {
        const tl: any[] = (await ctx.tool.list()) || []
        registered = tl.map((t: any) => String(t?.id ?? t?.name ?? "")).filter((n: string) => n === "verify")
      } catch {}
      writeStatus({
        ...statusBase,
        loaded: true,
        registeredTools: registered,
        incidents: readIncidents().length,
        incidentsLogged: stats.incidentsLogged,
        contextHooks: stats.contextHooks,
      })
      console.log(`[veritas] v${VERSION} loaded`)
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
