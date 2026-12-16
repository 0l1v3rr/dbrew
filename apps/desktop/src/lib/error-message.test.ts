import { describe, expect, it } from "vitest";
import { errorMessage } from "@/lib/error-message.ts";

describe("errorMessage", () => {
  it.each([
    ["an Error", new Error("disk full"), "disk full"],
    ["a command error", { message: "host is required" }, "host is required"],
    ["a string", "timeout", "timeout"],
  ])("reads the message of %s", (_kind, error, expected) => {
    expect(errorMessage(error)).toBe(expected);
  });
});
