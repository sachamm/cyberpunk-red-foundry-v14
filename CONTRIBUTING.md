# Reporting bugs and contributing

This repository maintains the independent Foundry v14 fork. Please report issues here, rather than to Project Red's upstream tracker. A GitHub account is enough to submit a report; collaborators do not need repository write access.

## Report a bug

1. Search the [existing issues](https://github.com/sachamm/cyberpunk-red-foundry-v14/issues) for the same problem.
2. Open the [bug-report form](https://github.com/sachamm/cyberpunk-red-foundry-v14/issues/new?template=bug-report.yml).
3. Include the exact system version and Foundry build, the steps you took, what you expected, and what happened. Say whether you were signed in as a GM or a player.
4. If practical, reproduce the issue in a separate test world with modules disabled. If you cannot, submit the report anyway and say which modules were enabled.
5. Attach a screenshot or the relevant browser-console error. On most desktop browsers, press **F12** and select **Console**. Copy the error and its stack trace after reproducing the problem.

For migration failures, include the original Foundry and system versions and the migration step that failed. Keep an untouched backup. Do not repeatedly migrate the only copy of a campaign.

Reports are public. Remove passwords, license keys, private server addresses, player information, and campaign spoilers from attachments and logs. Do not upload whole world backups or rulebook scans. A small sanitized example is usually more useful.

## Suggest an improvement

Use the [feature-request form](https://github.com/sachamm/cyberpunk-red-foundry-v14/issues/new?template=feature-request.yml). Explain the play situation, the problem, and the result you want. Identify homebrew rules and third-party module dependencies.

## Contribute code or documentation

Read [AGENTS.md](https://github.com/sachamm/cyberpunk-red-foundry-v14/blob/dev/AGENTS.md), [CLAUDE.md](https://github.com/sachamm/cyberpunk-red-foundry-v14/blob/dev/CLAUDE.md), and the [AI contribution policy](AI_POLICY.md). Use a branch and submit a pull request to `dev`. Keep each change focused and describe how it was checked.

Use Node 24, install dependencies with `npm ci`, and run `npm run lint` and `npm run test:unit`. Follow [RELEASING.md](RELEASING.md) for packaging and licensed Foundry browser checks. Format changed Markdown with Prettier and lint it with markdownlint.

Keep upstream copyright notices and third-party attributions intact. Code contributions follow the existing GPL-3.0-only license. Include the source, author, and license for any new dependency or asset; do not add material you lack permission to distribute.
