# creator-studio (OpenCode V2 global plugin)

Content-creator copilot for YouTube / Facebook videos, scripts, editing, transitions and packaging. Built locally (no existing OpenCode content-creator plugin was found on npm/GitHub); playbooks adapted from the installed `youtube-viral-seo-hook` / `facebook-viral-seo-hook` skills and editing craft.

## Files

- Plugin code: `~/.config/opencode/plugins/creator-studio/index.ts` (auto-discovered, hot-reloads on save)
- Status / diagnostics: `~/.config/opencode/self-improve/.creator-studio-status.json`

## What it does

- **Creator mode auto-detect** (`prompt` hook) — when a prompt mentions videos, YouTube, Facebook/Reels, Shorts, scripts, editing, transitions, thumbnails, captions, hashtags, packaging, planning or analysis, the plugin activates creator mode for that session (bilingual Arabic/English regexes) and records platform/format/brief.
- **Creative-director protocol + tailored quick card** (`context` hook) — while creator mode is active (2 hours), every model request gets:
  - `<creator-studio-protocol>`: hook → retention → payoff, three-layer hooks, three tracks (see/hear/read), editing/transition discipline, complete deliverables, no fake clickbait, mark `[UNVERIFIED]`.
  - Detected mode + current brief + recommended installed skills (validated on disk) to load with the skill tool.
  - A compact quick card for the detected task (hooks, short/long script, editing, transitions, packaging, analysis, plan).
- **Tool `creator_playbook`** — load the full playbook on demand: `hooks`, `script-short`, `script-long`, `editing`, `transitions` (13 transition types with when/how/length/sound), `packaging-youtube`, `packaging-facebook`, `analysis`, `plan`, `ideation`, or `all` for the index.
- **Command `/creator <brief>`** — guided workflow: detect platform/format, load matching skills, call `creator_playbook`, deliver hooks + timestamped script/shot list + edit notes + packaging + next step.
- **Dependency check (`creator_playbook` `task: "deps"` or `/creator deps`)** — read-only probe: reports that this plugin itself requires **no external binary or npm package** (playbook/prompt-only), and lists optional routed tools (`ffmpeg`, `ffprobe`, Remotion in the current project, installed creator skills). Nothing is installed, executed, or modified.

## Remove

Delete this folder; no config entry is needed.
