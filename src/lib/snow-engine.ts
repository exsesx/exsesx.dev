/*
 * December snow on one fixed canvas, loaded on demand by SnowLayer. Flakes
 * fall through the viewport; the nearer ones can settle on the top edges of
 * the page's block surfaces and melt away slowly. Everything below is drawn
 * with Canvas 2D from a pre-rendered sprite, so a frame is a clear, a few
 * dozen drawImage calls, and one path per visible pile.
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

// Scrolling carries near flakes with the page and far ones less.
const SCROLL_PARALLAX_MIN = 0.3;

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
// Bins on each side of the landing bin that share a landed flake.
const DEPOSIT_SPREAD = 4;

// Colors per theme. Pure white vanishes on the light paper background, so the
// light theme gets a cool gray-blue rim on flakes and an edge line on piles.
const DARK_SPRITE_STOPS: Array<[number, string]> = [
  [0, "rgba(255, 255, 255, 1)"],
  [0.45, "rgba(255, 255, 255, 0.75)"],
  [1, "rgba(255, 255, 255, 0)"],
];
const LIGHT_SPRITE_STOPS: Array<[number, string]> = [
  [0, "rgba(255, 255, 255, 1)"],
  [0.4, "rgba(240, 245, 252, 1)"],
  [0.7, "rgba(146, 166, 192, 0.7)"],
  [1, "rgba(146, 166, 192, 0)"],
];
const DARK_PILE_FILL = "rgba(236, 241, 248, 0.82)";
const LIGHT_PILE_FILL = "rgba(255, 255, 255, 0.95)";
const LIGHT_PILE_EDGE = "rgba(118, 138, 165, 0.45)";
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

const MAX_PIXEL_RATIO = 2;
const SPRITE_SIZE = 64;
const EDGE_MARGIN = 16;

type Flake = {
  x: number;
  y: number;
  radius: number;
  speed: number;
  opacity: number;
  parallax: number;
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
  left: number;
  width: number;
  documentTop: number;
  binWidth: number;
  // Snow height per bin, the most each bin may hold, and how far the element's
  // rounded top corners drop below its top edge there.
  heights: Float32Array;
  caps: Float32Array;
  drops: Float32Array;
  peak: number;
  lastSimulatedAt: number;
};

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
    parallax: lerp(SCROLL_PARALLAX_MIN, 1, depth),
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

function createLedge(element: Element): Ledge {
  return {
    element,
    isNearViewport: false,
    needsMeasure: true,
    needsProfile: true,
    left: 0,
    width: 0,
    documentTop: 0,
    binWidth: PILE_BIN_WIDTH,
    heights: new Float32Array(0),
    caps: new Float32Array(0),
    drops: new Float32Array(0),
    peak: 0,
    lastSimulatedAt: performance.now(),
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

  for (let index = 0; index < binCount; index++) {
    const x = (index + 0.5) * binWidth;
    const leftCorner = getCornerProfile(x, radii.left);
    const rightCorner = getCornerProfile(ledge.width - x, radii.right);
    const cap = PILE_MAX_HEIGHT * Math.min(leftCorner.flatness, rightCorner.flatness);

    caps[index] = cap;
    drops[index] = Math.max(leftCorner.drop, rightCorner.drop);

    // Keep what had settled when the element only changed width.
    if (previous.length > 0) {
      const previousIndex = Math.min(previous.length - 1, Math.floor((index / binCount) * previous.length));

      heights[index] = Math.min(cap, previous[previousIndex]);
    }
  }

  ledge.binWidth = binWidth;
  ledge.heights = heights;
  ledge.caps = caps;
  ledge.drops = drops;
  ledge.needsProfile = false;
}

// Positions are in canvas space: the canvas stops short of the viewport edges
// (see .snow-layer), so its origin is not the viewport's.
function measureLedge(ledge: Ledge, scrollY: number, origin: DOMRect) {
  const rect = ledge.element.getBoundingClientRect();

  ledge.needsMeasure = false;

  if (rect.width < LEDGE_MIN_WIDTH || rect.height < LEDGE_MIN_HEIGHT) {
    ledge.width = 0;

    return;
  }

  if (Math.abs(rect.width - ledge.width) > 0.5) {
    ledge.needsProfile = true;
  }

  ledge.left = rect.left - origin.left;
  ledge.width = rect.width;
  ledge.documentTop = rect.top - origin.top + scrollY;

  if (ledge.needsProfile) {
    rebuildProfile(ledge);
  }
}

function deposit(ledge: Ledge, binIndex: number, flakeRadius: number) {
  const volume = Math.PI * flakeRadius * flakeRadius * PILE_GROWTH;
  const weightTotal = (DEPOSIT_SPREAD + 1) ** 2;
  const { heights, caps } = ledge;

  for (let offset = -DEPOSIT_SPREAD; offset <= DEPOSIT_SPREAD; offset++) {
    const index = binIndex + offset;

    if (index < 0 || index >= heights.length) {
      continue;
    }

    const weight = (DEPOSIT_SPREAD + 1 - Math.abs(offset)) / weightTotal;

    heights[index] = Math.min(caps[index], heights[index] + (volume * weight) / ledge.binWidth);
  }
}

// Melts by the exact solution of dh/dt = -(MELT_PER_SECOND + MELT_SHARE_PER_SECOND * h),
// so a ledge that was offscreen for minutes catches up in one step. Then
// moves snow from steep steps to the lower side, alternating sweep direction
// so piles do not lean, and lets it slide off the ends.
function simulatePile(ledge: Ledge, elapsed: number, sweepForward: boolean) {
  const { heights, caps } = ledge;
  const decay = Math.exp(-MELT_SHARE_PER_SECOND * elapsed);
  const floor = MELT_PER_SECOND / MELT_SHARE_PER_SECOND;
  const last = heights.length - 1;
  let peak = 0;

  for (let index = 0; index <= last; index++) {
    heights[index] = Math.max(0, (heights[index] + floor) * decay - floor);
  }

  for (let step = 0; step < last; step++) {
    const index = sweepForward ? step : last - 1 - step;
    const difference = heights[index] - heights[index + 1];
    const excess = Math.abs(difference) - PILE_MAX_STEP;

    if (excess <= 0) {
      continue;
    }

    const moved = excess * 0.5 * PILE_RELAX_RATE * Math.sign(difference);

    heights[index] -= moved;
    heights[index + 1] += moved;
  }

  heights[0] -= Math.max(0, heights[0] - PILE_MAX_STEP) * 0.5 * PILE_RELAX_RATE;
  heights[last] -= Math.max(0, heights[last] - PILE_MAX_STEP) * 0.5 * PILE_RELAX_RATE;

  for (let index = 0; index <= last; index++) {
    heights[index] = Math.min(caps[index], heights[index]);
    peak = Math.max(peak, heights[index]);
  }

  ledge.peak = peak;
}

function drawPile(context: CanvasRenderingContext2D, ledge: Ledge, top: number, isDark: boolean) {
  const { heights, drops, binWidth, left } = ledge;

  context.beginPath();
  context.moveTo(left, top + drops[0]);

  for (let index = 0; index < heights.length; index++) {
    context.lineTo(left + (index + 0.5) * binWidth, top + drops[index] - heights[index]);
  }

  context.lineTo(left + ledge.width, top + drops[drops.length - 1]);

  // Back along the element's own top edge, rounded corners included.
  for (let index = drops.length - 1; index >= 0; index--) {
    context.lineTo(left + (index + 0.5) * binWidth, top + drops[index]);
  }

  context.closePath();
  context.fillStyle = isDark ? DARK_PILE_FILL : LIGHT_PILE_FILL;
  context.fill();

  if (isDark) {
    return;
  }

  // The edge line runs only where there is snow, never along a bare border.
  let isTracing = false;

  context.beginPath();

  for (let index = 0; index < heights.length; index++) {
    if (heights[index] < PILE_EDGE_MIN_HEIGHT) {
      isTracing = false;
      continue;
    }

    const x = left + (index + 0.5) * binWidth;
    const y = top + drops[index] - heights[index];

    if (isTracing) {
      context.lineTo(x, y);
    } else {
      context.moveTo(x, y);
      isTracing = true;
    }
  }

  context.strokeStyle = LIGHT_PILE_EDGE;
  context.lineWidth = 1;
  context.stroke();
}

/**
 * Starts the snow on the given canvas and returns a function that stops it,
 * removes every listener and observer, and clears the canvas.
 */
export function startSnow(canvas: HTMLCanvasElement) {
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
  let width = 0;
  let height = 0;
  let origin = canvas.getBoundingClientRect();
  let isDark = root.classList.contains("dark");
  let sprite = createSprite(isDark);
  let frameId = 0;
  let lastFrameAt = 0;
  let lastScrollY = window.scrollY;
  let nextScanAt = 0;
  let nextMeasureAt = 0;
  let time = 0;
  let sweepForward = true;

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

  function scanLedges() {
    const found = new Set(document.querySelectorAll(LEDGE_SELECTOR));

    for (const [element] of ledges) {
      if (!found.has(element)) {
        visibilityObserver.unobserve(element);
        ledges.delete(element);
      }
    }

    for (const element of found) {
      if (!ledges.has(element)) {
        ledges.set(element, createLedge(element));
        visibilityObserver.observe(element);
      }
    }
  }

  function resize() {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);

    origin = canvas.getBoundingClientRect();
    width = origin.width;
    height = origin.height;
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

    // Widths and corner radii can follow the viewport.
    for (const ledge of ledges.values()) {
      ledge.needsMeasure = true;
      ledge.needsProfile = true;
    }
  }

  function updateLedges(now: number, scrollY: number) {
    const shouldMeasureAll = now >= nextMeasureAt;

    if (now >= nextScanAt) {
      scanLedges();
      nextScanAt = now + LEDGE_SCAN_INTERVAL_MS;
    }

    if (shouldMeasureAll) {
      nextMeasureAt = now + LEDGE_MEASURE_INTERVAL_MS;
    }

    visibleLedges.length = 0;

    for (const ledge of ledges.values()) {
      // A route change can remove an element between scans.
      if (!ledge.isNearViewport || !ledge.element.isConnected) {
        continue;
      }

      if (shouldMeasureAll || ledge.needsMeasure) {
        measureLedge(ledge, scrollY, origin);
      }

      if (ledge.width === 0) {
        continue;
      }

      simulatePile(ledge, (now - ledge.lastSimulatedAt) / 1000, sweepForward);
      ledge.lastSimulatedAt = now;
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

    const elapsed = Math.min((now - lastFrameAt) / 1000, MAX_FRAME_SECONDS);
    const scrollY = window.scrollY;
    const scrollDelta = scrollY - lastScrollY;

    lastFrameAt = now;
    lastScrollY = scrollY;
    time += elapsed;
    updateLedges(now, scrollY);

    const wind = getWind(time);
    const opacityScale = isDark ? 1 : LIGHT_FLAKE_OPACITY_SCALE;

    context.clearRect(0, 0, width, height);

    for (const ledge of visibleLedges) {
      if (ledge.peak > 0.05) {
        drawPile(context, ledge, ledge.documentTop - scrollY, isDark);
      }
    }

    for (let index = 0; index < flakes.length; index++) {
      const flake = flakes[index];
      const fallen = flake.speed * elapsed;

      flake.y += fallen - scrollDelta * flake.parallax;
      flake.x += wind * flake.windFactor * elapsed;

      const x = flake.x + Math.sin(flake.swayPhase + time * flake.swayRate) * flake.swayAmplitude;

      if (flake.canSettle && tryToSettle(flake, x, fallen, scrollY)) {
        flakes[index] = createFlake(width, height, true);
        continue;
      }

      // Wraps by modulo, so a scroll jump of any size in either direction puts
      // every flake back in the field this frame. The field starts EDGE_MARGIN
      // above the top, where respawned flakes wait. This runs after the settle
      // check, so a wrapped flake never counts as crossing a pile.
      const fieldTop = -flake.radius - EDGE_MARGIN;
      const fieldSpan = height + flake.radius * 2 + EDGE_MARGIN;

      if (flake.y < fieldTop || flake.y >= fieldTop + fieldSpan) {
        flake.y = fieldTop + ((((flake.y - fieldTop) % fieldSpan) + fieldSpan) % fieldSpan);
        flake.x = randomBetween(-EDGE_MARGIN, width + EDGE_MARGIN);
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

  function startLoop() {
    if (frameId !== 0) {
      return;
    }

    // Nothing moves while the tab is away, scroll included.
    lastFrameAt = performance.now();
    lastScrollY = window.scrollY;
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

  const resizeObserver = new ResizeObserver(resize);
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

    if (nextIsDark !== isDark) {
      isDark = nextIsDark;
      sprite = createSprite(isDark);
    }
  });

  resize();
  resizeObserver.observe(canvas);
  layoutObserver.observe(document.body);
  themeObserver.observe(root, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("visibilitychange", handleVisibilityChange);

  if (!document.hidden) {
    startLoop();
  }

  return () => {
    stopLoop();
    resizeObserver.disconnect();
    layoutObserver.disconnect();
    themeObserver.disconnect();
    visibilityObserver.disconnect();
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    ledges.clear();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
  };
}
