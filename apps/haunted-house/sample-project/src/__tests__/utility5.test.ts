import { describe, it, expect } from "vitest";
import { countOccurrences } from "../utility5";

describe("utility5 - countOccurrences", () => {
  it("should throw error for an empty substring", () => {
    expect(() => countOccurrences("hello world", "")).toThrow("Substring cannot be empty");
  });

  it("should correctly count occurrences", () => {
    expect(countOccurrences("hello hello world", "hello")).toBe(2);
  });

  it("should handle substring not found in text", () => {
    expect(countOccurrences("hello world", "xyz")).toBe(0);
  });
});
