import { describe, expect, test } from "bun:test";
import { MOTION_ATTRIBUTES, ROUTE_TRANSITION_TYPES } from "./motion-contract";

const globalsCssUrl = new URL("../styles/globals.css", import.meta.url);
const appDocumentUrl = new URL("../components/AppDocument.tsx", import.meta.url);
const routeDocumentUrl = new URL("../components/RouteDocument.tsx", import.meta.url);
const blogFocusProviderUrl = new URL("../components/blog/BlogFocusProvider.tsx", import.meta.url);
const nextConfigUrl = new URL("../../next.config.mts", import.meta.url);

async function readGlobalsCss() {
  return Bun.file(globalsCssUrl).text();
}

function getReducedMotionActivePillRule(css: string) {
  const rule = css.match(
    /@variant reduced-motion \{(?:\s*\/\*[\s\S]*?\*\/)?\s*\.site-nav-active-pill\s*\{(?<body>[\s\S]*?)\n\s*\}\s*\n\}/,
  );

  return rule?.groups?.body ?? "";
}

describe("mobile navigation styles", () => {
  test("keeps the active nav pill positioned when reduced motion removes animation", async () => {
    const css = await readGlobalsCss();
    const activePillRule = getReducedMotionActivePillRule(css);

    expect(activePillRule).not.toBe("");
    // the translate parks the pill on the active tab; reduced motion may only
    // remove the slide, never the transform itself
    expect(activePillRule).not.toMatch(/transform:/);
    expect(activePillRule).toMatch(/transition:\s*none/);
  });

  test("names the route navigation transition contracts used by CSS", async () => {
    const css = await readGlobalsCss();

    expect(css).toContain(`html[${MOTION_ATTRIBUTES.viewTransitionNavigated}="true"]`);
    expect(css).toContain(`:active-view-transition-type(${ROUTE_TRANSITION_TYPES.navForward})`);
    expect(css).toContain(`:active-view-transition-type(${ROUTE_TRANSITION_TYPES.navBack})`);
  });

  test("does not put the app shell in an overflow container that disables sticky descendants", async () => {
    const [appDocument, blogFocusProvider] = await Promise.all([
      Bun.file(appDocumentUrl).text(),
      Bun.file(blogFocusProviderUrl).text(),
    ]);
    const appShell = `${appDocument}\n${blogFocusProvider}`;

    expect(appShell).not.toContain("overflow-x-hidden");
    expect(appShell).toContain("overflow-x-clip");
  });

  test("offers a localized keyboard escape route to the main content", async () => {
    const [appDocument, routeDocument] = await Promise.all([
      Bun.file(appDocumentUrl).text(),
      Bun.file(routeDocumentUrl).text(),
    ]);

    expect(appDocument).toContain("<SkipToContentLink />");
    expect(routeDocument).toContain('className="skip-to-content"');
    expect(routeDocument).toContain('href="#main-content"');
    expect(routeDocument).toContain('lang === "uk" ? "Перейти до основного вмісту" : "Skip to main content"');
  });

  test("keeps the Turbopack persistent build cache disabled", async () => {
    const nextConfig = await Bun.file(nextConfigUrl).text();

    // it shipped a stale compiled globals.css to production (new markup, old
    // stylesheet), which is how the nav pill broke on 2026-07-02
    expect(nextConfig).not.toMatch(/turbopackFileSystemCacheForBuild:\s*true/);
  });
});
