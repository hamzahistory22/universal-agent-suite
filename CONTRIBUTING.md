# Contributing to Probact Suite

Thanks for helping improve this Beta. Please read the honest limits in [`README.md`](README.md) and [`PROTECTION.md`](PROTECTION.md) first — this suite deliberately makes no inflated claims, and contributions should keep it that way.

## Ground rules

- **Never edit or delete an upstream `SKILL.md`** or any canonical installed plugin outside this repo. New work goes in new folders/files.
- **Never commit secrets:** no `*.pem`, `*.license`, `*.key`, `.env`, private keys, customer license tokens, or `wallet.json`. `private.pem` lives only on the maintainer's machine.
- **Counts must stay in sync:** if you add/remove a plugin, update the count everywhere (README badges/tables/verification block, `package.json`, `config.json`, `install.ps1` receipt version, `INSTALL_FOR_AGENT.md`, plugin folder list, this changelog).
- **No fabricated statistics.** Improvement percentages need a measured A/B protocol (same model/version/task pack, blind or objective checks, sample size + date published).
- **Compatibility honesty:** the suite is native to OpenCode V2 only. Other agents can run the install recipe (`INSTALL_FOR_AGENT.md`) — never claim a native port that doesn't exist.

## Before opening a PR

1. Run the installer on a test machine/profile and confirm the literal `PROBACT_INSTALL_OK` line.
2. Fully restart OpenCode and check `probact_status`, `token_status`, `suite_status` report `loaded: true`.
3. Validate any edited SVG parses as XML; validate JSON files parse.
4. Run a secret scan over the repo (see the PR template checklist).
5. Keep diffs minimal — no drive-by refactors.

## Reporting bugs

Use the bug report template under Issues. Include: OpenCode version, Windows version, the `PROBACT_INSTALL_OK` line from install, and the relevant status file fields (`loaded`, `toolCollision`, `lastError`) — never paste license keys or private data.
