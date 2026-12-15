# Releasing

Versions follow [semver](https://semver.org). Before 1.0, features bump the minor version and fixes
bump the patch.

1. While working, every user-visible change adds an entry to `unreleased` in `changelog.json`:
   `{ "type": "added" | "changed" | "fixed" | "removed" | "security", "text": "..." }`.
2. To release, set the new `version` in the root `Cargo.toml` (`[workspace.package]`).
3. Move the `unreleased` entries into a new release at the top of `releases`, with today's date and
   a short title. Set `unreleased` back to `[]`.
4. `cargo check --workspace` (updates `Cargo.lock`), then `pnpm check`.
5. Commit as `chore: release vX.Y.Z` and tag `vX.Y.Z`.

Automated builds and GitHub Releases come later (D-P09).
