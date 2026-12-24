import { mockIPC } from "@tauri-apps/api/mocks";
import { vi } from "vitest";

type CommandHandler = (args: unknown) => unknown;

export function mockCommands(handlers: Record<string, CommandHandler>): void {
  vi.stubGlobal("isTauri", true);
  mockIPC(
    (command, args) => {
      const handler = handlers[command];

      if (!handler) {
        throw new Error(`Unexpected command in test: ${command}`);
      }

      return handler(args);
    },
    { shouldMockEvents: true },
  );
}
