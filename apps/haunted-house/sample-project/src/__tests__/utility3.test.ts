import { describe, it, expect } from "vitest";
import { findMaxValue } from "../utility3";

describe("utility3 - findMaxValue", () => {
  it("should correctly find the maximum value in an array", () => {
    expect(findMaxValue([1, 5, 3, 9, 2])).toBe(9);
  });

  it("should handle arrays with negative numbers", () => {
    expect(findMaxValue([-5, -2, -10])).toBe(-2);
  });

  it("should throw error for empty array", () => {
    expect(() => findMaxValue([])).toThrow("Array must be non-empty");
  });
});
