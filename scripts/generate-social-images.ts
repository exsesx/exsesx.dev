import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { getAllBlogPosts } from "../src/content/blog/manifest";
import type { BlogPostSummary } from "../src/content/blog/types";
import {
  ASCII_GLYPHS,
  ecgHeight,
  glowFalloff,
  hashCell,
  rippleProfile,
  smoothstep,
  traceGlyphFor,
} from "../src/lib/ascii-field";
import { BLOG_LOCALE_LABELS, BLOG_UI } from "../src/lib/blog";
import { type Project, projects } from "../src/lib/projects";
import { SITE_PROFILE } from "../src/lib/site-profile";

const width = 1200;
const height = 630;
export const sweepMs = 1400;

const logoPath = "M84 84 168 96 256 334 344 96 428 84 298 430c-4 10-12 16-23 16h-38c-11 0-19-6-23-16Z";

// The site's light theme tokens (globals.css :root).
const colors = {
  background: "#f6f3ef",
  foreground: "#1a1613",
  muted: "#605a54",
  accent: "#1552fe",
  card: "#fefdfa",
};

const marginX = 80;
const textColumnWidth = 600;

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapLinesByWidth(value: string, maxWidth: number, fontSize: number) {
  const words = value.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;

    if (current && approxTextWidth(next, fontSize) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines;
}

function fitLineWithEllipsis(value: string, maxWidth: number, fontSize: number) {
  if (approxTextWidth(value, fontSize) <= maxWidth) {
    return value;
  }

  let next = value;

  while (next.length > 1 && approxTextWidth(`${next}…`, fontSize) > maxWidth) {
    next = next.slice(0, -1).trimEnd();
  }

  return `${next}…`;
}

function fittedLines(
  value: string,
  options: { maxWidth: number; maxLines: number; idealSize: number; minSize: number; measureScale?: number },
) {
  const measureScale = options.measureScale ?? 1;
  const measuredWidth = (line: string, fontSize: number) => approxTextWidth(line, fontSize) * measureScale;

  for (let fontSize = options.idealSize; fontSize >= options.minSize; fontSize -= 1) {
    const lines = wrapLinesByWidth(value, options.maxWidth / measureScale, fontSize);

    if (lines.length <= options.maxLines && lines.every(line => measuredWidth(line, fontSize) <= options.maxWidth)) {
      return { lines, fontSize };
    }
  }

  const wrapped = wrapLinesByWidth(value, options.maxWidth / measureScale, options.minSize);
  const lines = wrapped.slice(0, options.maxLines);
  const overflow = wrapped.slice(options.maxLines - 1).join(" ");
  lines[options.maxLines - 1] = fitLineWithEllipsis(overflow, options.maxWidth / measureScale, options.minSize);

  return { lines, fontSize: options.minSize };
}

// Rough advance-width estimate for MonoLisaText at a given size (no font metrics in
// the SVG pipeline). Heavy weights render wider; callers pass a measureScale for that.
function approxTextWidth(value: string, fontSize: number) {
  const widths: Record<string, number> = { narrow: 0.34, normal: 0.56, cyrillic: 0.62, wide: 0.78 };
  let units = 0;

  for (const char of value) {
    if (".,:;!|'i l".includes(char)) units += widths.narrow;
    else if ("mwMWшщжмюЖШЩМЮ—".includes(char)) units += widths.wide;
    // Cyrillic letters set wider than the Latin average.
    else if (/[\u0400-\u04ff]/.test(char)) units += widths.cyrillic;
    else units += widths.normal;
  }

  return units * fontSize;
}

// A stable per-card seed, so a single-slug run draws the same field as a full run.
function seedFrom(value: string) {
  let seed = 0;

  for (const char of value) {
    seed = (Math.imul(seed, 31) + char.charCodeAt(0)) | 0;
  }

  return seed;
}

function textBlock(
  lines: string[],
  options: { x: number; y: number; fontSize: number; lineHeight: number; className: string },
) {
  return lines
    .map(
      (line, index) =>
        `<text x="${options.x}" y="${options.y + index * options.lineHeight}" class="${options.className}" font-size="${options.fontSize}">${escapeXml(line)}</text>`,
    )
    .join("");
}

/*
 * A still frame of the site's hero ASCII field: hashed glyphs that fade in from
 * the text column, with an ECG trace drawn in slope glyphs along `baselineY`
 * and a faint lift in the glyphs right around it. Deterministic per `seed`, so
 * regenerating an unchanged card produces the same image.
 */
function asciiField(options: {
  seed: number;
  startX: number;
  baselineY: number;
  accent: string;
  traceStartX?: number;
  beatOffset?: number;
  elapsed?: number;
}) {
  const cellWidth = 18;
  const cellHeight = 26;
  const beatColumns = 15;
  const beatPeriod = 27;
  const beatAmplitude = 118;
  const glowRadius = 78;
  const rowOffset = options.baselineY % cellHeight;
  const firstColumn = Math.floor(options.startX / cellWidth);
  const lastColumn = Math.ceil(width / cellWidth);
  const rowCount = Math.ceil(height / cellHeight) + 1;
  const traceStartX = options.traceStartX ?? options.startX;
  // The trace may start left of the field (the home card continues the headline pulse).
  const firstTraceColumn = Math.min(firstColumn, Math.floor(traceStartX / cellWidth));
  const beatOffset = options.beatOffset ?? 0;
  const fadeInEnd = options.startX + 240;

  const traceY = (column: number) => {
    const x = column * cellWidth;

    if (x < traceStartX) {
      return null;
    }

    const beatPosition = (((column - firstTraceColumn + beatOffset) % beatPeriod) + beatPeriod) % beatPeriod;

    return options.baselineY - ecgHeight(beatPosition / beatColumns) * beatAmplitude;
  };

  const traceCells = new Map<string, string>();

  for (let column = firstTraceColumn; column <= lastColumn; column++) {
    const y = traceY(column);

    if (y === null) {
      continue;
    }

    const previous = traceY(column - 1) ?? y;
    const next = traceY(column + 1) ?? y;
    const row = Math.round((y - rowOffset) / cellHeight);
    traceCells.set(`${column}:${row}`, traceGlyphFor((next - previous) / (2 * cellWidth)));

    // Fill the near-vertical walls of the spike so the stroke stays continuous.
    const previousRow = Math.round((previous - rowOffset) / cellHeight);
    const step = Math.sign(row - previousRow);

    for (let fillRow = previousRow + step; step !== 0 && fillRow !== row; fillRow += step) {
      if (!traceCells.has(`${column}:${fillRow}`)) {
        traceCells.set(`${column}:${fillRow}`, "|");
      }
    }
  }

  // The beam traverses the fixed trace. After it passes an R peak, light
  // travels outward through the existing glyphs without moving the text.
  const elapsed = options.elapsed ?? -1;
  const speed = (width - traceStartX) / sweepMs;
  const headX = traceStartX + speed * elapsed;
  const headColumn = headX / cellWidth;
  const headY = traceY(headColumn) ?? options.baselineY;
  const splashes: { x: number; y: number; age: number }[] = [];

  if (elapsed >= 0) {
    for (let column = firstTraceColumn; column <= lastColumn; column++) {
      const x = column * cellWidth;
      const y = traceY(column);
      const age = elapsed - (x - traceStartX) / speed;

      if (y !== null && y < options.baselineY - beatAmplitude * 0.8 && age >= 0 && age < 1000) {
        splashes.push({ x, y, age });
      }
    }
  }

  const cells: string[] = [];

  for (let row = 0; row < rowCount; row++) {
    const y = row * cellHeight + rowOffset;

    for (let column = firstTraceColumn; column <= lastColumn; column++) {
      const x = column * cellWidth;
      const traceGlyph = traceCells.get(`${column}:${row}`);
      // Dashes sit at the font's math axis, a few px above the baseline.
      const textY = y + 5;

      if (traceGlyph) {
        const traceFade = x < options.startX ? 1 : Math.max(0.35, smoothstep(options.startX, fadeInEnd, x));

        const age = elapsed - (x - traceStartX) / speed;
        // A short erase gap ahead of the beam separates the redraw from the still trace.
        let opacity = traceFade;
        if (elapsed >= 0 && age >= -90 && age < 0) {
          opacity *= 1 - smoothstep(-90, 0, age) * smoothstep(0, 100, elapsed);
        } else if (age >= 0 && elapsed >= 0) {
          opacity += (1 - opacity) * glowFalloff(age, 450);
        }

        const trail = age >= 0 && elapsed >= 0 ? glowFalloff(age, 450) : 0;
        const phosphor = trail > 0 ? ` stroke="${options.accent}" stroke-width="${(trail * 2).toFixed(2)}"` : "";

        cells.push(
          `<text${phosphor} x="${x}" y="${textY}" class="field-trace" fill="${options.accent}" fill-opacity="${opacity.toFixed(2)}">${escapeXml(traceGlyph)}</text>`,
        );
        continue;
      }

      const cell = column * 1009 + row;

      if (hashCell(cell, options.seed) < 0.4) {
        continue;
      }

      const fade =
        smoothstep(options.startX, fadeInEnd, x) * smoothstep(0, 110, y) * smoothstep(height + 10, height - 120, y);
      const traceAtColumn = traceY(column);
      const glow = traceAtColumn === null ? 0 : glowFalloff(Math.abs(y - traceAtColumn), glowRadius);
      let ripple = 0;
      for (const splash of splashes) {
        const behind = splash.age * 0.26 - Math.hypot(x - splash.x, y - splash.y);
        ripple += Math.max(0, rippleProfile(behind, 34, 46, 120)) * (1 - splash.age / 1000);
      }

      const opacity = fade * (0.12 + glow * 0.32 + ripple * 0.5);

      if (opacity < 0.02) {
        continue;
      }

      const glyph = ASCII_GLYPHS[Math.floor(hashCell(cell, options.seed + 1) * ASCII_GLYPHS.length)];
      const fill = glow > 0.5 || ripple > 0.1 ? options.accent : colors.foreground;

      cells.push(
        `<text x="${x}" y="${textY}" class="field" fill="${fill}" fill-opacity="${opacity.toFixed(2)}">${escapeXml(glyph)}</text>`,
      );
    }
  }

  if (elapsed >= 0 && elapsed <= sweepMs) {
    const strength = smoothstep(0, 100, elapsed) * smoothstep(sweepMs, sweepMs - 100, elapsed);
    cells.push(`<defs><radialGradient id="beam"><stop stop-color="${options.accent}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${options.accent}" stop-opacity="0"/></radialGradient></defs>
      <circle cx="${headX}" cy="${headY}" r="22" fill="url(#beam)" opacity="${strength}"/>
      <circle cx="${headX}" cy="${headY}" r="3" fill="${options.accent}" opacity="${strength}"/>`);
  }

  return `<g>${cells.join("")}</g>`;
}

const TRACE_PATH = "M4 60 H56 Q63 46 72 60 H86 L94 68 L106 8 L118 70 L126 44 L134 60 H156 Q166 42 178 60 H236";

// The headline's PulseTrace, scaled so its baseline (y=60 of 72) lands on `baselineY`.
function pulseTrace(x: number, baselineY: number, traceWidth: number, stroke: string) {
  const scale = traceWidth / 240;
  const y = baselineY - 60 * scale;
  const base = `fill="none" stroke-linecap="round" stroke-linejoin="round" d="${TRACE_PATH}"`;

  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <path ${base} stroke="${stroke}" stroke-width="${6 / scale}"/>
  </g>`;
}

// The header lockup: the V mark in an ink disc, the name, and the page's address.
function brand(address: string) {
  const discSize = 60;
  const markSize = 38;
  const markOffset = (discSize - markSize) / 2;
  const markScale = markSize / 512;

  return `<g>
    <circle cx="${marginX + discSize / 2}" cy="${64 + discSize / 2}" r="${discSize / 2}" fill="${colors.foreground}"/>
    <g transform="translate(${marginX + markOffset} ${64 + markOffset + 2}) scale(${markScale})">
      <path d="${logoPath}" fill="${colors.card}"/>
    </g>
    <text x="${marginX + discSize + 18}" y="90" class="brand">${escapeXml(SITE_PROFILE.name)}</text>
    <text x="${marginX + discSize + 18}" y="117" class="address">${escapeXml(address)}</text>
  </g>`;
}

function baseSvg(inner: string) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <style>
    .brand { font: 800 25px MonoLisaText, ui-sans-serif, system-ui, sans-serif; fill: ${colors.foreground}; }
    .address { font: 600 17px MonoLisaText, ui-sans-serif, system-ui, sans-serif; fill: ${colors.muted}; }
    .eyebrow { font-family: MonoLisaText, ui-sans-serif, system-ui, sans-serif; font-weight: 500; fill: ${colors.muted}; }
    .display { font-family: MonoLisaText, ui-sans-serif, system-ui, sans-serif; font-weight: 800; fill: ${colors.foreground}; letter-spacing: -0.02em; }
    .lede { font-family: MonoLisaText, ui-sans-serif, system-ui, sans-serif; font-weight: 400; fill: ${colors.muted}; }
    .field { font: 500 15px MonoLisaCode, ui-monospace, monospace; }
    .field-trace { font: 700 16px MonoLisaCode, ui-monospace, monospace; }
  </style>
  <rect width="${width}" height="${height}" fill="${colors.background}"/>
  ${inner}
</svg>`;
}

function homeSvg(elapsed?: number) {
  const headlineSize = 100;
  const lineHeight = 96;
  const firstBaseline = 252;
  const pulseBaseline = firstBaseline + lineHeight * 2;
  const pulseWordEnd = marginX + approxTextWidth("pulse", headlineSize) * 1.02;
  const traceX = pulseWordEnd + 14;
  const traceWidth = 170;
  const lede = fittedLines(SITE_PROFILE.summary, {
    maxWidth: 560,
    maxLines: 2,
    idealSize: 26,
    minSize: 22,
  });

  return baseSvg(`
    ${asciiField({
      elapsed,
      seed: 2,
      startX: 640,
      baselineY: pulseBaseline,
      accent: colors.accent,
      traceStartX: traceX + traceWidth - 10,
      beatOffset: 18,
    })}
    ${brand(SITE_PROFILE.domain)}
    ${textBlock(["Software", "with a", "pulse"], {
      x: marginX - 4,
      y: firstBaseline,
      fontSize: headlineSize,
      lineHeight,
      className: "display",
    })}
    ${pulseTrace(traceX, pulseBaseline, traceWidth, colors.accent)}
    ${textBlock(lede.lines, { x: marginX, y: 520, fontSize: lede.fontSize, lineHeight: 36, className: "lede" })}
  `);
}

function projectsSvg(elapsed?: number) {
  const lede = fittedLines("From IT operations to restaurant kitchens, and my part in each.", {
    maxWidth: textColumnWidth,
    maxLines: 2,
    idealSize: 28,
    minSize: 22,
  });

  return baseSvg(`
    ${asciiField({ elapsed, seed: 3, startX: 780, baselineY: 330, accent: colors.accent, beatOffset: 6 })}
    ${brand(`${SITE_PROFILE.domain}/projects`)}
    ${textBlock(["Client work"], { x: marginX - 4, y: 320, fontSize: 112, lineHeight: 0, className: "display" })}
    ${textBlock(lede.lines, { x: marginX, y: 394, fontSize: lede.fontSize, lineHeight: 38, className: "lede" })}
  `);
}

/*
 * A project card holds what reads at thumbnail size: the name and one short line saying what the
 * product is. The trace is the site's cobalt on every card; client colors stay in client media.
 */
function projectSvg(project: Project, elapsed?: number) {
  const title = fittedLines(project.name, {
    maxWidth: textColumnWidth,
    maxLines: 1,
    idealSize: 104,
    minSize: 60,
    measureScale: 1.04,
  });
  const product = fittedLines(project.period, {
    maxWidth: textColumnWidth,
    maxLines: 1,
    idealSize: 36,
    minSize: 28,
  });
  const titleY = 336;

  return baseSvg(`
    ${asciiField({ elapsed, seed: seedFrom(project.slug), startX: 720, baselineY: 344, accent: colors.accent, beatOffset: seedFrom(project.slug) % 20 })}
    ${brand(`${SITE_PROFILE.domain}/project/${project.slug}`)}
    ${textBlock(title.lines, { x: marginX - 3, y: titleY, fontSize: title.fontSize, lineHeight: 0, className: "display" })}
    ${textBlock(product.lines, { x: marginX, y: titleY + 78, fontSize: product.fontSize, lineHeight: 0, className: "lede" })}
  `);
}

function blogIndexSvg(elapsed?: number) {
  const copy = BLOG_UI.en;
  const title = fittedLines(copy.title, {
    maxWidth: 660,
    maxLines: 2,
    idealSize: 100,
    minSize: 72,
    measureScale: 1.04,
  });
  const lede = fittedLines(copy.description, {
    maxWidth: textColumnWidth,
    maxLines: 3,
    idealSize: 27,
    minSize: 22,
  });
  const titleLineHeight = Math.round(title.fontSize * 0.98);

  return baseSvg(`
    ${asciiField({ elapsed, seed: 4, startX: 760, baselineY: 318, accent: colors.accent, beatOffset: 10 })}
    ${brand(`${SITE_PROFILE.domain}/blog`)}
    ${textBlock(title.lines, { x: marginX - 4, y: 264, fontSize: title.fontSize, lineHeight: titleLineHeight, className: "display" })}
    ${textBlock(lede.lines, {
      x: marginX,
      y: 264 + titleLineHeight * (title.lines.length - 1) + 74,
      fontSize: lede.fontSize,
      lineHeight: 37,
      className: "lede",
    })}
  `);
}

/*
 * An article card holds the title alone under its date and edition. Descriptions run a
 * full sentence or more, which no single line at a thumbnail-legible size can hold, and
 * a cut sentence would misquote the post, so the card carries no deck. The title takes
 * the room instead and sits centered in the space below the lockup.
 */
function blogArticleSvg(post: BlogPostSummary, elapsed?: number) {
  const title = fittedLines(post.title, {
    maxWidth: 680,
    maxLines: 3,
    idealSize: 84,
    minSize: 52,
    measureScale: 1.04,
  });
  const titleLineHeight = Math.round(title.fontSize * 1.04);
  const eyebrowSize = 26;
  const eyebrowGap = 30;
  // The block runs from the eyebrow's cap line to the last title line's baseline.
  const titleCapHeight = title.fontSize * 0.72;
  const blockHeight = eyebrowSize * 0.72 + eyebrowGap + titleCapHeight + titleLineHeight * (title.lines.length - 1);
  const contentTop = 150;
  const contentBottom = height - 64;
  const eyebrowY = Math.round(contentTop + (contentBottom - contentTop - blockHeight) / 2 + eyebrowSize * 0.72);
  const titleY = Math.round(eyebrowY + eyebrowGap + titleCapHeight);

  return baseSvg(`
    ${asciiField({ elapsed, seed: seedFrom(`${post.locale}/${post.slug}`), startX: 800, baselineY: 370, accent: colors.accent, beatOffset: seedFrom(post.slug) % 20 })}
    ${brand(`${SITE_PROFILE.domain}/blog`)}
    ${textBlock([`${post.publishedAt.slice(0, 10)} · ${BLOG_LOCALE_LABELS[post.locale]}`], {
      x: marginX,
      y: eyebrowY,
      fontSize: eyebrowSize,
      lineHeight: 0,
      className: "eyebrow",
    })}
    ${textBlock(title.lines, { x: marginX - 3, y: titleY, fontSize: title.fontSize, lineHeight: titleLineHeight, className: "display" })}
  `);
}

type SocialCard = { imagePath: string; render: (elapsed?: number) => string };

export function socialCards(slug?: string): SocialCard[] {
  const posts = getAllBlogPosts({ includeDrafts: Boolean(slug) });
  const articles = posts
    .filter(post => !slug || post.slug === slug)
    .map(post => ({ imagePath: post.socialImage.path, render: (elapsed?: number) => blogArticleSvg(post, elapsed) }));

  if (slug) {
    if (!articles.length) throw new Error(`Unknown blog slug: ${slug}`);

    return articles;
  }

  return [
    { imagePath: "/images/social-preview.png", render: homeSvg },
    { imagePath: "/images/og/projects.png", render: projectsSvg },
    { imagePath: "/images/og/blog.png", render: blogIndexSvg },
    ...projects.map(project => ({
      imagePath: `/images/og/project-${project.slug}.png`,
      render: (elapsed?: number) => projectSvg(project, elapsed),
    })),
    ...articles,
  ];
}

if (import.meta.main) {
  for (const card of socialCards(process.argv[2])) {
    const output = path.join("public", card.imagePath);
    await mkdir(path.dirname(output), { recursive: true });
    await sharp(Buffer.from(card.render())).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(output);
  }
}
