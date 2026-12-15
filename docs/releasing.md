# Releasing

Versions follow [semver](https://semver.org). Before 1.0, features bump the minor version and fixes
bump the patch.

1. While working, every user-visible change adds an entry to `unreleased` in `changelog.json`:
   `{ "type": "added" | "changed" | "fixed" | "removed" | "security", "text": "..." }`.
2. To release, set the new `version` in the root `Cargo.toml` (`[workspace.package]`).
3. Move the `unreleased` entries into a new release at the top of `releases`, with today's date and
   a short title. Set `unreleased` back to `[]`.
4. `cargo check --workspace` (updates `Cargo.lock`), then `pnpm check`.
5. Commit as `chore: release vX.Y.Z` and tag `vX.Y.Z`. The tag must match the version in
   `Cargo.toml`.
6. Push the commit, then the tag (`git push origin vX.Y.Z`). The tag starts
   `.github/workflows/release.yml`, which builds the installers for macOS, Linux and Windows into a
   draft GitHub Release (D-018). Check the draft, then publish it.

Nothing else runs on GitHub: pushes and pull requests are not checked, so `pnpm check` in step 4 is
the only gate. Signing and auto updates come later (D-P09).
