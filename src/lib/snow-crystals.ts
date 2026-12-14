export type SnowFlakeKind = "crystal" | "grain";

export type MastheadFlake = Readonly<{
  id: string;
  kind: SnowFlakeKind;
  xPct: number;
  yPct: number;
  size: number;
  driftX: number;
  fallY: number;
  rotateDeg: number;
  durationMs: number;
  delayMs: number;
  opacity: number;
}>;

/*
 * Crisp six-arm crystal geometry in a 24x24 viewBox: three intersecting axes
 * at 0/60/120 degrees plus paired 60-degree branch ticks on each arm. Drawn
 * with vector strokes so it reads cleanly at 10-16 px on every display without
 * competing with MonoLisa ASCII glyphs or looking like generic blurred dots.
 */
export const SNOW_CRYSTAL_PATHS = [
  "M12 3V21",
  "M4.21 7.5L19.79 16.5",
  "M19.79 7.5L4.21 16.5",
  "M9.7 5.7L12 7.2L14.3 5.7",
  "M9.7 18.3L12 16.8L14.3 18.3",
  "M5.5 11.4L7.8 9.6L7.5 6.8",
  "M18.5 12.6L16.2 14.4L16.5 17.2",
  "M16.5 6.8L16.2 9.6L18.5 11.4",
  "M7.5 17.2L7.8 14.4L5.5 12.6",
] as const;

/*
 * Sixteen staggered flakes distributed across the masthead width and upper
 * field so both wide "side" layouts and short mobile "around" bands show
 * visible crystals immediately on entry. Negative delays start several flakes
 * already in flight; every flake finishes within MAX_FLURRY_MS and rests.
 */
export const MAX_FLURRY_MS = 4500;

export const MASTHEAD_FLAKES: readonly MastheadFlake[] = [
  {
    id: "c1",
    kind: "crystal",
    xPct: 14,
    yPct: 18,
    size: 13,
    driftX: 14,
    fallY: 64,
    rotateDeg: 28,
    durationMs: 3600,
    delayMs: -900,
    opacity: 0.74,
  },
  {
    id: "g1",
    kind: "grain",
    xPct: 22,
    yPct: 28,
    size: 5,
    driftX: -10,
    fallY: 54,
    rotateDeg: 20,
    durationMs: 3200,
    delayMs: -500,
    opacity: 0.56,
  },
  {
    id: "c2",
    kind: "crystal",
    xPct: 34,
    yPct: 16,
    size: 12,
    driftX: -14,
    fallY: 60,
    rotateDeg: -34,
    durationMs: 3900,
    delayMs: -1100,
    opacity: 0.68,
  },
  {
    id: "g2",
    kind: "grain",
    xPct: 42,
    yPct: 24,
    size: 6,
    driftX: 12,
    fallY: 56,
    rotateDeg: 18,
    durationMs: 3500,
    delayMs: -200,
    opacity: 0.54,
  },
  {
    id: "c3",
    kind: "crystal",
    xPct: 50,
    yPct: 18,
    size: 14,
    driftX: 16,
    fallY: 68,
    rotateDeg: 32,
    durationMs: 4100,
    delayMs: -700,
    opacity: 0.78,
  },
  {
    id: "g3",
    kind: "grain",
    xPct: 54,
    yPct: 32,
    size: 5,
    driftX: -12,
    fallY: 56,
    rotateDeg: -24,
    durationMs: 3300,
    delayMs: 100,
    opacity: 0.46,
  },
  {
    id: "c4",
    kind: "crystal",
    xPct: 61,
    yPct: 14,
    size: 15,
    driftX: -16,
    fallY: 82,
    rotateDeg: -30,
    durationMs: 4200,
    delayMs: -1200,
    opacity: 0.76,
  },
  {
    id: "g4",
    kind: "grain",
    xPct: 66,
    yPct: 44,
    size: 6,
    driftX: 14,
    fallY: 64,
    rotateDeg: 25,
    durationMs: 3700,
    delayMs: -400,
    opacity: 0.54,
  },
  {
    id: "c5",
    kind: "crystal",
    xPct: 71,
    yPct: 8,
    size: 12,
    driftX: 18,
    fallY: 78,
    rotateDeg: 38,
    durationMs: 4000,
    delayMs: -800,
    opacity: 0.64,
  },
  {
    id: "g5",
    kind: "grain",
    xPct: 75,
    yPct: 28,
    size: 5,
    driftX: -11,
    fallY: 60,
    rotateDeg: -18,
    durationMs: 3400,
    delayMs: 250,
    opacity: 0.5,
  },
  {
    id: "c6",
    kind: "crystal",
    xPct: 79,
    yPct: 18,
    size: 16,
    driftX: -18,
    fallY: 88,
    rotateDeg: -36,
    durationMs: 4300,
    delayMs: -1000,
    opacity: 0.78,
  },
  {
    id: "g6",
    kind: "grain",
    xPct: 82,
    yPct: 50,
    size: 6,
    driftX: 13,
    fallY: 62,
    rotateDeg: 22,
    durationMs: 3600,
    delayMs: -150,
    opacity: 0.52,
  },
  {
    id: "c7",
    kind: "crystal",
    xPct: 86,
    yPct: 10,
    size: 13,
    driftX: 15,
    fallY: 76,
    rotateDeg: 26,
    durationMs: 3900,
    delayMs: 300,
    opacity: 0.68,
  },
  {
    id: "g7",
    kind: "grain",
    xPct: 89,
    yPct: 36,
    size: 5,
    driftX: -14,
    fallY: 58,
    rotateDeg: -28,
    durationMs: 3500,
    delayMs: -600,
    opacity: 0.48,
  },
  {
    id: "c8",
    kind: "crystal",
    xPct: 92,
    yPct: 22,
    size: 11,
    driftX: -12,
    fallY: 68,
    rotateDeg: -22,
    durationMs: 3800,
    delayMs: 200,
    opacity: 0.6,
  },
  {
    id: "c9",
    kind: "crystal",
    xPct: 68,
    yPct: 52,
    size: 12,
    driftX: 12,
    fallY: 70,
    rotateDeg: 30,
    durationMs: 3900,
    delayMs: -300,
    opacity: 0.62,
  },
] as const;
