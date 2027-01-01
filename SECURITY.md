# Security policy

## Reporting a vulnerability

Please report security issues **privately to the maintainer** (`hamzahistory22` on GitHub) via a private channel you trust — do **not** open a public issue with exploit details, license keys, or private material.

When reporting, include:

- What the issue is and which plugin(s) / version (`0.12.0-beta`) are affected.
- Steps to reproduce (without any real license key or personal data).
- Impact as you understand it.

## What is in scope

- License-gate bypasses (PB1 token verification, expiry, product binding).
- Anything that lets one plugin overwrite another's files, status, or tools unexpectedly.
- Installer risks (`install.ps1` / `install.sh` writing outside `~/.config/opencode/plugins`, `~/.config/opencode/self-improve`, or the receipt directory).

## Honest limitations (by design)

- In this `0.12.0-beta` line, all 15 plugins ship as readable TypeScript with no obfuscation, and only `probact-guard` performs the Ed25519 PB1 license check. Client-side code can always be read or bypassed with enough effort; the check is an honesty/compliance gate, not DRM. See [`PROTECTION.md`](PROTECTION.md).
- The proprietary LICENSE makes redistribution terms clear; it does not make copying technically impossible.
- Never share your PB1 license key. The signing private key is never published.

## Supported versions

Beta `0.12.0-beta` is the current line. Fixes land in the next Beta; there is no separate patch branch yet.
