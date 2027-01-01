# Activation & License — Probact Suite (Beta)

## Current release: free for one full year
The Beta ships active via a built-in signed token valid until **2027-12-27**.
Nothing to do — run OpenCode and go.

## When a key is required
- After the Beta year ends (from 2027-12-28).
- Commercial / production use after the Beta year.
- Custom organizational builds (per-customer keys).

## Activating a key (`PB1.…`)
Pick one method, then fully restart OpenCode:

**Method 1 — file:** save the full token to `~/.config/opencode/probact.license`
(Windows: `%USERPROFILE%\.config\opencode\probact.license`)

**Method 2 — environment variable:**
    $env:PROBACT_LICENSE_KEY = "PB1.xxxxx.yyyyy"      # PowerShell
    export PROBACT_LICENSE_KEY="PB1.xxxxx.yyyyy"      # macOS / Linux

## Checking status
- Command `/probact` inside OpenCode, or the `probact_status` tool, or the status file
  `~/.config/opencode/self-improve/.probact-guard-status.json`
  (fields `licenseState`, `licenseEntitled`, `licenseCustomer`, `licenseExpires`).

States: `beta-free-year` · `licensed` · `expired` · `invalid-key`.

## Without a valid license
In build v0.12.0-beta, `probact-guard` always stays up and reports the state plus activation help.
**Honest note:** the other 14 plugins in this branch are readable TypeScript and do **not** self-check or self-disable on license failure — see `PROTECTION.md`.

## Security note
The signing private key lives only with the seller and is never published. A token is
as sensitive as a password if stolen — never post your key publicly.
