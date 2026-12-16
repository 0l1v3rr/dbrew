# CLAUDE.md

@AGENTS.md

## Claude Code Notes

- Project settings live in `.claude/settings.json`. Personal overrides go in
  `.claude/settings.local.json` (git-ignored).
- Skills live in `.agents/skills/`; `.claude/skills` is a symlink to it. Use `release` when
  cutting a version.
- Never commit, push or create branches unless the user asks. Leave changes for review.
