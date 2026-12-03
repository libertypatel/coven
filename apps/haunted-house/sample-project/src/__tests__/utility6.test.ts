import { describe, it, expect } from "vitest";
import { allEven } from "../utility6";

describe("utility6 - allEven", () => {
  it("should return true for an array of all even numbers", () => {
    expect(allEven([2, 4, 6, 8])).toBe(true);
  });

  it("should return false for an array with odd numbers", () => {
    expect(allEven([2, 4, 5, 8])).toBe(false);
  });

  it("should return true for an empty array", () => {
    expect(allEven([])).toBe(true);
  });
});
