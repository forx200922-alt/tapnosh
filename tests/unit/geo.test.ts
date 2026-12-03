import { describe, expect, it } from "vitest";
import { haversineMeters } from "../../src/shared/geo";

describe("haversineMeters", () => {
  it("returns zero for the same point", () => {
    expect(haversineMeters(24.8607, 67.0011, 24.8607, 67.0011)).toBe(0);
  });

  it("returns the great-circle distance in metres", () => {
    expect(haversineMeters(0, 0, 0, 1)).toBeCloseTo(111_194.9, 0);
  });

  it("handles antipodal points without floating point overflow", () => {
    expect(haversineMeters(0, 0, 0, 180)).toBeCloseTo(20_015_086.8, 0);
  });
});
