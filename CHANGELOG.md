# Changelog

All notable changes to this Beta are documented here. This project is still in Beta (v0.x) — behavior may change.

## [0.11.0-beta] — 2026-12-27

- **New plugin #12 — `skill-manager`:** read-only Skill Finder registry scanner. Recommends the best installed skill for a task (with reasons). If a useful skill is missing, it drafts a *proposal* for the user to approve — it never downloads, executes, or writes skills itself.
- **New plugin #13 — `video-maker` (Shadow Video Maker):** routes a video goal to the right installed style/skill (blocky 3D story, cartoon 2D-in-3D, Remotion motion graphics, Reels/Shorts, packaging grading, editing). Planning/routing only — rendering stays in the routed skills. Display name uses "Shadow" (شادو); original upstream skill files are untouched.
- **Images:** repaired the 4 README SVGs (removed invalid attributes, fixed nesting, updated counts to 13, added the two new plugins to the showcase). Added `assets/social-preview.png` (1280×640) for GitHub Settings → Social preview.
- **LICENSE harmonized:** the Beta token is now explicitly free for *any* use (including commercial/production) until 2027-12-27; a paid PB1 key is required from 2027-12-28. (Owner decision — see LICENSE.)
- **README:** honest "Measured vs. not yet measured" stats section — verified structural counts only, improvement percentages marked not-yet-measured with the measurement protocol.
- Suite is now **13 plugins** (was 11). Version bumped to `0.11.0-beta` across `package.json`, `config.json`, and the installer receipt.

## [0.10.0-beta] — 2026-12-27

- Professional English README (AI-first), `package.json` discovery metadata, `config.json` install-time enable/disable, `.github/FUNDING.yml` sponsor wiring, and plugin #11 `smart-orchestrator` (read-only suite dashboard).

## [0.9.0-beta] — 2026-12-27

- Initial bundle: 9 obfuscated, license-gated local OpenCode plugins + `probact-guard`, proprietary LICENSE, 1-year free Beta token, git repository created.
