import { describe, it, expect } from "vitest";
import { isValidEmail } from "../utility1";

describe("utility1 - isValidEmail", () => {
  it("should return true for a valid email", () => {
    expect(isValidEmail("test@example.com")).toBe(true);
  });

  it("should return false for an invalid email", () => {
    expect(isValidEmail("notanemail")).toBe(false);
  });

  it("should return false for an empty string", () => {
    expect(isValidEmail("")).toBe(false);
  });
});
