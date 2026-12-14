import { describe, expect, test } from "bun:test";
import { SNOW_CRYSTAL_PATHS, SNOW_FLAKES, SNOW_STAR_PATHS } from "./snow-crystals";

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));

  while (y !== 0) {
    const next = x % y;
    x = y;
    y = next;
  }

  return x;
}

describe("snow crystals", () => {
  test("defines crisp six-arm crystal geometry and depth-stratified non-syncing flakes", () => {
    expect(SNOW_STAR_PATHS).toHaveLength(3);
    expect(SNOW_CRYSTAL_PATHS.length).toBeGreaterThanOrEqual(9);
    expect(SNOW_FLAKES.length).toBeGreaterThanOrEqual(20);

    const mobileFlakes = SNOW_FLAKES.filter(flake => !flake.desktopOnly);
    expect(mobileFlakes.length).toBeGreaterThanOrEqual(12);
    expect(mobileFlakes.length).toBeLessThanOrEqual(20);

    const ids = new Set(SNOW_FLAKES.map(flake => flake.id));
    expect(ids.size).toBe(SNOW_FLAKES.length);

    for (const flake of SNOW_FLAKES) {
      expect(flake.xPct).toBeGreaterThanOrEqual(3);
      expect(flake.xPct).toBeLessThanOrEqual(97);
      expect(flake.size).toBeGreaterThanOrEqual(6);
      expect(flake.fallMs).toBeGreaterThanOrEqual(9000);
      expect(flake.fallDelayMs).toBeLessThan(0);
      expect(Math.abs(flake.fallDelayMs)).toBeLessThan(flake.fallMs);
      expect(flake.swayMs).toBeGreaterThanOrEqual(3000);
      expect(flake.opacity).toBeGreaterThan(0);
      expect(flake.opacity).toBeLessThanOrEqual(0.8);
      // Avoid 1:1 or simple integer sync between fall and sway periods (in 100ms units).
      expect(gcd(flake.fallMs / 100, flake.swayMs / 100)).toBe(1);
    }
  });
});
