import { describe, expect, it } from "vitest";
import { formatStatusCentimetersAsMeters, formatStatusInteger, formatStatusMeters } from "./status-bar-format";

describe("editor status bar formatting", () => {
  it("keeps ordinary metric and footprint values fixed-point", () => {
    expect(formatStatusMeters(12.345, 2)).toBe("12.35");
    expect(formatStatusCentimetersAsMeters(800, 1)).toBe("8.0");
    expect(formatStatusInteger(7)).toBe("7");
  });

  it("clamps extreme finite values so the status bar never shows scientific notation", () => {
    expect(formatStatusMeters(Number.MAX_VALUE, 2)).not.toMatch(/e[+-]/i);
    expect(formatStatusCentimetersAsMeters(Number.MAX_VALUE, 1)).not.toMatch(/e[+-]/i);
    expect(formatStatusInteger(Number.MAX_VALUE)).not.toMatch(/e[+-]/i);
    expect(formatStatusMeters(Number.MAX_VALUE, 2)).toBe("1000000000000000.00");
  });

  it("clamps negative corrupted stats to zero instead of showing negative dimensions", () => {
    expect(formatStatusMeters(-3, 2)).toBe("0.00");
    expect(formatStatusCentimetersAsMeters(-800, 1)).toBe("0.0");
    expect(formatStatusInteger(-5)).toBe("0");
  });

  it("falls back to zero for non-finite values", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(formatStatusMeters(value, 2)).toBe("0.00");
      expect(formatStatusInteger(value)).toBe("0");
    }
  });

  it("rejects corrupted digit counts without throwing RangeError", () => {
    for (const digits of [Number.NaN, Number.POSITIVE_INFINITY, -1, 101, 1.5]) {
      expect(formatStatusMeters(12.34, digits)).toBe("12.3");
      expect(formatStatusCentimetersAsMeters(800, digits)).toBe("8.0");
    }
  });
});
