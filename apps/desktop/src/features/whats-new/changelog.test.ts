import cargoToml from "@repo/Cargo.toml?raw";
import { describe, expect, it } from "vitest";
import { changelog, latestRelease } from "@/features/whats-new/changelog.ts";

const workspaceVersion = /\[workspace\.package\][^[]*?version\s*=\s*"([^"]+)"/.exec(cargoToml)?.[1];

describe("changelog.json", () => {
  it("has the app version as its latest release", () => {
    expect(latestRelease().version).toBe(workspaceVersion);
  });

  it("lists releases newest first", () => {
    const dates = changelog.releases.map((release) => release.date);

    expect(dates).toEqual([...dates].sort().reverse());
  });
});
