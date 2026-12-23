import { describe, expect, it } from "vitest";
import { isValidVisitorName } from "./visitorName";

describe("visitor name validation", () => {
  it.each(["John", "John Peter", "John's", "O'Connor", "D'Souza", "ജോൺ പീറ്റർ"])(
    "accepts %s",
    (name) => {
      expect(isValidVisitorName(name)).toBe(true);
    },
  );

  it.each(["", "   ", "John123", "John!", "123"])("rejects %s", (name) => {
    expect(isValidVisitorName(name)).toBe(false);
  });
});
