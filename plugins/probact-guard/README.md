# probact-guard (Beta) — Agent-First README

## For the agent (read this first)
- **What it is:** the always-on safety + license plugin. It verifies the suite license (real Ed25519 `PB1.` signature check), scans each prompt for dangerous commands, secrets/tokens, and sensitive-file operations, and injects **one short alert card per turn only when something is flagged**.
- **Always active:** `plugin-router` cannot disable it; the installer always installs it.
- **Never echo secrets:** if a prompt contains a token/key, the plugin reports the *category and redacted label only* — the secret is never written to the card or to `events.jsonl`. The agent must follow the same rule.
- **Not a sandbox:** it is a warning/advisory layer (regex rules). It does not block or execute commands; the agent must still ask before destructive or irreversible actions and respect the user's explicit approval rules.
- **Do not bypass:** if the card appears, surface its reason to the user and require explicit confirmation before running the flagged action.

## What it checks
1. **License (real cryptography):** token format `PB1.<payload>.<sig>`, product `probact`, expiry date, Ed25519 signature against the embedded public key. Resolution order: env `PROBACT_LICENSE_KEY` → `~/.config/opencode/probact.license` → built-in Beta token (valid until 2027-12-27). States: `beta-free-year`, `licensed`, `expired`, `invalid-key`.
2. **Dangerous commands (16 rules):** e.g. `rm -rf /`, `git push --force` (not `--force-with-lease`), `git reset --hard`, `DROP TABLE`, `mkfs`, `dd of=/dev/…`, `shutdown`, `format`, `del /f /s /q`, fork bombs / `curl | sh` patterns, etc.
3. **Secret/token leak patterns (11 rules):** GitHub tokens, OpenAI/Anthropic-style keys, AWS access keys, private key blocks, Slack/Google tokens, JWT-like tokens, generic `password=`/`api_key=` assignments, etc.
4. **Sensitive files (4 rules):** `.env`, private keys/certs, credential files, `.ssh/`, tokens/wallet files.

## Hooks & outputs
- `prompt` hook: scans only; remembers the flag for that session.
- `context` hook: appends one `<probact-guard>` card with category labels + a safe reason, max once per turn per session. Existing system entries are never edited or removed.
- Event log: `~/.config/opencode/self-improve/probact-guard/events.jsonl` (JSON lines; categories + counts only — no raw secret, no full prompt).
- Status: `~/.config/opencode/self-improve/.probact-guard-status.json` (includes `licenseState`, `licenseEntitled`, `licenseCustomer`, `licenseExpires`, `guard` counters).

## Commands & tool
- Command: `/probact [status|license|guard|check <text>|rules|log|help]`
- Tool: `probact_status` with `action: "state" | "status" | "check" | "rules" | "log"`.

## Honest limits
- Regex-based detection has false positives/negatives; it is a tripwire, not a security product.
- The Ed25519 check is genuine, but it is client-side: it proves the token was signed by the suite key; it cannot prevent someone from patching the code.
- Per-plugin license gating is no longer present in the other 14 plugins in this branch (they ship as readable TypeScript); only `probact-guard` performs the license verification and report.
- Secrets are intentionally never logged; `log` shows categories only.
