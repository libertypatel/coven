import { describe, it, expect } from "vitest";
import { calculateFactorial } from "../utility2";

describe("utility2 - calculateFactorial", () => {
  it("should return 1 for 0 and 1", () => {
    expect(calculateFactorial(0)).toBe(1);
    expect(calculateFactorial(1)).toBe(1);
  });

  it("should correctly calculate factorial for small numbers", () => {
    expect(calculateFactorial(5)).toBe(120);
  });

  it("should correctly calculate factorial for another number", () => {
    expect(calculateFactorial(3)).toBe(6);
  });
});
