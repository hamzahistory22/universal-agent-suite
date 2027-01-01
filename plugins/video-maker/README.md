# Shadow Video Maker — شادو (Beta) — Agent-First README

## For the agent (read this first)
- **What it is:** a style router + planner for video work. Given a goal/platform/style it maps to the right installed skills (blocky 3D story, cartoon 2D-in-3D, Remotion motion graphics, Reels/Shorts, packaging grading, editing) and returns the route, skills to load, and a checklist.
- **What it is NOT:** it never renders, generates media, or runs FFmpeg/Remotion. Rendering happens through the routed skills; any success claim requires real run evidence.
- **Before planning a render:** call `shadow_video` with `action: "deps"` (or `/shadow deps`) to see whether `ffmpeg`, `ffprobe`, and Remotion are available. Detection is **read-only** (PATH scan without spawning a shell + local `package.json`/`node_modules` check + skill-folder check). This plugin never installs anything.
- **Display aliases only:** any original skill whose name contains "maven" is displayed as "Shadow …"; originals are never renamed, edited, or deleted.

## Routes
| Route | Use for | Routed skills |
|---|---|---|
| `blocky3d` | blocky toy-avatar story shorts | `blocky-3d-story-video` |
| `cartoon2d3d` | 2D cartoon characters in a 3D world | `anime-maker` (cartoon-3d-short) |
| `remotion` | motion graphics / programmatic video | `remotion`, `remotion-video`, `remocn-video`, `studio` |
| `shorts` | vertical reels/shorts with hooks | `yt-shorts`, `ig-reel`, `video` |
| packaging | hooks/titles/thumbnails/captions | `youtube-viral-seo-hook`, `facebook-viral-seo-hook`, `grade_pack` |
| editing | cuts, transitions, retention | `yt-edit`, `yt-retention`, `remocn` |

## Commands & tool
- Command: `/shadow [plan|route|deps] <video goal>` (no args = status)
- Tool: `shadow_video` with `action: "status" | "route" | "plan" | "deps"` and optional `goal`, `platform`, `style`, `durationSec`.
- Status: `~/.config/opencode/self-improve/.video-maker-status.json` (`loaded`, `version`, route counts, last route, last deps check).

## Honest limits
- Planning/routing only — no rendering engine inside the plugin.
- Dependency detection finds files on PATH / in the current working directory; it does not verify that a binary actually runs or that a version is compatible.
- Skill availability is checked on disk; missing skills are reported as missing (`[UNVERIFIED]` where relevant), never fabricated.
