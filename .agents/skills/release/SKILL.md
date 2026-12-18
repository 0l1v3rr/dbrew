---
name: release
description: Cut a new DBrew version - bump the workspace version, turn the unreleased changelog entries into a release and verify. Use when asked to release, bump the version or prepare vX.Y.Z.
---

# Release DBrew

Follow [docs/releasing.md](../../../docs/releasing.md). In short:

1. Pick the version with semver. Before 1.0: new features bump the minor, fixes bump the patch.
2. Set `version` in the root `Cargo.toml` under `[workspace.package]`. Nothing else holds a version.
3. In `changelog.json`, move every `unreleased` entry into a new release at the top of `releases`
   with today's date (`YYYY-MM-DD`) and a short title. Leave `unreleased` as `[]`.
4. Run `cargo check --workspace` so `Cargo.lock` picks up the new version, then `pnpm check`.
   The changelog test fails if the versions do not match. Check that `README.md` still matches
   what the app does.
5. Do not commit, tag or push. Hand the changes over for review with the list of changed files.
