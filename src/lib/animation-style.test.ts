import { describe, expect, test } from "bun:test";

const globalsUrl = new URL("../styles/globals.css", import.meta.url);
const themeSwitcherUrl = new URL("../components/ThemeSwitcher.tsx", import.meta.url);

async function readGlobalsCss() {
  return Bun.file(globalsUrl).text();
}

async function readSource(url: URL) {
  return Bun.file(url).text();
}

function ruleBody(css: string, selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`${escaped}\\s*\\{(?<body>[\\s\\S]*?)\\n\\}`, "m"))?.groups?.body ?? "";
}

describe("semantic animation styles", () => {
  test("morphs only the stateful preference icons and honors reduced motion and the Motion switch", async () => {
    const themeSwitcher = await readSource(themeSwitcherUrl);

    expect(themeSwitcher).toMatch(/<MorphIcon[\s\S]*?icon=\{soundEffectsEnabled \? Volume2 : VolumeX\}/);
    expect(themeSwitcher).toMatch(/<MorphIcon[\s\S]*?icon=\{motionOn \? Activity : Pause\}/);
    expect(themeSwitcher).toMatch(/<MorphIcon[\s\S]*?icon=\{characterShortcutsEnabled \? Keyboard : KeyboardOff\}/);
    expect(themeSwitcher).toMatch(/<MorphIcon[\s\S]*?icon=\{snowOn \? CloudSnow : Cloud\}/);
    expect(themeSwitcher.match(/spring="snappy"\s+reducedMotion=\{motionOn \? "user" : "always"\}/g)).toHaveLength(4);
  });

  test("restores load-time fragment positions before enabling smooth scrolling", async () => {
    const css = await readGlobalsCss();

    expect(css.match(/scroll-behavior:\s*smooth/g)).toHaveLength(1);
    expect(ruleBody(css, "html[data-smooth-scroll]")).toContain("scroll-behavior: smooth");
  });

  test("preserves non-spatial feedback for reduced motion", async () => {
    const css = await readGlobalsCss();
    const reducedMotionStart = css.indexOf("@variant reduced-motion {\n  &::view-transition-old(*)");
    const reducedMotionEnd = css.indexOf("\n@media (prefers-contrast: more)", reducedMotionStart);
    const reducedMotion = css.slice(reducedMotionStart, reducedMotionEnd);

    expect(reducedMotionStart).toBeGreaterThan(-1);
    expect(reducedMotionEnd).toBeGreaterThan(reducedMotionStart);
    expect(reducedMotion).not.toMatch(/animation-duration:\s*0\.01ms/);
    expect(reducedMotion).not.toMatch(/transition-duration:\s*0\.01ms/);
    expect(reducedMotion).toContain(".site-header-nav-frame");
    expect(reducedMotion).toContain(".site-nav-active-pill");
    expect(reducedMotion).toContain(".nav-back-button");
    expect(reducedMotion).toContain(".button-motion.nav-back-button");
    expect(reducedMotion).toContain("transition: none");
    expect(reducedMotion).toContain(".dropdown-menu");
    expect(reducedMotion).toContain("transition: opacity var(--duration-popover-exit) var(--ease-out)");
    expect(reducedMotion).toContain(".button-motion");
    expect(reducedMotion).toContain("background-color var(--duration-ui) ease");
    expect(reducedMotion).not.toMatch(/\.site-nav-active-pill[^}]*transform:\s*none/s);
  });
});
