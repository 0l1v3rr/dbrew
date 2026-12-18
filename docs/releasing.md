# Releasing

Versions follow [semver](https://semver.org). Before 1.0, features bump the minor version and fixes
bump the patch. The `release` skill walks an agent through steps 2 to 4.

## One-Time Setup

- **Updater key (D-042).** The key pair lives in `~/.tauri/dbrew.key` (private, no password) and
  `~/.tauri/dbrew.key.pub` (public, also in `tauri.conf.json`). Keep a copy of the private key in a
  password manager: without it, installed apps can never update again.
- **GitHub secret.** `gh secret set TAURI_SIGNING_PRIVATE_KEY < ~/.tauri/dbrew.key`. The workflow
  passes an empty `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
- **Public repo.** The updater downloads `latest.json` and the installers without a login.

## Each Release

1. While working, every user-visible change adds an entry to `unreleased` in `changelog.json`:
   `{ "type": "added" | "changed" | "fixed" | "removed" | "security", "text": "..." }`.
2. To release, set the new `version` in the root `Cargo.toml` (`[workspace.package]`).
3. Move the `unreleased` entries into a new release at the top of `releases`, with today's date and
   a short title. Set `unreleased` back to `[]`.
4. `cargo check --workspace` (updates `Cargo.lock`), then `pnpm check`. Check that the README still
   matches the app.
5. Commit as `chore: release vX.Y.Z` and tag `vX.Y.Z`. The tag must match the version in
   `Cargo.toml`.
6. Push the commit, then the tag (`git push origin vX.Y.Z`). The tag starts
   `.github/workflows/release.yml`, which builds the installers for macOS (Apple silicon and
   Intel), Linux and Windows, signs the update files and uploads them with `latest.json` into a
   draft GitHub Release (D-018).
7. If the release adds store migrations, test the upgrade: install the previous release, add data,
   install the draft's build over it, check that connections, settings and saved passwords are
   still there.
8. Publish the draft on GitHub. Only then does `releases/latest/download/latest.json` point to it,
   and installed apps offer the update at their next start.

Nothing else runs on GitHub: pushes and pull requests are not checked, so `pnpm check` in step 4 is
the only gate. The apps are not signed by Apple or Microsoft yet (D-042).
