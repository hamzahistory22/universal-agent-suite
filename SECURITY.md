# Security policy

## Reporting a vulnerability

Please report security issues **privately to the maintainer** (`hamzahistory22` on GitHub) via a private channel you trust — do **not** open a public issue with exploit details, license keys, or private material.

When reporting, include:

- What the issue is and which plugin(s) / version (`0.11.0-beta`) are affected.
- Steps to reproduce (without any real license key or personal data).
- Impact as you understand it.

## What is in scope

- License-gate bypasses (PB1 token verification, expiry, product binding).
- Anything that lets one plugin overwrite another's files, status, or tools unexpectedly.
- Installer risks (`install.ps1` writing outside `~/.config/opencode/plugins` or the receipt directory).

## Honest limitations (by design)

- Obfuscation is friction against quick copying/guessing — it is **not encryption**, and client-side code can always be analyzed with enough effort. See [`PROTECTION.md`](PROTECTION.md).
- The signed gate + proprietary LICENSE + watermarking make copies attributable; they do not make copying impossible.
- Never share your PB1 license key. The signing private key is never published.

## Supported versions

Beta `0.11.0-beta` is the current line. Fixes land in the next Beta; there is no separate patch branch yet.
