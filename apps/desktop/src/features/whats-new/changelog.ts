import { z } from "zod";
import rawChangelog from "@repo/changelog.json";

const changeSchema = z.object({
  type: z.enum(["added", "changed", "fixed", "removed", "security"]),
  text: z.string().min(1),
});

const releaseSchema = z.object({
  version: z.string().regex(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/),
  date: z.iso.date(),
  title: z.string().min(1),
  changes: z.array(changeSchema).min(1),
});

export const changelogSchema = z.object({
  unreleased: z.array(changeSchema),
  releases: z.array(releaseSchema).min(1),
});

export type Change = z.infer<typeof changeSchema>;
export type Release = z.infer<typeof releaseSchema>;

export const changelog = changelogSchema.parse(rawChangelog);

export function latestRelease(): Release {
  const [latest] = changelog.releases;

  if (!latest) {
    throw new Error("changelog.json has no releases");
  }

  return latest;
}
