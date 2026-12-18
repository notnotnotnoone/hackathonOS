# Harness Allowlist for `hos`

`hos` should run without a permission prompt in every agent harness. The shared Claude Code rule set lives in `.claude/settings.json`. Only rules for `hos` and its script paths were added; nothing else is allowed or blocked.

## Claude Code

- **Project settings:** `.claude/settings.json` is committed with the repo. Claude Code loads it after the folder is trusted (accept the workspace trust prompt). It applies to everyone in that checkout, including worktrees once this file is present there.
- **Home-folder settings:** `~/.claude/settings.json` (`%USERPROFILE%\.claude\settings.json` on Windows) applies to every project on that computer. Rules from both files are combined; deny beats ask, and ask beats allow. Copy the same `permissions.allow` list into your home file if you want it in every project.
- **If Claude Code still asks:** run `/permissions` to see which rules loaded and which file they came from. Check the prompt's command matches an allowed form (for example `hos ...`, `node tools/hos.js ...`, `./.canvas/hos ...`). If it is a new form, pick "Yes, and don't ask again" (saved to `.claude/settings.local.json`), then add it to `.claude/settings.json`. On Windows, start Claude Code inside the project folder, and make sure a worktree has its own `.claude/settings.json`.
- **Rules added:** `Bash(hos:*)`, `Bash(node tools/hos.js:*)`, `Bash(node .canvas/hos.js:*)`, `Bash(./.canvas/hos:*)`, `Bash(.canvas/hos.cmd:*)`, `PowerShell(hos:*)`, `PowerShell(.canvas\hos.cmd:*)`.

## T3 Code and OpenCode

- **T3 Code:** docs list permission modes **Supervised**, **Auto-accept edits**, **Auto**, and **Full access**; **Full access** runs commands without approval prompts and is the default for new threads. T3 Code has no per-command allowlist of its own. Not tested in the real app here.
- **OpenCode:** standalone OpenCode reads shell allow rules from its config: `{ "action": "shell", "resource": "hos *", "effect": "allow" }` under `permissions` in `opencode.json` / `opencode.jsonc` (or approve once with "Allow always"). The local `~/.config/opencode/opencode.json` on this machine has no `hos` rule. T3 Code's own session rules can override OpenCode config (reported in T3 Code issues), so in T3 Code prefer **Full access** or approve once. Not tested in the real app here.

## Antigravity

Names below are from antigravity.google/docs (read Dec 2026), not confirmed in the installed app. **UNVERIFIED.**

- **Antigravity App / IDE (UNVERIFIED):** open Settings with `Ctrl+,` → **General** → **Global Permissions** → **Permission Preset** (options: **Request Review**, **Auto**, **Turbo**) and its **allow / ask / deny** rules. Add a command rule `command(hos)` to the allow list (and, if needed on Windows, `command(.canvas\hos.cmd)`). For one project only, click the gear icon next to the project → **Permission settings**. Older docs name the control **Terminal command auto execution** with **Require Review**, **Proceed in Sandbox**, **Always Proceed** (IDE section: **Terminal Auto Execution** with **Request Review**, **Always Proceed**). **Always Proceed** skips prompts; **Request Review** still auto-allows commands on your allow list.
- **Antigravity CLI (UNVERIFIED):** run `/permissions`, pick scope **Project**, **Shared**, or **Global**, press `A`, enter `command(hos)`, press Enter. Or add `"permissions": { "allow": ["command(hos)"] }` to `~/.gemini/antigravity-cli/settings.json` (`%USERPROFILE%\.gemini\antigravity-cli\settings.json` on Windows).

## Does it work? (5 steps)

1. Open the project folder in the agent (for Claude Code, accept trust).
2. Open an agent prompt in the repo root.
3. Run `hos need "test"`.
4. Confirm it runs and prints its normal result with **no permission prompt**.
5. If prompted, note the exact command shown, add a matching allow rule (or choose "don't ask again"), then repeat.

**Not tested:** no real permission prompt was exercised in Claude Code, T3 Code, OpenCode, or Antigravity for this change; only the JSON file and docs were checked. `tools/hos.js` does not exist yet in this repo.
