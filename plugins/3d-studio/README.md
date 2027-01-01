# 3d-studio (Beta) — Agent-First README

## For the agent (read this first)
- **What it is:** a routing skill for 3D work. It connects a 3D goal to the bundled skills `3d-games-video` (chisel modeling / game / video with real 3D assets) and `awesome-3d-skills` (security-graded catalog of external 3D tools), then returns a ready plan + checklist.
- **What it is NOT:** it does not model, render, install external tools, or download anything by itself. Actual modeling goes through the `chisel` tools via `3d-games-video`; external tools are recommendations only until the user approves.
- **Do not use it for:** 2D video scripts (use `video-maker` / `creator-studio`) or generic coding (use `plugin-router` routing + coding flow).
- **Verification:** a 3D claim is only true after a real export/render check (e.g. `chisel` export produced a file). Never claim a model was built without that evidence.

## What it does
- **Auto-detects 3D tasks** (Arabic + English: مجسم، نموذج 3D، مكعب، كرسي، glb، obj، stl، لعبة ثلاثية الأبعاد، 3D model, mesh, prop, game asset, Blender, Three.js…) and injects a short protocol card once per turn.
- **Routes to the right skill** and tells the model to load it with the skill tool before acting.
- **Returns a plan + checklist** (model → validate → export → verify; or game → code → test; or video → scene → render).
- **No installs:** if a required external tool/skill is missing, it says so and stops — it asks the user before any download.

## Commands & tool
- Command: `/3d [plan|route|status] <goal>` (no arguments = short status).
- Tool: `studio_3d` with `action: "status" | "route" | "plan"` and `goal` (platform/style optional).
- Status file: `~/.config/opencode/self-improve/.3d-studio-status.json` (`loaded: true`, version, last route).

## Skills it references (must be installed separately; this plugin checks and reports)
| Skill | Purpose |
|---|---|
| `3d-games-video` | Build 3D models with chisel MCP, make games, render 3D video — with real asset export/verification |
| `awesome-3d-skills` | Curated, security-graded catalog (267 entries) of 3D MCP servers and skills — for choosing external tools |

If a referenced skill is not installed, the router reports it as missing and does not pretend it is available.

## Honest limits
- Routing/planning only — no rendering engine, no model generation inside the plugin.
- Skill availability is checked on disk; it never installs skills or external binaries.
- Checklist steps are guidance, not a guarantee of output quality.

## Files
`~/.config/opencode/plugins/3d-studio/index.ts` (installed copy), status in `~/.config/opencode/self-improve/.3d-studio-status.json`. Restart OpenCode after install.
