## What changed

<!-- One or two sentences. -->

## Checklist

- [ ] Installer run tested; output contained the literal `PROBACT_INSTALL_OK` line
- [ ] OpenCode fully restarted; `probact_status` / `token_status` / `suite_status` report `loaded: true`
- [ ] Secret scan clean: no `*.pem`, `*.license`, `*.key`, `.env`, customer tokens, or `wallet.json` in the diff
- [ ] Plugin counts consistent everywhere (README, `package.json`, `config.json`, `install.ps1`, `INSTALL_FOR_AGENT.md`)
- [ ] Edited SVGs parse as XML; edited JSON files parse
- [ ] No upstream `SKILL.md` or canonical installed plugin outside this repo was modified
- [ ] No fabricated statistics; any new % claim includes method, sample size, and date
- [ ] Compatibility wording unchanged in spirit: native OpenCode V2 only; other agents install via recipe
