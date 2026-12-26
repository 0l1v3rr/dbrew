import { describe, expect, it } from "vitest";
import { generatePassword } from "@/lib/generate-password.ts";

describe("generatePassword", () => {
  it("has every kind of character and none that needs escaping", () => {
    for (let count = 0; count < 200; count += 1) {
      const password = generatePassword();

      expect(password).toMatch(/^[A-Za-z0-9_]{24}$/);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[0-9]/);
      expect(password).toContain("_");
    }
  });

  it("never gives the same password twice", () => {
    const passwords = new Set(Array.from({ length: 200 }, generatePassword));

    expect(passwords.size).toBe(200);
  });
});
