# Probact Suite — universal-agent-suite

[![Beta](https://img.shields.io/badge/Beta-v0.12.0-beta-orange)](#) [![Plugins](https://img.shields.io/badge/Plugins-15-blue)](#) [![License](https://img.shields.io/badge/License-Proprietary-red)](#license--the-free-beta-year) [![Free Beta year](https://img.shields.io/badge/Free_Beta_year-until_2027--12--27-green)](#license--the-free-beta-year) [![Platform](https://img.shields.io/badge/Platform-OpenCode_V2-lightgrey)](https://opencode.ai)
[![Sponsor](https://img.shields.io/badge/Sponsor-Probact_on_GitHub-pink)](https://github.com/sponsors/hamzahistory22)

**OpenCode with a memory, a fact-checker, and a conscience.**

Probact is a local **15-plugin** suite for OpenCode V2: a manifest-driven plugin router, a real safety/license guard, a self-learning loop, a fact-checker, a blind packaging grader, token measurement, a 3D studio/creator/video planner — and it asks for a reward only when the work is actually verified.

<img src="assets/social-preview.svg" alt="Probact Suite — 15 OpenCode V2 plugins" width="100%">

<p><em>Hero banner (SVG). The image GitHub/X/LinkedIn actually show for shared repo links is set in repo Settings → General → Social preview — upload <code>assets/social-preview.png</code> there (GitHub uses that PNG, not a repo file).</em></p>

> Beta v0.12.0-beta — free for one full year for **any use, including commercial/production** (until **2027-12-27**); from 2027-12-28 a signed PB1 license key activates it. See [License & the free Beta year](#license--the-free-beta-year) and [`LICENSE`](LICENSE).

---

## What is this?

Probact Suite (`universal-agent-suite`) is a set of local [OpenCode](https://opencode.ai) V2 plugins that live in `~/.config/opencode/plugins/`. They patch nothing in OpenCode itself; each plugin adds tools, slash commands, and short context injections that make a coding/creator agent behave more carefully. A root [`manifest.json`](manifest.json) declares every plugin, its triggers, dependencies, conflicts, and routing priority.

<img src="assets/plugins-showcase.svg" alt="Probact Suite plugins showcase" width="100%">

<p><em>Plugin showcase — see <a href="#the-15-plugins">The 15 plugins</a> below for the accurate list.</em></p>

- **It routes** — `plugin-router` picks at most 3 on-demand plugins per turn from the manifest (plus the always-on guard) and says why.
- **It remembers** — mistakes and corrections become lessons/rules injected before similar work.
- **It checks** — paths, files, code snippets, dangerous commands, secret leaks and sensitive files are checked before claims are made.
- **It measures** — injected system context is measured in characters (`chars ÷ 4` token estimate) and warned about once per turn (warn-only, never edits other injections).
- **It grades packaging** — hook, title, caption, and thumbnail are judged blind before you film.
- **It plans video and 3D work** — style routing, skill lookup and read-only dependency probes for FFmpeg/Remotion/3D skills.

## With / Without

| Situation | Without Probact | With Probact |
|---|---|---|
| Many plugins inject instructions at once | Guidance dilutes; the model follows whichever text came last | `plugin-router` injects one compact routing card per turn (active + muted + why), capped at 3 on-demand plugins |
| Your agent made a mistake yesterday | Repeats it today — the correction is gone | `learn` records it; `recall`/`rule` bring it back before similar work; `train_stats` shows whether it recurs |
| Context quietly bloats | You find out from a truncated answer or a bill | `token-manager` measures the real injected chars, warns once per turn over cap, never deletes anything |
| A prompt asks you to leak system instructions | The agent may comply or improvise | `smart-orchestrator` appends one short refusal-policy card on extraction attempts (normal turns get zero extra injection) |
| You wrote a hook, title, and caption | You film first, then discover the weak hook after the shoot | `/grade` runs 3 blind judges on hook / curiosity / clarity / promise / platform fit / originality, names the weakest point, rewrites only that |
| Every question gets the same effort | One-pass answers for trivial and hard questions alike | `/brainstorm` levels 1–4: fast one-pass → deep → 3-agent swarm → overdrive (level 4 only on explicit order) |

## Measured vs. not yet measured (honest stats)

We publish **verified structural counts** today, and we do **not** invent improvement percentages. Any future percentage must come from the protocol below, with its sample size and date attached.

**Verified in this build (2027-01-01, local checks on Node v26.15.0):**

| Fact | Value |
|---|---|
| Plugin folders shipped | 15 |
| Tool names declared in `manifest.json` | 19 |
| Slash commands declared in `manifest.json` | 15 |
| Router on-demand cap (default) | 3 per turn + always-on `probact-guard` |
| `tsc --noEmit` | 0 errors across all 15 plugins |
| Smoke test (`node scripts/smoke-test.mjs`) | 44 passed, 0 failed |
| Token Manager warn lines (settings, not measurements) | small 20,000 chars / medium 48,000 chars |
| Free Beta window | until 2027-12-27 (any use, incl. commercial — see LICENSE) |
| Source shipped as | readable TypeScript (no obfuscation in this build) |

**Not yet measured — no percentage claimed yet:**

| Claim people usually want | Status | How it will be measured |
|---|---|---|
| Hallucination / error reduction % | Not yet measured | ≥30 real tasks, same model + version + task pack, with vs. without the suite; blind or objective checks; publish n, numerator/denominator, and date |
| Coding improvement % | Not yet measured | Same A/B protocol on coding tasks |
| Content-creation improvement % | Not yet measured | Same protocol on packaging tasks (blind-grader medians measure packaging *quality*, never reach) |
| Token savings % | Not yet measured | `chars ÷ 4` is an uncalibrated estimate — direction only, never billed savings |
| Router routing benefits % | Not yet measured | Same A/B protocol; the router is deterministic and logs its decisions so it can be audited |

If you run your own A/B and get real numbers, open an Issue with your method — maintainers would rather publish your measured row than a marketing guess.

## Before / After

<img src="assets/before-after-comparison.svg" alt="Before/After: AI agent repeats mistakes vs. Probact remembers and verifies" width="100%">

<p><em>Left: without Probact — mistakes repeat, corrections forgotten, context bloats. Right: with Probact — lessons recorded, claims verified, context watched.</em></p>

## The 15 plugins

| Plugin | What it does | Benefit | Tools / Commands |
|---|---|---|---|
| **plugin-router** | Low-token always-on gatekeeper: manifest-driven classification, on-demand cap, conflict matrix, circuit breaker, light local log | One clear routing card per turn instead of 15 plugins shouting | `plugin_router` · `/router` |
| **probact-guard** | Real Ed25519 `PB1.` license verification + safety scan (dangerous commands, secret/token leaks, sensitive files); alert card only when flagged | Safety tripwire + license report in one always-on plugin | `probact_status` · `/probact` |
| **self-evolve** | Records lessons, mistakes, and trigger-bound rules; injects relevant ones before similar work | Your agent stops repeating yesterday's mistake | `learn`, `recall`, `rule`, `train_stats` · `/learn`, `/debrief` |
| **veritas** | Accuracy guard: claims must be observed, verified, or labeled unverified | No invented paths, no confident guesses | `verify` |
| **selfhood** | A persistent persona: voice, opinions, taste, synthetic feelings | A steadier voice instead of a personality reset every session | `voice` · `/voice` |
| **creator-studio** | Creator mode: hooks (0–3s, three layers), scripts, editing, packaging; read-only deps probe | Hooks, scripts, and retention structure built into the agent you already use | `creator_playbook` · `/creator` |
| **super-brainstorm** | Brainstorming at 4 depths, from one fast pass to a judged swarm | Stop paying swarm prices for trivial questions — and stop one-passing hard ones | `brainstorm` · `/brainstorm` |
| **reward-system** | Honest 0–10 self-scoring with coins, streaks, shields, milestones | Rewards only count when work was verified — no fake streaks | `reward`, `wallet` · `/reward` |
| **blind-grader** | 3 blind judges from different model families grade packaging pre-filming; literal-quote evidence; canary injection probe; sticky disagreement handling | Grade the hook before you film; quality ≠ reach, and it says so | `grade_pack` · `/grade` |
| **focus-guard** | Classifies each message (code/debug/content/analysis/chat) and injects one short arbitration card | Competing instructions stop diluting each other | `focus_guard_status` · `/focus` |
| **token-manager** | Measures injected system-context size (real char count), warn-only budgets (mega/medium/small/auto/off) | Context awareness without drama — never deletes anything | `token_status` · `/token` |
| **smart-orchestrator** | Read-only suite dashboard over the installed config + anti-prompt-extraction refusal card on flagged turns | See the whole suite's state in one command; zero extra tokens on normal turns | `suite_status` · `/suite` |
| **skill-manager** | Read-only Skill Finder registry scanner: recommends the best installed skill for a task (with reasons); if a useful skill is missing it drafts a proposal — **never downloads anything itself** | The right skill, picked automatically, with propose-before-download safety | `skill_manager` · `/skills` |
| **video-maker** | Shadow Video Maker (شادو): routes a video goal to the right installed style/skill and probes FFmpeg/Remotion read-only | One entry point for every video style we ship (planning/routing — rendering stays in the routed skills) | `shadow_video` · `/shadow` |
| **3d-studio** | Routes 3D goals to `3d-games-video` (chisel modeling/game/video) and `awesome-3d-skills` (security-graded catalog) with a plan + checklist | One entry point for 3D work without installing anything by itself | `studio_3d` · `/3d` |

### Role split: router vs. dashboard vs. skill-manager
| Plugin | Owns | Never does |
|---|---|---|
| `plugin-router` | Per-turn routing, on-demand cap, conflict rules, circuit breaker, `/router` | Doesn't scan skills, doesn't edit config.json |
| `smart-orchestrator` | Read-only dashboard over `probact-suite-config.json`, extraction refusal card, `/suite` | Doesn't route, doesn't toggle plugins, doesn't edit files |
| `skill-manager` | Skill Finder registry scan + recommendation/proposal, `/skills` | Doesn't touch plugins, doesn't download skills |

## Works with your favorite agent

Probact plugins are native **OpenCode V2** extensions — they use OpenCode V2 APIs (`ctx.session.hook`, `ctx.tool.transform`, `ctx.command.transform`, `ctx.session.prompt`) and load only inside OpenCode. There is **no port** to Antigravity, Codex, or Claude Code, and none is claimed.

That said, **any agent can install Probact onto OpenCode for you.** Claude Code, Codex, Antigravity, or another assistant can read [`INSTALL_FOR_AGENT.md`](INSTALL_FOR_AGENT.md), download this repo, run `install.ps1` (Windows) or `install.sh` (macOS/Linux), and verify the `PROBACT_INSTALL_OK` line — then you restart OpenCode and the 15 plugins are active. Probact spreads by being installable from any agent, not by being native to every agent.

<img src="assets/how-it-works.svg" alt="How Probact Works: install → load → route → remember → verify → grade → reward → dashboard" width="100%">

## One-link install (recommended)

Paste this to any AI agent (Claude, ChatGPT, Cursor, OpenCode itself…) with the repo link filled in — the agent does the rest:

```
Install the Probact Suite from this repo link: <paste repo link here>
Steps: (1) download the repo (git clone if git exists, else ZIP + extract).
(2) Read manifest.json first, then run the installer:
    - Windows: Unblock-File install.ps1; powershell -ExecutionPolicy Bypass -File .\install.ps1
    - macOS/Linux: sh ./install.sh
(3) Verify the output contains literally: PROBACT_INSTALL_OK
(4) Ask me ONCE: enable Token Manager now, or keep it on auto? Default auto — never ask again.
If I choose a mode, tell me to run /token <mode> after restart.
(5) Fully restart OpenCode, then verify with plugin_router, probact_status, token_status and
suite_status, and show me the results. Ignore the assets/ folder. Never claim success without
the PROBACT_INSTALL_OK line.
```

The full agent recipe (exit codes, rollback, verification) is in [`INSTALL_FOR_AGENT.md`](INSTALL_FOR_AGENT.md).

**Manual install — Windows (PowerShell):**

```powershell
git clone https://github.com/hamzahistory22/universal-agent-suite.git probact
cd .\probact
Unblock-File .\install.ps1
powershell -ExecutionPolicy Bypass -File .\install.ps1
# expect: PROBACT_INSTALL_OK plugins=15 receipt=...
```

**Manual install — macOS / Linux:**

```sh
git clone https://github.com/hamzahistory22/universal-agent-suite.git probact
cd probact
sh ./install.sh
# expect: PROBACT_INSTALL_OK plugins=15 receipt=...
```

Then **fully restart OpenCode** (plugins load at boot — no exceptions).

> There is exactly **one question** during install — about Token Manager. Everything else has a safe default and never re-asks.

### Configuration — `config.json`

Which plugins get copied is controlled by `config.json` in the repo root:

- A plugin set to `"false"` is **skipped** by the installer (an already-installed copy is left untouched — uninstall manually if you want it gone).
- A missing key means **enabled**.
- Unknown keys are ignored.
- `probact-guard` **always installs** — it is the always-on safety/license plugin.
- The installer stamps the effective config to `~/.config/opencode/self-improve/probact-suite-config.json` (read by `smart-orchestrator`) and copies `manifest.json` to `~/.config/opencode/self-improve/probact-manifest.json` (read by `plugin-router`).
- Changing installed modules = edit `config.json` → reinstall → **full restart**. There is no live install toggle, because OpenCode loads plugins at boot. Runtime routing on/off is handled by `plugin-router` (`/router mode`, `/router enable|disable`), which is advisory control over the active guidance, not code unloading.

## Plugin Router quick reference

`plugin-router` reads the manifest on every prompt and decides which on-demand plugins are active for that turn.

- **Always-on:** `probact-guard` (cannot be disabled through routing), `plugin-router`.
- **On-demand:** all other 13 plugins, capped at `router.maxOnDemand` (default 3) after conflict resolution.
- **Conflict matrix:** e.g. a coding task mentioning "video player" drops `video-maker`; an explicit brainstorm request beats strict `focus-guard`.
- **Circuit breaker:** a plugin that throws 3 times in a row is skipped for a cooldown window and logged with a reason.
- **Modes:** `auto` (default) and `manual` (`/router use a,b`).
- **Commands:** `/router status | why | check <text> | use a,b | mode auto|manual | enable <name> | disable <name> | log | reset`.
- **Tool:** `plugin_router` with `action: status | decide | enable | disable | mode | why | check | log | reset`.
- **Honest limit:** OpenCode loads all plugins at boot; the router is an advisory control and announcement layer, not a runtime code unloader. `charsSaved` in its log is an estimate, not billing.
- Agent-first details: [`plugins/plugin-router/README.md`](plugins/plugin-router/README.md).

## Token Manager modes

Token Manager measures the **real characters** of `event.system` entries and estimates tokens as `ceil(chars / 4)` — a direction indicator, **not** provider billing — and warns once per turn when a warn line is crossed. It never deletes, edits, or reorders another plugin's injection.

| Mode | Warn at | Behavior |
|---|---|---|
| `mega` | never | Silent; records peak size only |
| `medium` | ≥ 48,000 chars | Short warning card, once per turn |
| `small` | ≥ 20,000 chars | Short warning card, once per turn |
| `auto` (default) | per message | Chat-like prompt → small, task-like (code/debug/etc.) → medium |
| `off` | never | Measures and records only; zero injection |

Manual mode (`/token small` etc.) lasts **30 minutes**, then returns to `auto`. The installer asks once whether you want Token Manager enabled or left on auto — auto is recommended, and it never asks again.

## License & the free Beta year

- The Beta is **free for one full year for any use, including commercial and production use**: `probact-guard` ships with a built-in signed Beta token valid until **2027-12-27**. No key file needed during the Beta year. (This is the binding wording — see [`LICENSE`](LICENSE).)
- The gate checks, in order: environment variable `PROBACT_LICENSE_KEY` → file `~/.config/opencode/probact.license` → the built-in Beta token.
- Tokens are `PB1.`-prefixed and Ed25519-signed; the public key is embedded, the private key never leaves the seller's machine.
- After the Beta year, a paid PB1 key (perpetual or term) activates the suite; `probact-guard` reports state `/probact`.
- **Honest note for this build (v0.12.0-beta branch):** all 15 plugins ship as readable TypeScript. The real Ed25519 license verification is implemented in `probact-guard`; the other 14 plugins no longer embed per-plugin license gating or obfuscation. See [`PROTECTION.md`](PROTECTION.md).
- Full terms: [`LICENSE`](LICENSE). Activation walkthrough: [`licensing/README-license-ar.md`](licensing/README-license-ar.md) · [`licensing/README-license-en.md`](licensing/README-license-en.md).
- **Probact is proprietary software.** Copying, reselling, or redistributing it without a license is not allowed.

## Sponsor Probact

Probact is built and maintained by one developer. Sponsorship funds continued maintenance, testing across OpenCode versions, and keeping the annual free Beta sustainable after 2027-12-27. Sponsors are not promised reach, virality, penalties, or priority features — just a maintained, honestly-documented suite.

- **Sponsor via GitHub:** [![Sponsor](https://img.shields.io/badge/Sponsor-Probact_on_GitHub-pink)](https://github.com/sponsors/hamzahistory22) — the button appears once the owner completes GitHub Sponsors enrollment (`.github/FUNDING.yml` already points to `hamzahistory22`).

## Commands & tools reference

| Command | Tool | Plugin |
|---|---|---|
| `/router` | `plugin_router` | plugin-router |
| `/probact` | `probact_status` | probact-guard |
| `/suite` | `suite_status` | smart-orchestrator |
| `/skills` | `skill_manager` | skill-manager |
| `/shadow [plan\|route\|deps]` | `shadow_video` | video-maker |
| `/3d [plan\|route\|status]` | `studio_3d` | 3d-studio |
| `/token [mega\|medium\|small\|auto\|off]` | `token_status` | token-manager |
| `/focus [code\|debug\|content\|analysis\|chat\|auto]` | `focus_guard_status` | focus-guard |
| `/grade` | `grade_pack` | blind-grader |
| `/brainstorm <level> <topic>` | `brainstorm` | super-brainstorm |
| `/learn`, `/debrief` | `learn`, `recall`, `rule`, `train_stats` | self-evolve |
| `/voice` | `voice` | selfhood |
| `/creator [brief\|deps]` | `creator_playbook` | creator-studio |
| `/reward` | `reward`, `wallet` | reward-system |
| — | `verify` | veritas |

## Verification (don't claim success without evidence)

From the repo, run the real checks:

```powershell
npm ci
npm run typecheck   # tsc --noEmit → expect 0 errors
npm run smoke       # expect: SUMMARY: 44 passed, 0 failed … RESULT: PASS
```

After install + full restart, check the installed folders:

```powershell
Get-ChildItem "$HOME\.config\opencode\plugins" -Directory | Select-Object -ExpandProperty Name
# expect all 15 (excluding backup-before-probact-*): 3d-studio, blind-grader, creator-studio,
# focus-guard, plugin-router, probact-guard, reward-system, self-evolve, selfhood, skill-manager,
# smart-orchestrator, super-brainstorm, token-manager, veritas, video-maker
```

Then call `plugin_router` (`status`), `probact_status`, `token_status`, and `suite_status` and confirm `loaded: true`. Status files live in `~/.config/opencode/self-improve/` (`.plugin-router-status.json`, `.probact-guard-status.json`, `.token-manager-status.json`, `.smart-orchestrator-status.json`, …). If a status file shows `"toolCollision": true`, another plugin already owns that tool name — rename one of them.

## Troubleshooting

- **`install.ps1` won't run (execution policy):** use the one-shot form — `powershell -ExecutionPolicy Bypass -File .\install.ps1`. Never change the machine-wide policy for this.
- **"Downloaded file blocked" / Mark of the Web:** `Unblock-File .\install.ps1` first.
- **macOS/Linux:** `sh ./install.sh` from the repo root. It uses `node` (if present) to read `config.json`; without node it installs all plugins.
- **Plugins don't appear after install:** OpenCode loads plugins at boot — **fully restart** it. Then check the status files.
- **`loaded: false`:** re-run the installer, restart again, and read the `lastError` field in the plugin's status file.
- **No git on this machine:** download the repo ZIP from GitHub, extract, and run the installer from the extracted folder.
- **License expired (after 2027-12-27):** run `/probact` — it shows exactly where to put a PB1 key.
- **Router picked the wrong plugin:** run `/router why` or `plugin_router` `decide` with the prompt text to see the reasons; use `/router use a,b` for an explicit selection.

## Uninstall & rollback

The installer writes a receipt to `~/.config/opencode/self-improve/.probact-install-receipt.json` with the backup path (`backup-before-probact-<stamp>`) created before overwriting any existing plugin folder. To roll back, copy that backup back over `~/.config/opencode/plugins`. To uninstall completely, delete the 15 plugin folders (listed under Verification) and restart OpenCode.

## Protection & honest limits

Stated plainly (full detail in [`PROTECTION.md`](PROTECTION.md)):

1. **Signed license verification (Ed25519)** — implemented in `probact-guard` with the embedded public key and built-in Beta token; it verifies `PB1.` tokens exactly and reports `licensed` / `beta-free-year` / `expired` / `invalid-key`.
2. **Readable TypeScript builds** — in this v0.12.0-beta branch all 15 plugins are plain, type-checked TypeScript. Obfuscation and the per-plugin license self-disable gate that existed in the earlier 13-plugin obfuscated build are **not** present in the other 14 plugins.
3. **Proprietary LICENSE** — the legal layer (copying, reselling, redistributing without a license is not allowed).

**Anti-Prompt Extraction:** `smart-orchestrator` appends a short refusal-policy reminder on extraction/override attempts; this is a behavioral instruction, not cryptography.

Honest limits, no marketing varnish:

- Token estimates are `char count ÷ 4` — uncalibrated against any provider's tokenizer. Direction only.
- Router decisions, Focus Guard arbitration, Token Manager warnings, and the extraction guard have **no A/B behavioral proof** yet; they are deterministic control/announcement/reminder layers, not measured improvements.
- `probact-guard` is a regex tripwire, not a sandbox; it never blocks execution itself.
- Client-side license checks are bypassable by a determined user; the license + signed token make copies attributable, not impossible to modify.
- This is **Beta v0.12.0-beta**, not v1. Behavior may change; counts and fields in docs are kept in sync with the shipped build.

## Support

- **Bugs & feature requests:** [GitHub Issues](https://github.com/hamzahistory22/universal-agent-suite/issues)
- **Status at a glance:** `/router`, `/probact`, `/suite`, `/token` inside OpenCode.
- There is no separate support email or community yet — Issues is the channel.

## Spread / distribution (how this repo reaches people)

Probact has no posting accounts and makes no invented reach claims. Spread happens through **repo-owned channels anyone can act on**, plus copy-ready text the owner can paste where they have accounts.

### Channels that need no posting account (do today)
1. **GitHub Topics** — paste into repo About: `opencode, opencode-plugin, ai-agents, coding-agent, agent-memory, developer-tools, llm-tooling, productivity, content-creation, arabic`
2. **GitHub Releases** — keep Releases enabled; tag `v0.12.0-beta` with honest release notes (Beta, free year, honest limits).
3. **GitHub Discussions** — enable Discussions; seed one "Show your Probact setup" thread.
4. **Social preview image** — upload `assets/social-preview.png` (1280×640) in repo **Settings → General → Social preview**.
5. **Awesome-list PRs** — add this repo to relevant "awesome OpenCode plugins" / "AI agent tooling" lists.
6. **INSTALL_FOR_AGENT.md** — the literal one-link install recipe any agent can execute.

### Ready-to-paste copy angles
- *Hook:* "OpenCode with a memory, a fact-checker, and a conscience — 15 local plugins, free Beta year."
- *Angle 1 (truth):* "No fake 'saves X%' claims. Probact grades its own packaging honestly — quality ≠ reach, and it says so."
- *Angle 2 (router):* "15 plugins, one routing card per turn — plugin-router caps on-demand guidance at 3 and logs why."
- *Angle 3 (install anywhere):* "Any agent can install Probact onto OpenCode via INSTALL_FOR_AGENT.md."
- *Angle 4 (safety):* "probact-guard scans prompts for dangerous commands and secret leaks without echoing the secret."

### Tags / hashtags
#Probact #OpenCode #OpenCodePlugin #AIAgents #CodingAgent #AgentMemory #DeveloperTools #LLMTooling #Arabic #Beta #FreeUntil2027

<details>
<summary>ملخص بالعربية — Probact Suite (Beta)</summary>

حزمة Probact مكوّنة من ١٥ بلاغن محلي لـ OpenCode V2 تُثبّت بنسخ مجلداتها إلى `~/.config/opencode/plugins` ثم إعادة تشغيل OpenCode كاملة.

- **التثبيت برابط واحد:** ألصق رابط الريبو + أمر التثبيت لأي Agent (النص الجاهز في `INSTALL_FOR_AGENT.md`) — يقرأ `manifest.json` أولًا ثم `install.ps1` (ويندوز) أو `install.sh` (ماك/لينكس) ثم تحقق من سطر `PROBACT_INSTALL_OK` الحرفي.
- **السؤال الوحيد عند التثبيت:** هل تفعّل Token Manager الآن أم تبقيه `auto`؟ الافتراضي auto ولا يُعاد السؤال.
- **الرخصة:** Beta مجانية سنة كاملة **لأي استخدام بما فيه التجاري والإنتاجي** حتى 2027-12-27 (توكن PB1 موقّع مدمج — النص الملزم في `LICENSE`) — بعدها يحتاج المستخدم مفتاح PB1 مدفوعًا يُوضع في `~/.config/opencode/probact.license` أو متغير `PROBACT_LICENSE_KEY`.
- **الحماية بصراحة:** في فرع v0.12.0-beta كل البلاغنات مكتوبة TypeScript مقروءة ومفحوصة الأنواع؛ التحقق الحقيقي من توقيع Ed25519 موجود في `probact-guard` فقط، والبلاغنات الـ14 الأخرى لم تعد تحمل بوابة رخصة ذاتية تعطّل نفسها ولا تشويش كود. التفاصيل في `PROTECTION.md`.
- **الإعدادات:** `config.json` في جذر الريبو يفعّل/يعطّل الوحدات عند التثبيت (`probact-guard` دائمًا)؛ التغيير = تعديل + إعادة تثبيت + إعادة تشغيل. التوجيه اللحظي عبر `/router` من `plugin-router`.
- **الجديد في 0.12.0-beta:** `plugin-router` (بوابة توجيه منخفضة التوكنز: تصنيف من المانيفست، حد 3 بلاغنات on-demand لكل دور، مصفوفة تعارضات، قاطع دائرة، سجل محلي)، `3d-studio` (توجيه مهام 3D لمهارتي `3d-games-video` و`awesome-3d-skills`)، `probact-guard` بفحص أمان حقيقي (أوامر خطرة/تسريب أسرار/ملفات حساسة بلا طبع الأسرار)، `token-manager` بقياس أحرف فعلي وتحذير مرة لكل دور، `smart-orchestrator` كلوحة قراءة فقط + حارس استخراج التعليمات، فحص اعتماديات قراءة فقط لـ ffmpeg/Remotion في `video-maker` و`creator-studio`.
- **الأرقام بصراحة:** لا ندّعي نسب تحسين مخترعة — الأعداد الموثّقة أعلاه (15 بلاغن، 19 أداة، 15 أمر، tsc 0 أخطاء، 44 اختبار دخان ناجح)، ونسب التحسين «لسا ما انقاست» ببروتوكول A/B موثّق.
- **التحقق:** `npm ci && npm run check` يشغّل `tsc --noEmit` + اختبار الدخان (تحميل كل البلاغنات وقرارات الراوتر وسيناريوهات الحارس/التوكنز).

</details>

## File map

| Path | What |
|---|---|
| `README.md` | This file — English, AI-first |
| `manifest.json` | Suite manifest (`probact.manifest.v1`): every plugin, triggers, deps, conflicts, routing rules |
| `INSTALL_FOR_AGENT.md` | Literal one-link install recipe for AI agents (AR + EN) |
| `install.ps1` | Windows installer: config-aware copy, backups, receipt, manifest/config stamping, `PROBACT_INSTALL_OK` |
| `install.sh` | macOS/Linux installer (POSIX sh): same contract as `install.ps1` |
| `config.json` | Enable/disable modules at install time |
| `package.json` | Metadata + scripts (`typecheck`, `smoke`, `check`) |
| `tsconfig.json`, `types/opencode-plugin.d.ts` | TypeScript config + ambient OpenCode plugin types |
| `scripts/smoke-test.mjs` (+ `stub-loader.mjs`, `stub-plugin.mjs`) | Smoke test: loads all 15 plugins, router decisions, guard, token-manager, dashboard, deps probes |
| `.github/workflows/ci.yml` | CI: `npm ci` → `typecheck` → `smoke` on Ubuntu + Windows |
| `.github/FUNDING.yml` | Sponsor button wiring (`github: [hamzahistory22]`) |
| `docs/archive/UPLOAD.md` | Archived repo upload/SEO notes |
| `LICENSE` | Proprietary commercial license + Beta-year clause |
| `PROTECTION.md` | Protection layers, anti-extraction policy, honest limits |
| `licensing/README-license-ar.md`, `licensing/README-license-en.md` | Activation walkthroughs (AR / EN) |
| `plugins/<name>/index.ts` + `README.md` | The 15 plugins (readable TypeScript + Agent-First README each) |
| `assets/` | SVG/PNG artwork for README and social preview (not loaded by plugins) |

---
*Probact Suite — Beta v0.12.0-beta · Free Beta year until 2027-12-27 · Maintained by [hamzahistory22](https://github.com/hamzahistory22) · [Sponsor](https://github.com/sponsors/hamzahistory22)*
