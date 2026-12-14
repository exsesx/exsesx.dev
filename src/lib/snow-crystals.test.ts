import { describe, expect, test } from "bun:test";
import { MASTHEAD_FLAKES, MAX_FLURRY_MS, SNOW_CRYSTAL_PATHS } from "./snow-crystals";

describe("masthead snow crystals", () => {
  test("defines deterministic six-arm crystal geometry and finite flurry bounds", () => {
    expect(SNOW_CRYSTAL_PATHS.length).toBeGreaterThanOrEqual(3);
    expect(MASTHEAD_FLAKES.length).toBeGreaterThanOrEqual(6);
    expect(MASTHEAD_FLAKES.length).toBeLessThanOrEqual(18);

    const ids = new Set(MASTHEAD_FLAKES.map(flake => flake.id));
    expect(ids.size).toBe(MASTHEAD_FLAKES.length);

    let inFlightAtStart = 0;

    for (const flake of MASTHEAD_FLAKES) {
      expect(flake.xPct).toBeGreaterThan(0);
      expect(flake.xPct).toBeLessThan(100);
      expect(flake.yPct).toBeGreaterThan(0);
      expect(flake.yPct).toBeLessThan(80);
      expect(flake.durationMs).toBeGreaterThan(0);
      expect(flake.durationMs + flake.delayMs).toBeLessThanOrEqual(MAX_FLURRY_MS);
      expect(flake.opacity).toBeGreaterThan(0);
      expect(flake.opacity).toBeLessThanOrEqual(1);

      if (flake.delayMs < 0) {
        inFlightAtStart += 1;
      }
    }

    expect(inFlightAtStart).toBeGreaterThanOrEqual(3);
  });
});
