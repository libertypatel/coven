import { describe, it, expect } from "vitest";
import { reverseString, isPalindrome } from "../utility4";

describe("utility4 - reverseString", () => {
  it("should correctly reverse a simple string", () => {
    expect(reverseString("hello")).toBe("olleh");
  });

  it("should correctly reverse a string with special characters", () => {
    expect(reverseString("a!b@c#")).toBe("#c@b!a");
  });
});

describe("utility4 - isPalindrome", () => {
  it("should identify palindromes", () => {
    expect(isPalindrome("racecar")).toBe(true);
  });

  it("should identify non-palindromes", () => {
    expect(isPalindrome("hello")).toBe(false);
  });
});
