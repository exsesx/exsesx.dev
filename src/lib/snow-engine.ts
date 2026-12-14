/*
 * December snow, loaded on demand by SnowLayer. Flakes fall through the
 * viewport on one fixed canvas; the nearer ones can settle on the top edges
 * of the page's block surfaces and melt away slowly. Each pile is its own
 * small canvas placed in the page, so the browser scrolls it with the element
 * it sits on, and it is redrawn only when its shape has visibly changed. A
 * frame is a clear and a few dozen drawImage calls for the flakes.
 */

// Tunables. Lengths are CSS px, speeds px per second, times seconds unless noted.

// How many flakes: per million CSS px² of viewport (about 20 on a phone).
const FLAKES_PER_MEGAPIXEL = 60;
const MIN_FLAKES = 12;
const MAX_FLAKES = 90;

// Depth runs from 0 (far) to 1 (near) and sets size, speed, and opacity.
// Above 1 the bias favors far flakes, which keeps the field quiet.
const DEPTH_BIAS = 1.6;
const FLAKE_RADIUS_MIN = 1;
const FLAKE_RADIUS_MAX = 3.5;
const FALL_SPEED_MIN = 16;
const FALL_SPEED_MAX = 52;
const FLAKE_OPACITY_MIN = 0.28;
const FLAKE_OPACITY_MAX = 0.7;
const LIGHT_FLAKE_OPACITY_SCALE = 0.9;

// Drift: a slow shared wind plus each flake's own sway.
const WIND_SPEED = 12;
const SWAY_AMPLITUDE_MIN = 3;
const SWAY_AMPLITUDE_MAX = 12;
const SWAY_RATE_MIN = 0.4;
const SWAY_RATE_MAX = 1.1;

// A background tab or a long task never moves flakes further than this.
const MAX_FRAME_SECONDS = 0.05;

// Settling. Only flakes at least this near can land, and only some do.
const SETTLE_MIN_DEPTH = 0.45;
const SETTLE_CHANCE = 0.5;
// A landed flake adds its own area times this to the pile.
const PILE_GROWTH = 1.5;
const PILE_BIN_WIDTH = 3;
const PILE_MAX_HEIGHT = 5.5;
// Neighbor bins may differ by this much before snow slides to the lower one.
const PILE_MAX_STEP = 0.6;
const PILE_RELAX_RATE = 0.5;
// Melting removes a fixed amount plus a share of the height, so piles level
// off a little below the cap instead of growing for as long as the tab is open.
const MELT_PER_SECOND = 0.004;
const MELT_SHARE_PER_SECOND = 0.004;
// Bins on each side of the landing bin that share a landed flake, in a bell
// shape, so neighboring landings merge into one soft blanket.
const DEPOSIT_SPREAD = 6;
// A pile below this height is gone, and its canvas with it.
const PILE_MIN_VISIBLE_HEIGHT = 0.05;
// A settling pile counts as at rest once no bin moves more than this in a step.
const PILE_SETTLED_CHANGE = 0.002;
// At rest a pile only melts, in steps this far apart (ms).
const PILE_IDLE_STEP_MS = 1000;
// A pile is redrawn once its shape has changed this much, at most this often (ms).
const PILE_REDRAW_MIN_CHANGE = 0.25;
const PILE_REDRAW_INTERVAL_MS = 50;
// Room above the element's top edge in a pile canvas: the cap plus the edge line.
const PILE_CANVAS_HEADROOM = PILE_MAX_HEIGHT + 2;

// Colors per theme. White vanishes on the light paper background, so light
// flakes are solid cool gray-blue dots, and light piles a pale cool fill with
// a thin edge line. One color per sprite, so a flake never reads as a ring.
const DARK_SPRITE_STOPS: Array<[number, string]> = [
  [0, "rgba(255, 255, 255, 1)"],
  [0.45, "rgba(255, 255, 255, 0.75)"],
  [1, "rgba(255, 255, 255, 0)"],
];
const LIGHT_SPRITE_STOPS: Array<[number, string]> = [
  [0, "rgba(138, 158, 186, 1)"],
  [0.45, "rgba(138, 158, 186, 0.75)"],
  [1, "rgba(138, 158, 186, 0)"],
];
const DARK_PILE_FILL = "rgba(236, 241, 248, 0.82)";
const LIGHT_PILE_FILL = "rgba(222, 230, 242, 0.96)";
const LIGHT_PILE_EDGE = "rgba(112, 134, 164, 0.5)";
const PILE_EDGE_MIN_HEIGHT = 0.4;

// Surfaces snow may settle on, from markers the page already renders: project
// pictures, and the blog's code blocks, callouts, diagrams, and framed figures.
// Scoped to the main content, so the header and popups never collect snow.
const LEDGE_SELECTOR = [
  ".project-media-frame",
  "figure[data-rehype-pretty-code-figure]",
  ".blog-callout",
  ".blog-mermaid",
  ".blog-figure:not(.blog-figure--intrinsic) :is(img, video)",
]
  .map(selector => `#main-content ${selector}`)
  .join(", ");
const LEDGE_MIN_WIDTH = 48;
const LEDGE_MIN_HEIGHT = 24;

// Ledges are found and measured on timers, never every frame.
const LEDGE_SCAN_INTERVAL_MS = 1000;
const LEDGE_MEASURE_INTERVAL_MS = 500;
// Ledges this close to the viewport count as visible, so they are measured
// before snow can reach them.
const LEDGE_VISIBILITY_MARGIN = "25% 0px";

// A height-only resize of the flake canvas reallocates once it holds this long (ms).
const CANVAS_HEIGHT_SETTLE_MS = 250;

const MAX_PIXEL_RATIO = 2;
const SPRITE_SIZE = 64;
const EDGE_MARGIN = 16;

type Flake = {
  x: number;
  y: number;
  radius: number;
  speed: number;
  opacity: number;
  windFactor: number;
  swayAmplitude: number;
  swayPhase: number;
  swayRate: number;
  canSettle: boolean;
};

type Ledge = {
  element: Element;
  isNearViewport: boolean;
  needsMeasure: boolean;
  needsProfile: boolean;
  // Flake-canvas space, for the settle check.
  left: number;
  width: number;
  documentTop: number;
  // Pile-container space, for placing the pile canvas.
  pageLeft: number;
  pageTop: number;
  binWidth: number;
  // Snow height per bin, the most each bin may hold, and how far the element's
  // rounded top corners drop below its top edge there.
  heights: Float32Array;
  caps: Float32Array;
  drops: Float32Array;
  deepestDrop: number;
  peak: number;
  lastSimulatedAt: number;
  // Settling runs every frame after a landing until the pile stops moving;
  // after that only a slow melt step runs.
  isSettling: boolean;
  needsDraw: boolean;
  changeSinceDraw: number;
  lastDrawnAt: number;
  pileCanvas: HTMLCanvasElement | null;
  pileTransform: string;
};

// A raised cosine over the spread, normalized to 1: a bell that reaches zero
// just past its last bin, so a landing leaves no step at its edges.
const DEPOSIT_WEIGHTS = (() => {
  const weights = Array.from(
    { length: DEPOSIT_SPREAD * 2 + 1 },
    (_, index) => 1 + Math.cos((Math.PI * (index - DEPOSIT_SPREAD)) / (DEPOSIT_SPREAD + 1)),
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);

  return weights.map(weight => weight / total);
})();

function lerp(from: number, to: number, amount: number) {
  return from + (to - from) * amount;
}

function randomBetween(min: number, max: number) {
  return lerp(min, max, Math.random());
}

function createSprite(isDark: boolean) {
  const sprite = document.createElement("canvas");
  const context = sprite.getContext("2d");
  const center = SPRITE_SIZE / 2;

  sprite.width = SPRITE_SIZE;
  sprite.height = SPRITE_SIZE;

  if (context === null) {
    return sprite;
  }

  const gradient = context.createRadialGradient(center, center, 0, center, center, center);

  for (const [offset, color] of isDark ? DARK_SPRITE_STOPS : LIGHT_SPRITE_STOPS) {
    gradient.addColorStop(offset, color);
  }

  context.fillStyle = gradient;
  context.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

  return sprite;
}

function createFlake(width: number, height: number, isRespawn: boolean): Flake {
  const depth = Math.random() ** DEPTH_BIAS;
  const radius = lerp(FLAKE_RADIUS_MIN, FLAKE_RADIUS_MAX, depth);

  return {
    x: randomBetween(-EDGE_MARGIN, width + EDGE_MARGIN),
    y: isRespawn ? -radius - Math.random() * EDGE_MARGIN : randomBetween(-radius, height),
    radius,
    speed: lerp(FALL_SPEED_MIN, FALL_SPEED_MAX, depth) * randomBetween(0.85, 1.15),
    opacity: lerp(FLAKE_OPACITY_MIN, FLAKE_OPACITY_MAX, depth),
    windFactor: lerp(0.4, 1, depth),
    swayAmplitude: lerp(SWAY_AMPLITUDE_MIN, SWAY_AMPLITUDE_MAX, depth) * randomBetween(0.6, 1),
    swayPhase: Math.random() * Math.PI * 2,
    swayRate: randomBetween(SWAY_RATE_MIN, SWAY_RATE_MAX),
    canSettle: depth >= SETTLE_MIN_DEPTH,
  };
}

function getTargetFlakeCount(width: number, height: number) {
  const count = Math.round(((width * height) / 1_000_000) * FLAKES_PER_MEGAPIXEL);

  return Math.min(MAX_FLAKES, Math.max(MIN_FLAKES, count));
}

// Two slow, unrelated waves, so the wind wanders instead of pulsing.
function getWind(time: number) {
  return WIND_SPEED * (0.6 * Math.sin(time * 0.05) + 0.4 * Math.sin(time * 0.13 + 1.3));
}

function parseRadius(value: string, width: number) {
  const radius = Number.parseFloat(value);

  if (!Number.isFinite(radius)) {
    return 0;
  }

  return value.trim().endsWith("%") ? (radius / 100) * width : radius;
}

// A clipping parent's rounded corner clips the element too: a project frame
// fills a rounded, overflow-hidden wrapper and has no radius of its own.
function readTopRadii(element: Element, width: number) {
  const style = getComputedStyle(element);
  let left = parseRadius(style.borderTopLeftRadius, width);
  let right = parseRadius(style.borderTopRightRadius, width);
  const parent = element.parentElement;

  if (parent !== null) {
    const parentStyle = getComputedStyle(parent);

    if (parentStyle.overflowX !== "visible" || parentStyle.overflowY !== "visible") {
      left = Math.max(left, parseRadius(parentStyle.borderTopLeftRadius, width));
      right = Math.max(right, parseRadius(parentStyle.borderTopRightRadius, width));
    }
  }

  return { left: Math.min(left, width / 2), right: Math.min(right, width / 2) };
}

// How far a rounded corner of the given radius sits below the top edge at
// distance x from the side, and how much snow a bin there can hold: none at
// the very corner, the full cap where the edge turns flat.
function getCornerProfile(x: number, radius: number) {
  if (radius <= 0 || x >= radius) {
    return { drop: 0, flatness: 1 };
  }

  const fromCenter = radius - x;
  const drop = radius - Math.sqrt(radius * radius - fromCenter * fromCenter);
  const progress = x / radius;

  return { drop, flatness: progress * progress };
}

function createLedge(element: Element, now: number): Ledge {
  return {
    element,
    isNearViewport: false,
    needsMeasure: true,
    needsProfile: true,
    left: 0,
    width: 0,
    documentTop: 0,
    pageLeft: 0,
    pageTop: 0,
    binWidth: PILE_BIN_WIDTH,
    heights: new Float32Array(0),
    caps: new Float32Array(0),
    drops: new Float32Array(0),
    deepestDrop: 0,
    peak: 0,
    lastSimulatedAt: now,
    isSettling: false,
    needsDraw: false,
    changeSinceDraw: 0,
    lastDrawnAt: 0,
    pileCanvas: null,
    pileTransform: "",
  };
}

function rebuildProfile(ledge: Ledge) {
  const binCount = Math.max(1, Math.round(ledge.width / PILE_BIN_WIDTH));
  const binWidth = ledge.width / binCount;
  const radii = readTopRadii(ledge.element, ledge.width);
  const previous = ledge.heights;
  const heights = new Float32Array(binCount);
  const caps = new Float32Array(binCount);
  const drops = new Float32Array(binCount);
  let deepestDrop = 0;
  let peak = 0;

  for (let index = 0; index < binCount; index++) {
    const x = (index + 0.5) * binWidth;
    const leftCorner = getCornerProfile(x, radii.left);
    const rightCorner = getCornerProfile(ledge.width - x, radii.right);
    const cap = PILE_MAX_HEIGHT * Math.min(leftCorner.flatness, rightCorner.flatness);

    caps[index] = cap;
    drops[index] = Math.max(leftCorner.drop, rightCorner.drop);
    deepestDrop = Math.max(deepestDrop, drops[index]);

    // Keep what had settled when the element only changed width.
    if (previous.length > 0) {
      const previousIndex = Math.min(previous.length - 1, Math.floor((index / binCount) * previous.length));

      heights[index] = Math.min(cap, previous[previousIndex]);
      peak = Math.max(peak, heights[index]);
    }
  }

  ledge.binWidth = binWidth;
  ledge.heights = heights;
  ledge.caps = caps;
  ledge.drops = drops;
  ledge.deepestDrop = deepestDrop;
  ledge.peak = peak;
  ledge.needsProfile = false;
}

// Measures in two spaces: the flake canvas's, which stops short of the
// viewport edges (see .snow-layer), and the pile container's, which scrolls
// with the page. Returns whether the bins were rebuilt.
function measureLedge(ledge: Ledge, scrollY: number, flakeOrigin: DOMRect, pileOrigin: DOMRect) {
  const rect = ledge.element.getBoundingClientRect();

  ledge.needsMeasure = false;

  if (rect.width < LEDGE_MIN_WIDTH || rect.height < LEDGE_MIN_HEIGHT) {
    ledge.width = 0;

    return false;
  }

  if (Math.abs(rect.width - ledge.width) > 0.5) {
    ledge.needsProfile = true;
  }

  ledge.left = rect.left - flakeOrigin.left;
  ledge.width = rect.width;
  ledge.documentTop = rect.top - flakeOrigin.top + scrollY;
  ledge.pageLeft = rect.left - pileOrigin.left;
  ledge.pageTop = rect.top - pileOrigin.top;

  if (!ledge.needsProfile) {
    return false;
  }

  rebuildProfile(ledge);

  return true;
}

function deposit(ledge: Ledge, binIndex: number, flakeRadius: number) {
  const volume = Math.PI * flakeRadius * flakeRadius * PILE_GROWTH;
  const { heights, caps } = ledge;

  for (let offset = -DEPOSIT_SPREAD; offset <= DEPOSIT_SPREAD; offset++) {
    const index = binIndex + offset;

    if (index < 0 || index >= heights.length) {
      continue;
    }

    const weight = DEPOSIT_WEIGHTS[offset + DEPOSIT_SPREAD];

    heights[index] = Math.min(caps[index], heights[index] + (volume * weight) / ledge.binWidth);
    ledge.peak = Math.max(ledge.peak, heights[index]);
  }

  ledge.isSettling = true;
  ledge.needsDraw = true;
}

// Melts by the exact solution of dh/dt = -(MELT_PER_SECOND + MELT_SHARE_PER_SECOND * h),
// so a ledge that was offscreen for minutes catches up in one step. Then
// moves snow from steep steps to the lower side, alternating sweep direction
// so piles do not lean, and lets it slide off the ends. Returns the largest
// change to any bin, which tells when the pile has come to rest.
function simulatePile(ledge: Ledge, elapsed: number, sweepForward: boolean) {
  const { heights, caps } = ledge;
  const decay = Math.exp(-MELT_SHARE_PER_SECOND * elapsed);
  const floor = MELT_PER_SECOND / MELT_SHARE_PER_SECOND;
  const last = heights.length - 1;
  let largestChange = 0;
  let peak = 0;

  for (let index = 0; index <= last; index++) {
    const melted = Math.max(0, (heights[index] + floor) * decay - floor);

    largestChange = Math.max(largestChange, heights[index] - melted);
    heights[index] = melted;
  }

  for (let step = 0; step < last; step++) {
    const index = sweepForward ? step : last - 1 - step;
    const difference = heights[index] - heights[index + 1];
    const excess = Math.abs(difference) - PILE_MAX_STEP;

    if (excess <= 0) {
      continue;
    }

    const moved = excess * 0.5 * PILE_RELAX_RATE;

    heights[index] -= moved * Math.sign(difference);
    heights[index + 1] += moved * Math.sign(difference);
    largestChange = Math.max(largestChange, moved);
  }

  const spillFirst = Math.max(0, heights[0] - PILE_MAX_STEP) * 0.5 * PILE_RELAX_RATE;
  const spillLast = Math.max(0, heights[last] - PILE_MAX_STEP) * 0.5 * PILE_RELAX_RATE;

  heights[0] -= spillFirst;
  heights[last] -= spillLast;
  largestChange = Math.max(largestChange, spillFirst, spillLast);

  for (let index = 0; index <= last; index++) {
    heights[index] = Math.min(caps[index], heights[index]);
    peak = Math.max(peak, heights[index]);
  }

  ledge.peak = peak;

  return largestChange;
}

// Continues the path from the top of bin `first` to the top of bin `last`,
// along a curve that passes between the bins and bends at each one, so the
// surface has no corners.
function traceSurface(context: CanvasRenderingContext2D, ledge: Ledge, top: number, first: number, last: number) {
  const { heights, drops, binWidth } = ledge;

  for (let index = first + 1; index < last; index++) {
    const x = (index + 0.5) * binWidth;
    const y = top + drops[index] - heights[index];
    const nextY = top + drops[index + 1] - heights[index + 1];

    context.quadraticCurveTo(x, y, x + binWidth / 2, (y + nextY) / 2);
  }

  if (last > first) {
    context.lineTo((last + 0.5) * binWidth, top + drops[last] - heights[last]);
  }
}

// Draws in the pile canvas's own space: x from the element's left edge, and
// the element's top edge PILE_CANVAS_HEADROOM below the canvas top.
function drawPile(context: CanvasRenderingContext2D, ledge: Ledge, isDark: boolean) {
  const { heights, drops, binWidth } = ledge;
  const top = PILE_CANVAS_HEADROOM;
  const last = heights.length - 1;

  context.clearRect(0, 0, ledge.width, Math.ceil(PILE_CANVAS_HEADROOM + ledge.deepestDrop + 1));
  context.beginPath();
  context.moveTo(0, top + drops[0]);
  context.lineTo(binWidth / 2, top + drops[0] - heights[0]);
  traceSurface(context, ledge, top, 0, last);
  context.lineTo(ledge.width, top + drops[last]);

  // Back along the element's own top edge, rounded corners included.
  for (let index = drops.length - 1; index >= 0; index--) {
    context.lineTo((index + 0.5) * binWidth, top + drops[index]);
  }

  context.closePath();
  context.fillStyle = isDark ? DARK_PILE_FILL : LIGHT_PILE_FILL;
  context.fill();

  if (isDark) {
    return;
  }

  // The edge line runs only where there is snow, never along a bare border.
  context.beginPath();

  let runStart = -1;

  for (let index = 0; index <= last + 1; index++) {
    const hasSnow = index <= last && heights[index] >= PILE_EDGE_MIN_HEIGHT;

    if (hasSnow && runStart === -1) {
      runStart = index;
      context.moveTo((index + 0.5) * binWidth, top + drops[index] - heights[index]);
    } else if (!hasSnow && runStart !== -1) {
      traceSurface(context, ledge, top, runStart, index - 1);
      runStart = -1;
    }
  }

  context.strokeStyle = LIGHT_PILE_EDGE;
  context.lineWidth = 1;
  context.stroke();
}

function getPixelRatio() {
  return Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
}

/**
 * Starts the snow: flakes on the fixed canvas, piles on small canvases the
 * engine adds to pileContainer. Returns a function that stops it, removes
 * every listener, observer, and pile canvas, and clears the flake canvas.
 */
export function startSnow(canvas: HTMLCanvasElement, pileContainer: HTMLElement) {
  const maybeContext = canvas.getContext("2d");

  if (maybeContext === null) {
    return () => undefined;
  }

  // Narrowed once here, so the hoisted helpers below see a non-null context.
  const context = maybeContext;
  const root = document.documentElement;
  const ledges = new Map<Element, Ledge>();
  const visibleLedges: Ledge[] = [];
  let flakes: Flake[] = [];
  // The flake canvas's backing store in CSS px. While a height-only resize
  // waits to settle, height keeps the live store's value and the browser
  // stretches the bitmap to the new box.
  let width = 0;
  let height = 0;
  let pixelRatio = 0;
  let origin = canvas.getBoundingClientRect();
  let isDark = root.classList.contains("dark");
  let sprite = createSprite(isDark);
  let frameId = 0;
  let lastFrameAt = 0;
  let nextScanAt = 0;
  let nextMeasureAt = 0;
  let time = 0;
  let sweepForward = true;
  let heightSettleTimer = 0;

  const visibilityObserver = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        const ledge = ledges.get(entry.target);

        if (ledge !== undefined) {
          ledge.isNearViewport = entry.isIntersecting;
          ledge.needsMeasure = entry.isIntersecting;
        }
      }
    },
    { rootMargin: LEDGE_VISIBILITY_MARGIN },
  );

  function removePile(ledge: Ledge) {
    ledge.heights.fill(0);
    ledge.peak = 0;
    ledge.isSettling = false;
    ledge.needsDraw = false;
    ledge.changeSinceDraw = 0;
    ledge.pileCanvas?.remove();
    ledge.pileCanvas = null;
    ledge.pileTransform = "";
  }

  function removeLedge(ledge: Ledge) {
    visibilityObserver.unobserve(ledge.element);
    ledge.pileCanvas?.remove();
    ledges.delete(ledge.element);
  }

  function scanLedges(now: number) {
    const found = new Set(document.querySelectorAll(LEDGE_SELECTOR));

    for (const ledge of ledges.values()) {
      if (!found.has(ledge.element)) {
        removeLedge(ledge);
      }
    }

    for (const element of found) {
      if (!ledges.has(element)) {
        ledges.set(element, createLedge(element, now));
        visibilityObserver.observe(element);
      }
    }
  }

  // Moved only when the ledge is measured. Between measurements the browser
  // scrolls the pile with the page, on the compositor where it scrolls there.
  function placePile(ledge: Ledge) {
    if (ledge.pileCanvas === null) {
      return;
    }

    const transform = `translate(${ledge.pageLeft}px, ${ledge.pageTop - PILE_CANVAS_HEADROOM}px)`;

    if (transform !== ledge.pileTransform) {
      ledge.pileCanvas.style.transform = transform;
      ledge.pileTransform = transform;
    }
  }

  function sizePile(ledge: Ledge) {
    const pileCanvas = ledge.pileCanvas;

    if (pileCanvas === null) {
      return;
    }

    const pileRatio = getPixelRatio();
    const pileHeight = Math.ceil(PILE_CANVAS_HEADROOM + ledge.deepestDrop + 1);

    pileCanvas.width = Math.round(ledge.width * pileRatio);
    pileCanvas.height = Math.round(pileHeight * pileRatio);
    pileCanvas.style.width = `${ledge.width}px`;
    pileCanvas.style.height = `${pileHeight}px`;
    pileCanvas.getContext("2d")?.setTransform(pileRatio, 0, 0, pileRatio, 0, 0);
    ledge.needsDraw = true;
  }

  function renderPile(ledge: Ledge, now: number) {
    if (ledge.pileCanvas === null) {
      ledge.pileCanvas = document.createElement("canvas");
      sizePile(ledge);
      placePile(ledge);
      pileContainer.append(ledge.pileCanvas);
    }

    const pileContext = ledge.pileCanvas.getContext("2d");

    if (pileContext !== null) {
      drawPile(pileContext, ledge, isDark);
    }

    ledge.needsDraw = false;
    ledge.changeSinceDraw = 0;
    ledge.lastDrawnAt = now;
  }

  // Cheap for a bare ledge and for one at rest: a settled pile only melts, on
  // a slow step, and is redrawn only once that adds up to a visible change.
  function updatePile(ledge: Ledge, now: number) {
    const isMeltStepDue = now - ledge.lastSimulatedAt >= PILE_IDLE_STEP_MS;

    if (ledge.peak === 0 && !ledge.isSettling) {
      if (isMeltStepDue) {
        ledge.lastSimulatedAt = now;
      }

      return;
    }

    if (ledge.isSettling || isMeltStepDue) {
      const change = simulatePile(ledge, Math.max(0, (now - ledge.lastSimulatedAt) / 1000), sweepForward);

      ledge.lastSimulatedAt = now;
      ledge.changeSinceDraw += change;

      if (ledge.isSettling && change < PILE_SETTLED_CHANGE) {
        ledge.isSettling = false;
        // Draw the resting shape exactly, whatever the threshold.
        ledge.needsDraw ||= ledge.changeSinceDraw > 0;
      }

      if (!ledge.isSettling && ledge.peak < PILE_MIN_VISIBLE_HEIGHT) {
        removePile(ledge);

        return;
      }
    }

    const isDrawDue = ledge.needsDraw || ledge.changeSinceDraw >= PILE_REDRAW_MIN_CHANGE;

    if (isDrawDue && now - ledge.lastDrawnAt >= PILE_REDRAW_INTERVAL_MS) {
      renderPile(ledge, now);
    }
  }

  function updateLedges(now: number, scrollY: number) {
    const shouldMeasureAll = now >= nextMeasureAt;
    let pileOrigin: DOMRect | null = null;

    if (now >= nextScanAt) {
      scanLedges(now);
      nextScanAt = now + LEDGE_SCAN_INTERVAL_MS;
    }

    if (shouldMeasureAll) {
      nextMeasureAt = now + LEDGE_MEASURE_INTERVAL_MS;
    }

    visibleLedges.length = 0;

    for (const ledge of ledges.values()) {
      // A route change removes elements between scans; their piles go at once
      // so a pile never outlives its element or stretches the page.
      if (!ledge.element.isConnected) {
        removeLedge(ledge);
        continue;
      }

      // A pile far from the viewport still follows a reflow, so it never
      // hangs past the end of a page that got shorter.
      const isFarPileToMove = !ledge.isNearViewport && ledge.pileCanvas !== null && ledge.needsMeasure;

      if (!ledge.isNearViewport && !isFarPileToMove) {
        continue;
      }

      if (shouldMeasureAll || ledge.needsMeasure) {
        pileOrigin ??= pileContainer.getBoundingClientRect();

        if (measureLedge(ledge, scrollY, origin, pileOrigin)) {
          sizePile(ledge);
        }

        placePile(ledge);
      }

      if (ledge.width === 0) {
        removePile(ledge);
        continue;
      }

      if (!ledge.isNearViewport) {
        continue;
      }

      updatePile(ledge, now);
      visibleLedges.push(ledge);
    }

    sweepForward = !sweepForward;
  }

  // Did the flake fall through a pile's surface this frame? Only its own fall
  // counts, so scrolling a surface up into the snow does not scoop flakes.
  function tryToSettle(flake: Flake, x: number, fallen: number, scrollY: number) {
    for (const ledge of visibleLedges) {
      const offset = x - ledge.left;

      if (offset < 0 || offset >= ledge.width) {
        continue;
      }

      const binIndex = Math.min(ledge.heights.length - 1, Math.floor(offset / ledge.binWidth));
      const surface = ledge.documentTop - scrollY + ledge.drops[binIndex] - ledge.heights[binIndex];
      const crossed = flake.y >= surface && flake.y - fallen < surface;

      if (!crossed || surface < 0 || surface > height) {
        continue;
      }

      if (Math.random() < SETTLE_CHANCE) {
        deposit(ledge, binIndex, flake.radius);

        return true;
      }
    }

    return false;
  }

  function drawFrame(now: number) {
    frameId = window.requestAnimationFrame(drawFrame);

    const elapsed = Math.min(Math.max(0, (now - lastFrameAt) / 1000), MAX_FRAME_SECONDS);
    const scrollY = window.scrollY;

    lastFrameAt = now;
    time += elapsed;
    updateLedges(now, scrollY);

    const wind = getWind(time);
    const opacityScale = isDark ? 1 : LIGHT_FLAKE_OPACITY_SCALE;

    context.clearRect(0, 0, width, height);

    for (let index = 0; index < flakes.length; index++) {
      const flake = flakes[index];
      const fallen = flake.speed * elapsed;

      flake.y += fallen;
      flake.x += wind * flake.windFactor * elapsed;

      const x = flake.x + Math.sin(flake.swayPhase + time * flake.swayRate) * flake.swayAmplitude;

      // Flakes only ever fall, so one past the bottom starts over at the top.
      // That covers a canvas that got shorter, too.
      const isLanded = flake.canSettle && tryToSettle(flake, x, fallen, scrollY);

      if (isLanded || flake.y - flake.radius > height) {
        flakes[index] = createFlake(width, height, true);
        continue;
      }

      if (flake.x < -EDGE_MARGIN) {
        flake.x += width + EDGE_MARGIN * 2;
      } else if (flake.x > width + EDGE_MARGIN) {
        flake.x -= width + EDGE_MARGIN * 2;
      }

      context.globalAlpha = flake.opacity * opacityScale;
      context.drawImage(sprite, x - flake.radius, flake.y - flake.radius, flake.radius * 2, flake.radius * 2);
    }

    context.globalAlpha = 1;
  }

  // Setting canvas.width or height reallocates and clears the backing store.
  function reallocate() {
    const box = canvas.getBoundingClientRect();
    const nextPixelRatio = getPixelRatio();
    const isWidthOrRatioChange = box.width !== width || nextPixelRatio !== pixelRatio;

    window.clearTimeout(heightSettleTimer);
    heightSettleTimer = 0;
    origin = box;
    width = box.width;
    height = box.height;
    pixelRatio = nextPixelRatio;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const targetCount = getTargetFlakeCount(width, height);

    if (flakes.length > targetCount) {
      flakes = flakes.slice(0, targetCount);
    }

    while (flakes.length < targetCount) {
      flakes.push(createFlake(width, height, false));
    }

    if (!isWidthOrRatioChange) {
      return;
    }

    // Widths and corner radii can follow the viewport, and pile canvases the
    // pixel ratio. A height change moves none of them.
    for (const ledge of ledges.values()) {
      ledge.needsMeasure = true;
      ledge.needsProfile = true;
    }
  }

  // iOS changes the viewport height as its toolbars collapse and expand,
  // several times in one scroll. Width and pixel ratio changes reallocate at
  // once; a height change waits until it has held still.
  function handleCanvasResize() {
    const box = canvas.getBoundingClientRect();

    if (box.width !== width || getPixelRatio() !== pixelRatio) {
      reallocate();

      return;
    }

    window.clearTimeout(heightSettleTimer);
    heightSettleTimer = box.height === height ? 0 : window.setTimeout(reallocate, CANVAS_HEIGHT_SETTLE_MS);
  }

  function startLoop() {
    if (frameId !== 0) {
      return;
    }

    // Nothing moves while the tab is away.
    lastFrameAt = performance.now();
    frameId = window.requestAnimationFrame(drawFrame);
  }

  function stopLoop() {
    window.cancelAnimationFrame(frameId);
    frameId = 0;
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      stopLoop();
    } else {
      startLoop();
    }
  }

  const resizeObserver = new ResizeObserver(handleCanvasResize);
  // The body grows with its content (min-height only), so a change in its size
  // means something reflowed and ledges below it may have moved. Remeasure on
  // the next frame instead of waiting for the interval.
  const layoutObserver = new ResizeObserver(() => {
    for (const ledge of ledges.values()) {
      ledge.needsMeasure = true;
    }
  });
  const themeObserver = new MutationObserver(() => {
    const nextIsDark = root.classList.contains("dark");

    if (nextIsDark === isDark) {
      return;
    }

    isDark = nextIsDark;
    sprite = createSprite(isDark);

    // Blog figures swap a light picture for a dark one, so remeasure too: the
    // hidden picture's pile goes instead of staying behind, frozen.
    for (const ledge of ledges.values()) {
      ledge.needsDraw = ledge.pileCanvas !== null;
      ledge.needsMeasure = true;
    }
  });

  reallocate();
  resizeObserver.observe(canvas);
  layoutObserver.observe(document.body);
  themeObserver.observe(root, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("visibilitychange", handleVisibilityChange);

  if (!document.hidden) {
    startLoop();
  }

  return () => {
    stopLoop();
    window.clearTimeout(heightSettleTimer);
    resizeObserver.disconnect();
    layoutObserver.disconnect();
    themeObserver.disconnect();
    visibilityObserver.disconnect();
    document.removeEventListener("visibilitychange", handleVisibilityChange);

    for (const ledge of ledges.values()) {
      ledge.pileCanvas?.remove();
    }

    ledges.clear();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
  };
}
