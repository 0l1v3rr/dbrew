import { BrandMark } from "@/components/brand-mark.tsx";
import { EngineList } from "@/features/engines/engine-list.tsx";
import { latestRelease } from "@/features/whats-new/changelog.ts";
import { WhatsNew } from "@/features/whats-new/whats-new.tsx";

export function HomePage(): React.JSX.Element {
  return (
    <main className="mx-auto flex min-h-full max-w-2xl flex-col justify-center gap-8 p-8">
      <header className="flex items-center gap-4">
        <BrandMark variant="tile" className="size-16" />
        <div>
          <h1 className="flex items-baseline gap-2 text-3xl font-semibold tracking-tight">
            DBrew
            <span className="text-sm font-normal text-muted-foreground">
              v{latestRelease().version}
            </span>
          </h1>
          <p className="text-sm text-muted-foreground">
            A clean database client with a built-in MCP server
          </p>
        </div>
      </header>
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Engines</h2>
        <EngineList />
      </section>
      <WhatsNew release={latestRelease()} />
    </main>
  );
}
