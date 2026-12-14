import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  BLOG_HEADER_HIDE_AFTER,
  BLOG_HEADER_HIDE_START,
  BLOG_HEADER_REVEAL_DISTANCE,
  BLOG_HEADER_TOUCH_DIRECTION_CHANGE_DEADBAND,
  BLOG_HEADER_TOUCH_HIDE_DISTANCE,
  BLOG_HEADER_TOUCH_REVEAL_DISTANCE,
} from "../../src/lib/blog-focus";

type CvShareHarness = {
  openCalls: number;
  shareRejectionName: string | null;
  shareCalls: Array<{
    fileName: string | null;
    fileSize: number;
    fileType: string | null;
    userActivationActive: boolean;
  }>;
};

type ThemeSnapshot = {
  className: string;
  label: string | null;
  mode: string | null;
};

declare global {
  interface Window {
    __cvShareHarness: CvShareHarness;
    __copiedCode: string | null;
    __copyShouldFail: boolean;
    __localeSwitchThemeSnapshots: ThemeSnapshot[];
    __themeViewTransitionCalls: number;
  }
}

const TEST_PDF = "%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF";
const BLOG_ARTICLE_PATH = "/blog/en/codex-agents-v2";
const MERMAID_ARTICLE_PATH = "/blog/en/codex-memories";

async function scrollWithBlogIntent(page: Page, isMobile: boolean | undefined, deltaY: number) {
  if (isMobile) {
    await page.locator("body").dispatchEvent("touchmove");
  } else {
    await page.evaluate(distance => window.dispatchEvent(new WheelEvent("wheel", { deltaY: distance })), deltaY);
  }

  await page.evaluate(distance => window.scrollBy({ behavior: "instant" as ScrollBehavior, top: distance }), deltaY);
  await page.evaluate(
    () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
}

async function readTocHeaderGap(toc: Locator) {
  return toc.evaluate(element => {
    const header = document.querySelector(".site-header-nav-frame");

    if (!(header instanceof HTMLElement)) {
      throw new Error("Expected the Blog header frame");
    }

    return element.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
  });
}

async function installIosShareHarness(page: Page) {
  await page.addInitScript(() => {
    const harness: CvShareHarness = { openCalls: 0, shareCalls: [], shareRejectionName: null };

    window.__cvShareHarness = harness;

    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
    });
    Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: 5 });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: (data: ShareData) => {
        const file = data.files?.[0] ?? null;

        harness.shareCalls.push({
          fileName: file?.name ?? null,
          fileSize: file?.size ?? 0,
          fileType: file?.type ?? null,
          userActivationActive: navigator.userActivation?.isActive ?? false,
        });

        if (harness.shareRejectionName) {
          return Promise.reject(new DOMException("Share rejected", harness.shareRejectionName));
        }

        return Promise.resolve();
      },
    });

    window.open = () => {
      harness.openCalls += 1;
      return null;
    };
  });
}

function readCvShareHarness(page: Page) {
  return page.evaluate(() => window.__cvShareHarness);
}

if (!("Bun" in globalThis)) {
  test.describe("platform UI contracts", () => {
    test("header keeps the GitHub action compact on mobile", async ({ page, isMobile }) => {
      await page.goto("/project/this-is-language");

      const nav = page.locator(".site-nav-glass");
      const githubLink = nav.getByRole("link", { name: "GitHub" });
      const githubLabel = githubLink.locator("span");
      const githubIcon = githubLink.locator("svg");
      const themeButton = nav.getByRole("button", { name: /^Theme:/ });
      const themeIcon = themeButton.locator("svg").first();

      await expect(githubLink).toBeVisible();
      await expect(githubIcon).toHaveAttribute("stroke-width", "2.2");
      await expect(themeIcon).toHaveAttribute("stroke-width", "2.2");

      const [githubBounds, navBounds, githubRest, themeRest] = await Promise.all([
        githubLink.boundingBox(),
        nav.boundingBox(),
        githubLink.evaluate(element => getComputedStyle(element).backgroundColor),
        themeButton.evaluate(element => getComputedStyle(element).backgroundColor),
      ]);
      const viewport = page.viewportSize();

      expect(githubBounds).not.toBeNull();
      expect(navBounds).not.toBeNull();
      expect(viewport).not.toBeNull();
      expect((navBounds?.x ?? 0) + (navBounds?.width ?? 0)).toBeLessThanOrEqual(viewport?.width ?? 0);
      // Utility controls sit flat on the bar at rest; only the active tab's pill is filled.
      expect(githubRest).toBe("rgba(0, 0, 0, 0)");
      expect(themeRest).toBe(githubRest);

      if (isMobile) {
        // Touch controls are 44px from 360px up (Apple's minimum touch target).
        expect(githubBounds?.width).toBeCloseTo(44, 1);
        expect(githubBounds?.height).toBeCloseTo(44, 1);
        await expect(githubLabel).toHaveCSS("position", "absolute");
      } else {
        expect(githubBounds?.width).toBeGreaterThan(40);
        await expect(githubLabel).toHaveCSS("position", "static");
      }
    });

    test("header gives Back and the logo deliberate room on iPhone 17 Pro", { tag: "@mobile-only" }, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 402, height: 874 });
      await page.goto("/project/this-is-language");

      const nav = page.locator(".site-nav-glass");
      const backButton = nav.getByRole("button", { name: "Back" });
      const logoTile = nav.getByRole("link", { name: "Oleh Vanin home" }).locator(".logo-tile");

      await expect(backButton).toBeVisible();
      await expect(logoTile).toBeVisible();

      const [backBounds, logoBounds, navBounds] = await Promise.all([
        backButton.boundingBox(),
        logoTile.boundingBox(),
        nav.boundingBox(),
      ]);
      const viewport = page.viewportSize();

      expect(backBounds).not.toBeNull();
      expect(logoBounds).not.toBeNull();
      expect(navBounds).not.toBeNull();
      expect(viewport).not.toBeNull();
      expect(backBounds?.width).toBeCloseTo(44, 1);
      expect(backBounds?.height).toBeCloseTo(44, 1);
      expect(logoBounds?.width).toBeCloseTo(44, 1);
      expect(logoBounds?.height).toBeCloseTo(44, 1);
      expect((logoBounds?.x ?? 0) - ((backBounds?.x ?? 0) + (backBounds?.width ?? 0))).toBeGreaterThanOrEqual(6);
      expect(navBounds?.x).toBeGreaterThanOrEqual(0);
      expect((navBounds?.x ?? 0) + (navBounds?.width ?? 0)).toBeLessThanOrEqual(viewport?.width ?? 0);
    });

    test("Blog locale switching keeps RSS and the device theme stable", { tag: "@desktop-only" }, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on("console", message => {
        if (message.type() === "error") {
          consoleErrors.push(message.text());
        }
      });
      await page.emulateMedia({ colorScheme: "dark" });
      await page.addInitScript(() => {
        window.localStorage.setItem("exsesx:color-scheme", JSON.stringify("system"));
        window.__localeSwitchThemeSnapshots = [];
      });
      await page.goto("/blog/en");

      await expect(page.getByRole("link", { name: "RSS feed" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Theme: Device" })).toBeVisible();
      await expect(page.locator("html")).toHaveClass(/dark/);
      await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "system");

      await page.evaluate(() => {
        window.__localeSwitchThemeSnapshots = [];
        let frames = 0;
        const sampleTheme = () => {
          const themeButton = document.querySelector<HTMLButtonElement>('button[aria-label^="Theme:"]');
          window.__localeSwitchThemeSnapshots.push({
            className: document.documentElement.className,
            label: themeButton?.getAttribute("aria-label") ?? null,
            mode: document.documentElement.dataset.themeMode ?? null,
          });
          frames += 1;
          if (frames < 180) {
            requestAnimationFrame(sampleTheme);
          }
        };
        requestAnimationFrame(sampleTheme);
      });

      await Promise.all([page.waitForURL("**/blog/uk"), page.getByRole("link", { name: "UA", exact: true }).click()]);
      await page.evaluate(
        () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      );

      await expect(page.locator("html")).toHaveAttribute("lang", "uk");
      await expect(page.getByRole("link", { name: "RSS-стрічка" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Theme: Device" })).toBeVisible();
      await expect(page.locator("html")).toHaveClass(/dark/);
      await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "system");

      const snapshots = await page.evaluate(() => window.__localeSwitchThemeSnapshots);
      expect(snapshots.length).toBeGreaterThan(0);
      expect(snapshots.every(snapshot => snapshot.className.includes("dark"))).toBe(true);
      expect(snapshots.every(snapshot => snapshot.mode === "system")).toBe(true);
      expect(snapshots.every(snapshot => snapshot.label === "Theme: Device. Sound effects: on. Motion: on")).toBe(true);
      expect(consoleErrors).not.toContainEqual(expect.stringContaining("Encountered a script tag"));
    });

    test("Blog navigation and article content fit the 390px mobile viewport", { tag: "@mobile-only" }, async ({
      page,
    }) => {
      await page.goto("/projects");
      const blogLink = page.getByRole("link", { name: "Blog", exact: true });
      await expect(blogLink).toBeVisible();
      await expect(blogLink).toHaveAttribute("href", "/blog/en");
      await Promise.all([page.waitForURL("**/blog/en"), blogLink.click()]);

      await expect(page).toHaveTitle("Oleh Vanin - Blog");
      await expect(page.getByRole("link", { name: "Blog", exact: true })).toHaveAttribute("aria-current", "page");
      await expect(page.locator(".site-nav-active-pill")).toHaveAttribute("data-active-nav", "blog");
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expectPageToFitViewport(page);

      await Promise.all([
        page.waitForURL("**/blog/en/switching-from-fish-to-nushell"),
        page.getByRole("link", { name: "Why I replaced Fish with Nushell", exact: true }).click(),
      ]);
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "Why I replaced Fish with Nushell",
        }),
      ).toBeVisible();
      await expect(page).toHaveTitle("Oleh Vanin - Why I replaced Fish with Nushell for structured data");
      await expectPageToFitViewport(page);
    });

    test("Pele camera preserves scrolling and supports pointer, keyboard, and touch gestures", async ({
      page,
      isMobile,
    }) => {
      await page.goto(MERMAID_ARTICLE_PATH);

      const diagram = page.locator(".blog-mermaid").first();
      const viewport = diagram.getByTestId("mermaid-viewport");
      const toolbar = diagram.getByRole("toolbar", { name: "Diagram controls" });
      const zoomOut = toolbar.getByRole("button", { name: "Zoom out" });
      const resetZoom = toolbar.locator('[data-mermaid-control="reset"]');
      const zoomIn = toolbar.getByRole("button", { name: "Zoom in" });
      const svg = viewport.locator("svg");

      // Diagrams draw as they near the viewport.
      await diagram.scrollIntoViewIfNeeded();
      await expect(diagram).toHaveAttribute("data-state", "ready", { timeout: 15_000 });
      await expect(svg).toHaveClass(/\bpele-flowchart\b/);
      await expect(viewport).toBeVisible();
      await expect(zoomIn).toBeEnabled();
      await expect(toolbar.getByRole("button")).toHaveCount(isMobile ? 2 : 3);
      await expect(toolbar).toHaveAttribute("data-zoomed", "false");
      await expect(zoomOut).toHaveAttribute("data-mermaid-control", "zoom-out");
      await expect(resetZoom).toHaveAttribute("data-mermaid-control", "reset");
      await expect(zoomIn).toHaveAttribute("data-mermaid-control", "zoom-in");
      await expect(toolbar.locator(".blog-mermaid-zoom-step")).toHaveCount(2);
      await expect(resetZoom.locator(".blog-mermaid-reset-chip")).toHaveText("100%");
      await expect(toolbar.getByRole("button", { name: "Move", exact: true })).toHaveCount(0);
      await expect(diagram.getByTestId("mermaid-gesture-hint")).toHaveCount(0);
      await expect(diagram).toHaveAttribute("data-zoom", "100");
      const baseViewBox = await svg.getAttribute("viewBox");
      expect(baseViewBox).not.toBeNull();

      if (isMobile) {
        await expect(zoomOut).toHaveCSS("position", "absolute");
        await expect(zoomIn).toHaveCSS("position", "absolute");
        await expect(resetZoom).toHaveCSS("opacity", "0");
        await expect(resetZoom).toHaveCSS("pointer-events", "none");

        await pinchMermaidWithPointers(viewport);
        await expect.poll(async () => Number(await diagram.getAttribute("data-zoom"))).toBeGreaterThan(210);
        await expect(toolbar).toHaveAttribute("data-zoomed", "true");
        await expect(toolbar.getByRole("button")).toHaveCount(3);
        await expect(resetZoom).toBeEnabled();
        await expect(resetZoom).toHaveCSS("opacity", "1");
        await expect(resetZoom).toHaveCSS("pointer-events", "auto");
        const [resetBounds, chipBounds] = await Promise.all([
          resetZoom.boundingBox(),
          resetZoom.locator(".blog-mermaid-reset-chip").boundingBox(),
        ]);
        expect(resetBounds?.height).toBeCloseTo(44, 0);
        expect(chipBounds?.height).toBeCloseTo(24, 0);

        const viewBoxBeforeTouchDrag = await svg.getAttribute("viewBox");
        await dragMermaidWithTouchPointer(viewport);
        await expect.poll(() => svg.getAttribute("viewBox")).not.toBe(viewBoxBeforeTouchDrag);
        await resetZoom.click();
        await expect(diagram).toHaveAttribute("data-zoom", "100");
        await expect(toolbar).toHaveAttribute("data-zoomed", "false");
        await expect(resetZoom).toHaveCSS("opacity", "0");
        return;
      }

      await expect(viewport).toHaveCSS("cursor", "default");
      await viewport.click();
      await expect(diagram).toHaveAttribute("data-zoom", "100");
      await viewport.dblclick();
      await expect(diagram).toHaveAttribute("data-zoom", "100");
      const zoomInBoundsAt100 = await zoomIn.boundingBox();
      expect(zoomInBoundsAt100).not.toBeNull();

      await zoomIn.click();
      await expect(diagram).toHaveAttribute("data-zoom", "125");
      await expect(toolbar).toHaveAttribute("data-zoomed", "true");
      await expect(resetZoom).toHaveText("125%");
      await expect(viewport).toHaveCSS("cursor", "grab");
      const zoomInBoundsAt125 = await zoomIn.boundingBox();
      expect(zoomInBoundsAt125).not.toBeNull();
      expect(zoomInBoundsAt125?.x).toBeCloseTo(zoomInBoundsAt100?.x ?? 0, 1);
      await zoomOut.click();
      await expect(diagram).toHaveAttribute("data-zoom", "100");
      await expect(toolbar).toHaveAttribute("data-zoomed", "false");
      await zoomIn.click();
      await resetZoom.click();
      await expect(diagram).toHaveAttribute("data-zoom", "100");

      await viewport.scrollIntoViewIfNeeded();
      const viewportBounds = await viewport.boundingBox();
      expect(viewportBounds).not.toBeNull();
      const pointer = {
        x: (viewportBounds?.x ?? 0) + (viewportBounds?.width ?? 0) / 2,
        y: (viewportBounds?.y ?? 0) + (viewportBounds?.height ?? 0) / 2,
      };
      await page.mouse.move(pointer.x, pointer.y);

      const scrollBeforeWheel = await page.evaluate(() => window.scrollY);
      await page.mouse.wheel(0, 240);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrollBeforeWheel);
      await expect(diagram).toHaveAttribute("data-zoom", "100");

      await viewport.scrollIntoViewIfNeeded();
      const wheelBounds = await viewport.boundingBox();
      expect(wheelBounds).not.toBeNull();
      await page.mouse.move(
        (wheelBounds?.x ?? 0) + (wheelBounds?.width ?? 0) / 2,
        (wheelBounds?.y ?? 0) + (wheelBounds?.height ?? 0) / 2,
      );
      await page.keyboard.down("Control");
      try {
        await page.mouse.wheel(0, -120);
      } finally {
        await page.keyboard.up("Control");
      }
      await expect.poll(async () => Number(await diagram.getAttribute("data-zoom"))).toBeGreaterThan(100);
      await resetZoom.click();

      await zoomIn.click();
      await viewport.scrollIntoViewIfNeeded();
      const panBounds = await viewport.boundingBox();
      expect(panBounds).not.toBeNull();
      await page.mouse.move(
        (panBounds?.x ?? 0) + (panBounds?.width ?? 0) / 2,
        (panBounds?.y ?? 0) + (panBounds?.height ?? 0) / 2,
      );
      const viewBoxBeforeWheelPan = await svg.getAttribute("viewBox");
      const scrollBeforeWheelPan = await page.evaluate(() => window.scrollY);
      await page.mouse.wheel(120, 0);
      await expect.poll(() => svg.getAttribute("viewBox")).not.toBe(viewBoxBeforeWheelPan);
      expect(await page.evaluate(() => window.scrollY)).toBe(scrollBeforeWheelPan);

      // Pan past the bottom edge, then keep scrolling with the small horizontal drift a trackpad adds. A zoomed diagram
      // owns the gesture, so the page must not move even once the camera has nowhere left to go.
      for (let step = 0; step < 8; step += 1) {
        await page.mouse.wheel(0, 400);
      }
      await viewport.scrollIntoViewIfNeeded();
      const edgeBounds = await viewport.boundingBox();
      expect(edgeBounds).not.toBeNull();
      await page.mouse.move(
        (edgeBounds?.x ?? 0) + (edgeBounds?.width ?? 0) / 2,
        (edgeBounds?.y ?? 0) + (edgeBounds?.height ?? 0) / 2,
      );
      const viewBoxAtCameraEdge = await svg.getAttribute("viewBox");
      const scrollAtCameraEdge = await page.evaluate(() => window.scrollY);
      for (let step = 0; step < 4; step += 1) {
        await page.mouse.wheel(-3, 240);
      }
      // The drift still pans sideways, but the camera stays pinned to the bottom edge and the page stays put.
      const edgeY = Number((viewBoxAtCameraEdge ?? "").split(/\s+/)[1]);
      await expect.poll(async () => Number(((await svg.getAttribute("viewBox")) ?? "").split(/\s+/)[1])).toBe(edgeY);
      expect(await page.evaluate(() => window.scrollY)).toBe(scrollAtCameraEdge);
      await resetZoom.click();

      await zoomIn.click();
      const viewBoxBeforeDrag = await svg.getAttribute("viewBox");
      const [baseX = 0, baseY = 0] = (baseViewBox ?? "").split(/\s+/).map(Number);
      const [currentX = 0, currentY = 0] = (viewBoxBeforeDrag ?? "").split(/\s+/).map(Number);
      const dragDeltaX = currentX > baseX + 0.01 ? 48 : -48;
      const dragDeltaY = currentY > baseY + 0.01 ? 32 : -32;
      await viewport.scrollIntoViewIfNeeded();
      const dragBounds = await viewport.boundingBox();
      expect(dragBounds).not.toBeNull();
      const dragStart = {
        x: (dragBounds?.x ?? 0) + (dragBounds?.width ?? 0) / 2,
        y: (dragBounds?.y ?? 0) + (dragBounds?.height ?? 0) / 2,
      };
      await page.mouse.move(dragStart.x, dragStart.y);
      await page.mouse.down();
      await page.mouse.move(dragStart.x + dragDeltaX, dragStart.y + dragDeltaY, { steps: 4 });
      await page.mouse.up();
      await expect.poll(() => svg.getAttribute("viewBox")).not.toBe(viewBoxBeforeDrag);

      await viewport.focus();
      await expect(viewport).toBeFocused();
      await page.keyboard.press("Home");
      await expect(diagram).toHaveAttribute("data-zoom", "100");
      await expect(svg).toHaveAttribute("viewBox", baseViewBox ?? "");
    });

    test("Blog code blocks wrap locally and preserve exact clipboard content", async ({ page, isMobile }) => {
      await page.addInitScript(() => {
        window.__copiedCode = null;
        window.__copyShouldFail = false;

        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText(value: string) {
              if (window.__copyShouldFail) {
                return Promise.reject(new DOMException("Copy rejected", "NotAllowedError"));
              }

              window.__copiedCode = value;
              return Promise.resolve();
            },
          },
        });
      });
      await page.goto(MERMAID_ARTICLE_PATH);

      const codeBlock = page.locator(".blog-code-block").first();
      const pre = codeBlock.locator("pre");
      const toolbar = codeBlock.getByRole("group", { name: "Code actions" });
      const wrapButton = toolbar.locator('[data-code-action="wrap"]');
      const copyButton = toolbar.locator('[data-code-action="copy"]');
      const source = await pre.innerText();

      await expect(page.locator(".blog-code-block")).toHaveCount(3);
      await expect(toolbar.locator('[data-slot="tooltip-trigger"]')).toHaveCount(2);
      await expect(codeBlock).toHaveAttribute("data-wrap", "false");
      await expect(wrapButton).toHaveAttribute("aria-pressed", "false");
      await expect(pre).toHaveCSS("overscroll-behavior-x", "none");

      const [wrapBounds, copyBounds, toolbarBounds, preBounds] = await Promise.all([
        wrapButton.boundingBox(),
        copyButton.boundingBox(),
        toolbar.boundingBox(),
        pre.boundingBox(),
      ]);
      // The actions sit in the header row, above the code, so no line can run underneath them.
      expect((toolbarBounds?.y ?? 0) + (toolbarBounds?.height ?? 0)).toBeLessThanOrEqual((preBounds?.y ?? 0) + 0.5);
      const expectedButtonSize = isMobile ? 44 : 36;
      expect(wrapBounds?.width).toBeCloseTo(expectedButtonSize, 1);
      expect(wrapBounds?.height).toBeCloseTo(expectedButtonSize, 1);
      expect(copyBounds?.width).toBeCloseTo(expectedButtonSize, 1);
      expect(copyBounds?.height).toBeCloseTo(expectedButtonSize, 1);

      if (!isMobile) {
        await copyButton.focus();
        await page.keyboard.press("Shift+Tab");
        await expect(wrapButton).toBeFocused();
        const tooltip = page.locator('[data-slot="tooltip-content"][data-open]');
        await expect(tooltip).toBeVisible();
        await expect(tooltip).toHaveText("Wrap lines");
        await tooltip.evaluate(element => {
          element.dataset.sharedCodeTooltip = "true";
        });

        await copyButton.focus();
        await expect(copyButton).toBeFocused();
        await expect(page.locator('[data-slot="tooltip-content"][data-open]')).toHaveCount(1);
        const sharedTooltip = page.locator('[data-shared-code-tooltip="true"]');
        await expect(sharedTooltip).toHaveAttribute("data-open", "");
        await expect(sharedTooltip).toHaveText("Copy code");

        await page.keyboard.press("Escape");
        await expect(sharedTooltip).toBeHidden();
        await expect(copyButton).toBeFocused();
      }

      await wrapButton.click();
      await expect(codeBlock).toHaveAttribute("data-wrap", "true");
      await expect(wrapButton).toHaveAttribute("aria-pressed", "true");
      await expect(pre).toHaveCSS("overflow-x", "hidden");
      await expect(pre.locator("code")).toHaveCSS("min-width", "0px");

      if (isMobile) {
        await expect(page.locator('[data-slot="tooltip-content"][data-open]')).toBeHidden();
      }

      await page.emulateMedia({ reducedMotion: "reduce" });

      const copyStateIcon = copyButton.locator(".blog-code-state-icon");
      const copyStatePath = copyStateIcon.locator("path");
      const idleIconPath = await copyStatePath.getAttribute("d");

      await copyStateIcon.evaluate(element => {
        element.dataset.morphIdentity = "preserved";
      });

      await copyButton.click();
      await expect(copyButton).toHaveAttribute("aria-label", "Code copied");
      await expect.poll(() => page.evaluate(() => window.__copiedCode)).toBe(source);
      await expect(codeBlock.getByRole("status")).toHaveText("Code copied");
      await expect(copyStateIcon).toHaveAttribute("data-morph-identity", "preserved");
      await expect.poll(() => copyStatePath.getAttribute("d")).not.toBe(idleIconPath);

      const copiedIconPath = await copyStatePath.getAttribute("d");

      await page.waitForTimeout(100);
      await expect(copyStatePath).toHaveAttribute("d", copiedIconPath ?? "");

      await page.evaluate(() => {
        window.__copyShouldFail = true;
      });
      await copyButton.click();
      await expect(copyButton).toHaveAttribute("aria-label", "Couldn't copy code");
      await expect(codeBlock.getByRole("status")).toHaveText("Couldn't copy code");
      await expect(copyStateIcon).toHaveAttribute("data-morph-identity", "preserved");
      await expect.poll(() => copyStatePath.getAttribute("d")).not.toBe(copiedIconPath);

      if (isMobile) {
        const overflowingBlock = page.locator(".blog-code-block").nth(1);
        const overflowingPre = overflowingBlock.locator("pre");
        const overflowingWrap = overflowingBlock.locator('[data-code-action="wrap"]');

        await overflowingPre.evaluate(element => {
          element.scrollLeft = 48;
        });
        const savedScrollLeft = await overflowingPre.evaluate(element => element.scrollLeft);
        expect(savedScrollLeft).toBeGreaterThan(0);

        await overflowingWrap.click();
        await expect(overflowingBlock).toHaveAttribute("data-wrap", "true");
        await overflowingWrap.click();
        await expect(overflowingBlock).toHaveAttribute("data-wrap", "false");
        await expect.poll(() => overflowingPre.evaluate(element => element.scrollLeft)).toBe(savedScrollLeft);
      }

      await page.emulateMedia({ media: "print", reducedMotion: "no-preference" });
      await expect(toolbar).toBeHidden();
      await expect(pre).toHaveCSS("white-space", "pre-wrap");

      await page.emulateMedia({ media: "screen" });
      await page.goto("/blog/en/switching-from-fish-to-nushell");
      const nushellCaption = page
        .locator('figcaption[data-rehype-pretty-code-title][data-language="nu"]')
        .filter({ hasText: "Package scripts as a table" });
      await expect(nushellCaption).toBeVisible();
      await expect(nushellCaption.locator(".blog-code-language")).toHaveText("nu");
      const longCaption = page
        .locator('figcaption[data-rehype-pretty-code-title][data-language="nu"]')
        .filter({ hasText: "~/.config/nushell/modules/utilities.nu" });
      await expect(longCaption).toBeVisible();
      await expect.poll(() => longCaption.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);

      await page.goto("/blog/uk/codex-memories");
      const ukrainianToolbar = page.locator(".blog-code-block").first().getByRole("group", { name: "Дії з кодом" });
      await expect(ukrainianToolbar.getByRole("button", { name: "Переносити рядки" })).toBeVisible();
      await expect(ukrainianToolbar.getByRole("button", { name: "Копіювати код" })).toBeVisible();
    });

    test("Blog Focus has no header control and remains a desktop-only shortcut", async ({ page, isMobile }) => {
      await page.goto("/blog/en");
      await expect(page.getByRole("button", { name: "Focus" })).toHaveCount(0);
      await expect(page.locator(".site-nav-glass").getByRole("link", { name: "GitHub" })).toBeVisible();

      await page.goto(BLOG_ARTICLE_PATH);

      const root = page.locator('[data-blog-article="true"]');
      await expect(page.getByRole("button", { name: "Focus" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Exit focus" })).toHaveCount(0);

      if (!isMobile) {
        await expect(page.getByRole("button", { name: "Toggle keyboard shortcuts" })).toBeVisible();
      }

      await page.keyboard.press("Control+.");

      if (isMobile) {
        await expect(root).not.toHaveAttribute("data-blog-focus", "true");
        return;
      }

      await expect(root).toHaveAttribute("data-blog-focus", "true");
      await expect(page.locator(".site-header-nav-frame")).toBeHidden();
      await expect(page.locator(".site-header-fade")).toBeHidden();
      await expect(page.locator(".site-version-tag")).toBeHidden();
      const readingProgress = page.locator(".blog-reading-progress");
      await expect(readingProgress).toBeHidden();
      await page.evaluate(() => {
        const article = document.getElementById("article-content");

        if (!article) {
          throw new Error("Expected article content");
        }

        window.scrollTo(0, article.getBoundingClientRect().top + window.scrollY + 240);
      });
      await expect(readingProgress).toBeVisible();
      await expect(page.locator(".blog-toc-desktop")).toBeVisible();

      await page.keyboard.press("Control+.");
      await expect(root).not.toHaveAttribute("data-blog-focus", "true");
    });

    test("Blog Focus shortcuts respect dialog, reading focus, and Back Escape precedence", {
      tag: "@desktop-only",
    }, async ({ page }) => {
      await page.goto(BLOG_ARTICLE_PATH);

      const root = page.locator('[data-blog-article="true"]');
      const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
      const themeTrigger = page.getByRole("button", { name: "Theme: Device" });

      await themeTrigger.click();
      await expect(page.getByRole("menu", { name: "Theme: Device" })).toBeVisible();

      await page.keyboard.press("Control+.");
      await expect(root).toHaveAttribute("data-blog-focus", "true");
      await expect(page.getByRole("menu", { name: "Theme: Device" })).toBeHidden();
      await expect(page.locator("#main-content")).toBeFocused();
      await page.keyboard.press("Control+.");
      await expect(root).not.toHaveAttribute("data-blog-focus", "true");
      await page.keyboard.press("Control+.");
      await expect(root).toHaveAttribute("data-blog-focus", "true");

      await page.keyboard.press("Control+/");
      await expect(dialog).toBeVisible();

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(root).toHaveAttribute("data-blog-focus", "true");
      await expect(page.locator("#main-content")).toBeFocused();

      await page.keyboard.press("Escape");
      await expect(root).not.toHaveAttribute("data-blog-focus", "true");
      await expect(page).toHaveURL(new RegExp(`${BLOG_ARTICLE_PATH}$`));

      await Promise.all([page.waitForURL("**/blog/en"), page.keyboard.press("Escape")]);
      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`${BLOG_ARTICLE_PATH}$`));
      await expect(page.locator('[data-blog-article="true"]')).not.toHaveAttribute("data-blog-focus", "true");
    });

    test("passive Blog header stays full size, hides, and needs deliberate upward intent to reveal", async ({
      page,
      isMobile,
    }) => {
      await page.goto(BLOG_ARTICLE_PATH);

      const root = page.locator('[data-blog-article="true"]');
      const headerFrame = page.locator(".site-header-nav-frame");
      const title = page.getByRole("heading", { level: 1 });
      const toc = page.locator(isMobile ? ".blog-toc-mobile-shell" : ".blog-toc-desktop");
      const hideAfter = isMobile ? BLOG_HEADER_HIDE_START + BLOG_HEADER_TOUCH_HIDE_DISTANCE : BLOG_HEADER_HIDE_AFTER;
      const revealDistance = isMobile ? BLOG_HEADER_TOUCH_REVEAL_DISTANCE : BLOG_HEADER_REVEAL_DISTANCE;

      await expect(root).toHaveAttribute("data-blog-header-motion", "instant");
      await scrollWithBlogIntent(page, isMobile, hideAfter - 1);

      await expect(headerFrame).toHaveAttribute("data-condensed", "true");
      await expect(root).not.toHaveAttribute("data-blog-passive-hidden", "true");
      const visibleTransform = await headerFrame.evaluate(element => {
        const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform);

        return {
          scaleX: matrix.a,
          scaleY: matrix.d,
          translateY: matrix.m42,
        };
      });
      expect(visibleTransform.scaleX).toBeCloseTo(1, 3);
      expect(visibleTransform.scaleY).toBeCloseTo(1, 3);
      expect(visibleTransform.translateY).toBeCloseTo(0, 1);

      await scrollWithBlogIntent(page, isMobile, 1);

      await expect(root).toHaveAttribute("data-blog-passive-hidden", "true");
      await expect(headerFrame).toBeHidden();
      await expect(title).toBeInViewport();

      await scrollWithBlogIntent(page, isMobile, 640);
      await expect(toc).toBeVisible();
      if (isMobile) {
        await expect(toc).toHaveAttribute("data-toc-launcher-state", "docked");
      }

      const reversalDeadband = isMobile ? BLOG_HEADER_TOUCH_DIRECTION_CHANGE_DEADBAND : 0;
      await scrollWithBlogIntent(page, isMobile, -(revealDistance + reversalDeadband - 1));
      await expect(root).toHaveAttribute("data-blog-passive-hidden", "true");

      await scrollWithBlogIntent(page, isMobile, -1);
      await expect(root).not.toHaveAttribute("data-blog-passive-hidden", "true");
      await expect(headerFrame).toBeVisible();

      if (isMobile) {
        await expect(toc).toHaveAttribute("data-toc-launcher-state", "docked");
        await expect(page.getByTestId("mobile-toc-trigger")).toBeVisible();
      } else {
        await expect.poll(async () => readTocHeaderGap(toc)).toBeCloseTo(16, 0);
      }

      if (isMobile) {
        await scrollWithBlogIntent(
          page,
          isMobile,
          BLOG_HEADER_TOUCH_HIDE_DISTANCE + BLOG_HEADER_TOUCH_DIRECTION_CHANGE_DEADBAND,
        );
        await expect(root).toHaveAttribute("data-blog-passive-hidden", "true");

        await scrollWithBlogIntent(
          page,
          isMobile,
          -(BLOG_HEADER_TOUCH_REVEAL_DISTANCE + BLOG_HEADER_TOUCH_DIRECTION_CHANGE_DEADBAND),
        );
        await expect(root).not.toHaveAttribute("data-blog-passive-hidden", "true");
      }

      if (!isMobile) {
        const firstTocLink = toc.getByRole("link", { name: "The short version", exact: true });
        const firstLinkIsClickable = await firstTocLink.evaluate(element => {
          const bounds = element.getBoundingClientRect();
          const y = bounds.top + bounds.height / 2;

          return [0.25, 0.5, 0.75].every(position => {
            const hitTarget = document.elementFromPoint(bounds.left + bounds.width * position, y);
            return hitTarget === element || (hitTarget !== null && element.contains(hitTarget));
          });
        });

        expect(firstLinkIsClickable).toBe(true);
        await firstTocLink.click();
        await expect(page).toHaveURL(/#the-short-version$/);
      }
    });

    test("keyboard scrolling changes passive Blog header state without spatial motion", {
      tag: "@desktop-only",
    }, async ({ page }) => {
      await page.goto(BLOG_ARTICLE_PATH);

      const root = page.locator('[data-blog-article="true"]');
      const headerFrame = page.locator(".site-header-nav-frame");
      const toc = page.locator(".blog-toc-desktop");

      await page.keyboard.press("PageDown");

      await expect(root).toHaveAttribute("data-blog-passive-hidden", "true");
      await expect(root).toHaveAttribute("data-blog-header-motion", "instant");
      await expect(headerFrame).toBeHidden();
      await expect(toc).toHaveCSS("transition-duration", "0s");

      await page.keyboard.press("Home");

      await expect(root).not.toHaveAttribute("data-blog-passive-hidden", "true");
      await expect(root).toHaveAttribute("data-blog-header-motion", "instant");
      await expect(headerFrame).toBeVisible();
      await expect(toc).toHaveCSS("transition-duration", "0s");
    });

    test("passive Blog header starts hidden at a restored reading position", async ({ page, isMobile }) => {
      await page.goto(BLOG_ARTICLE_PATH);

      const root = page.locator('[data-blog-article="true"]');
      const headerFrame = page.locator(".site-header-nav-frame");
      const mobileToc = page.locator(".blog-toc-mobile-shell");

      await expect(root).toHaveAttribute("data-blog-header-motion", "instant");
      await page.evaluate(() => {
        const article = document.getElementById("article-content");
        if (!article) {
          throw new Error("Blog article content is missing");
        }

        const articleTop = article.getBoundingClientRect().top + window.scrollY;
        window.scrollTo(0, articleTop + 240);
      });
      await page.evaluate(
        () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      );

      await expect(root).toHaveAttribute("data-blog-passive-hidden", "true");
      await expect(headerFrame).toBeHidden();
      if (isMobile) {
        await expect(mobileToc).toHaveAttribute("data-toc-launcher-state", "docked");
        await expect(page.getByTestId("mobile-toc-trigger")).toBeVisible();
      }

      await scrollWithBlogIntent(page, isMobile, 160);

      await expect(root).toHaveAttribute("data-blog-passive-hidden", "true");
      await expect(headerFrame).toBeHidden();

      await scrollWithBlogIntent(page, isMobile, -320);

      await expect(root).not.toHaveAttribute("data-blog-passive-hidden", "true");
      await expect(headerFrame).toBeVisible();
    });

    test("theme dropdown stays anchored and applies a selected mode", async ({ page }) => {
      await page.addInitScript(() => {
        window.localStorage.setItem("exsesx:color-scheme", JSON.stringify("light"));
        window.__themeViewTransitionCalls = 0;
        document.startViewTransition = (options => {
          window.__themeViewTransitionCalls += 1;
          const updateCallback = typeof options === "function" ? options : options?.update;
          void updateCallback?.();
          return { finished: Promise.resolve() } as ViewTransition;
        }) as Document["startViewTransition"];
      });
      await page.goto("/");

      const trigger = page.getByRole("button", { name: "Theme: Light" });
      await trigger.click();

      const menu = page.getByRole("menu");
      await expect(menu).toBeVisible();
      await expect(menu).toHaveAccessibleName("Theme: Light. Sound effects: on. Motion: on");

      const bounds = await menu.boundingBox();
      const viewport = page.viewportSize();

      expect(bounds).not.toBeNull();
      expect(viewport).not.toBeNull();
      expect(bounds?.x).toBeGreaterThanOrEqual(0);
      expect(bounds?.y).toBeGreaterThanOrEqual(0);
      expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(viewport?.width ?? 0);

      await page.getByRole("menuitemradio", { name: "Device" }).focus();
      await page.keyboard.press("Tab");
      await expect(menu).toBeHidden();

      await trigger.click();
      await page.getByRole("menuitemradio", { name: "Dark" }).click();

      await expect(menu).toBeHidden();
      await expect(page.locator("html")).toHaveClass(/dark/);
      const darkTrigger = page.getByRole("button", { name: "Theme: Dark" });
      await expect(darkTrigger).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.localStorage.getItem("exsesx:color-scheme"))).toBe('"dark"');

      await darkTrigger.press("Enter");
      await expect(menu).toBeVisible();
      await page.keyboard.press("Home");
      await expect(page.getByRole("menuitemradio", { name: "Light" })).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(menu).toBeHidden();
      await expect(page.locator("html")).toHaveClass(/light/);
      await expect(page.getByRole("button", { name: "Theme: Light" })).toBeVisible();
      expect(await page.evaluate(() => window.__themeViewTransitionCalls)).toBe(0);
    });

    test("sound effects stay controllable and persist across visits", async ({ page }) => {
      await page.goto("/");
      await page.evaluate(() => window.localStorage.removeItem("exsesx:sound-effects"));
      await page.reload();

      const enabledTrigger = page.getByRole("button", { name: "Theme: Device. Sound effects: on" });
      await enabledTrigger.click();

      const menu = page.getByRole("menu");
      const soundToggle = page.getByRole("menuitemcheckbox", { name: "Sound effects" });

      await expect(soundToggle).toBeChecked();
      await soundToggle.click();
      await expect(menu).toBeVisible();
      await expect(soundToggle).not.toBeChecked();
      await expect(page.getByRole("button", { name: "Theme: Device. Sound effects: off" })).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.localStorage.getItem("exsesx:sound-effects"))).toBe("false");

      await page.reload();
      const disabledTrigger = page.getByRole("button", { name: "Theme: Device. Sound effects: off" });
      await disabledTrigger.click();
      const persistedToggle = page.getByRole("menuitemcheckbox", { name: "Sound effects" });
      await expect(persistedToggle).not.toBeChecked();
      await persistedToggle.click();
      await expect(persistedToggle).toBeChecked();
      await expect.poll(() => page.evaluate(() => window.localStorage.getItem("exsesx:sound-effects"))).toBe("true");
    });

    test("shortcuts use the shared focus-trapping dialog and restore focus", { tag: "@desktop-only" }, async ({
      page,
    }) => {
      await page.goto("/");

      const trigger = page.getByRole("button", { name: "Toggle keyboard shortcuts" });
      await trigger.click();

      const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
      await expect(dialog).toBeVisible();
      await expect(page.getByRole("button", { name: "Close keyboard shortcuts" })).toBeFocused();

      await page.keyboard.press("Tab");
      await expect(dialog.getByRole("checkbox", { name: "Character shortcuts" })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Close keyboard shortcuts" })).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(dialog.getByRole("checkbox", { name: "Character shortcuts" })).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(page.getByRole("button", { name: "Close keyboard shortcuts" })).toBeFocused();

      await page.keyboard.press("Escape");

      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });

    test("keyboard recovery clears the 404 actions in short landscape", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 568, height: 320 });
      await page.goto("/missing-page");
      await page.getByRole("link", { name: "See the work" }).focus();
      await page.keyboard.press("Tab");

      const restart = page.getByRole("button", { name: "Restart the pulse" });
      await expect(restart).toBeFocused();
      const actions = await page.locator(".not-found-actions").boundingBox();
      const recovery = await restart.boundingBox();

      expect((actions?.y ?? 0) + (actions?.height ?? 0)).toBeLessThan(recovery?.y ?? 0);
    });

    test("project details and external links have separate hit areas", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/projects");
      const rows = page.getByRole("list", { name: "Projects" }).locator(":scope > li:has(a[target='_blank'])");
      await expect(rows.first()).toBeVisible();

      for (const row of await rows.all()) {
        const details = await row.getByRole("link", { name: /^View details for/ }).boundingBox();
        const external = await row.locator("a[target='_blank']").boundingBox();

        expect(details).not.toBeNull();
        expect(external).not.toBeNull();
        expect((details?.y ?? 0) + (details?.height ?? 0)).toBeLessThanOrEqual(external?.y ?? 0);
      }
    });

    test("project motion video starts from a poster and exposes playback control", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/project/this-is-language");

      const video = page.locator("video");
      const playbackControl = page.getByRole("button", { name: "Play This is Language motion preview" });

      await expect(video).toBeVisible();
      await expect(video).not.toHaveAttribute("autoplay", "");
      await expect(playbackControl).toBeVisible();
      expect(await playbackControl.evaluate(element => getComputedStyle(element).transitionProperty)).not.toContain(
        "transform",
      );
    });

    test("seasonal logo motion is CSS-owned and respects reduced motion", { tag: "@desktop-only" }, async ({
      page,
    }) => {
      await page.goto("/");
      await page.evaluate(() => {
        document.documentElement.dataset.season = "pride";
      });

      const stripes = page.locator(".logo-mark-pride-stripes");
      await expect(stripes).toHaveCSS("animation-name", "logo-pride-stripes");

      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(stripes).toHaveCSS("animation-name", "none");
    });

    test("native metadata routes reflect current project data", { tag: "@desktop-only" }, async ({ request }) => {
      const [sitemapResponse, robotsResponse] = await Promise.all([
        request.get("/sitemap.xml"),
        request.get("/robots.txt"),
      ]);
      const sitemap = await sitemapResponse.text();
      const robots = await robotsResponse.text();

      expect(sitemapResponse.ok()).toBe(true);
      expect(sitemap).toContain("https://exsesx.dev/project/controlup");
      expect(sitemap).toContain("https://exsesx.dev/llms.txt");
      expect(robotsResponse.ok()).toBe(true);
      expect(robots).toContain("User-Agent: GPTBot");
      expect(robots).toContain("Sitemap: https://exsesx.dev/sitemap.xml");
    });

    test("iOS prepares a cold CV before invoking share in a fresh click", { tag: "@desktop-only" }, async ({
      page,
    }) => {
      let releasePdf = () => {};
      const pdfGate = new Promise<void>(resolve => {
        releasePdf = resolve;
      });
      let pdfRequests = 0;
      let popups = 0;

      page.on("popup", () => {
        popups += 1;
      });
      await installIosShareHarness(page);
      await page.route("**/api/resume/pdf", async route => {
        pdfRequests += 1;
        await pdfGate;
        await route.fulfill({ body: TEST_PDF, contentType: "application/pdf", status: 200 });
      });
      await page.goto("/");
      await page.evaluate(
        () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      );

      const initialUrl = page.url();
      const actionsTrigger = page.getByRole("button", { name: "Show CV actions" });

      await actionsTrigger.click();
      await expect(page.getByRole("menuitem", { name: "Preparing CV" })).toBeDisabled();
      await expect.poll(() => pdfRequests).toBe(1);
      expect(page.url()).toBe(initialUrl);

      releasePdf();

      const shareAction = page.getByRole("menuitem", { name: "Share CV" });
      await expect(shareAction).toBeEnabled();
      await shareAction.click();
      await expect.poll(async () => (await readCvShareHarness(page)).shareCalls.length).toBe(1);

      let harness = await readCvShareHarness(page);
      expect(harness.shareCalls[0]).toMatchObject({
        fileName: "Oleh Vanin CV.pdf",
        fileType: "application/pdf",
        userActivationActive: true,
      });
      expect(harness.shareCalls[0]?.fileSize).toBeGreaterThan(0);
      expect(harness.openCalls).toBe(0);
      expect(popups).toBe(0);
      expect(page.url()).toBe(initialUrl);

      await page.evaluate(() => {
        window.__cvShareHarness.shareRejectionName = "NotAllowedError";
      });
      await actionsTrigger.click();
      await page.getByRole("menuitem", { name: "Share CV" }).click();
      await expect.poll(async () => (await readCvShareHarness(page)).shareCalls.length).toBe(2);
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));

      harness = await readCvShareHarness(page);
      expect(harness.shareCalls[1]?.userActivationActive).toBe(true);
      await expect.poll(() => pdfRequests).toBe(1);
      expect(harness.openCalls).toBe(0);
      expect(page.url()).toBe(initialUrl);

      await page.evaluate(() => {
        window.__cvShareHarness.shareRejectionName = null;
      });
      await actionsTrigger.click();
      await page.getByRole("menuitem", { name: "Share CV" }).click();
      await expect.poll(async () => (await readCvShareHarness(page)).shareCalls.length).toBe(3);
      harness = await readCvShareHarness(page);
      expect(pdfRequests).toBe(1);
      expect(harness.openCalls).toBe(0);
      expect(page.url()).toBe(initialUrl);
    });

    test("iOS CV preparation failure retries in place without opening the PDF", { tag: "@desktop-only" }, async ({
      page,
    }) => {
      let releaseRetry = () => {};
      const retryGate = new Promise<void>(resolve => {
        releaseRetry = resolve;
      });
      let pdfRequests = 0;
      let popups = 0;

      page.on("popup", () => {
        popups += 1;
      });
      await installIosShareHarness(page);
      await page.route("**/api/resume/pdf", async route => {
        pdfRequests += 1;

        if (pdfRequests === 1) {
          await route.fulfill({ body: "unavailable", contentType: "text/plain", status: 503 });
          return;
        }

        await retryGate;
        await route.fulfill({ body: TEST_PDF, contentType: "application/pdf", status: 200 });
      });
      await page.goto("/");
      await page.evaluate(
        () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      );

      const initialUrl = page.url();
      await page.getByRole("button", { name: "Show CV actions" }).click();

      const retryAction = page.getByRole("menuitem", { name: "Retry share" });
      await expect(retryAction).toBeEnabled();
      expect((await readCvShareHarness(page)).openCalls).toBe(0);
      expect(page.url()).toBe(initialUrl);

      await retryAction.click();
      await expect(page.getByRole("menuitem", { name: "Preparing CV" })).toBeDisabled();
      await expect.poll(() => pdfRequests).toBe(2);
      releaseRetry();

      const shareAction = page.getByRole("menuitem", { name: "Share CV" });
      await expect(shareAction).toBeEnabled();
      await shareAction.click();
      await expect.poll(async () => (await readCvShareHarness(page)).shareCalls.length).toBe(1);

      const harness = await readCvShareHarness(page);
      expect(harness.openCalls).toBe(0);
      expect(popups).toBe(0);
      expect(page.url()).toBe(initialUrl);
    });

    test("keeps both halves of the CV split button full-height and clickable near their edges", async ({ page }) => {
      await page.goto("/");

      const openCvLink = page.getByRole("link", { name: "Open CV" });
      const actionsTrigger = page.getByRole("button", { name: "Show CV actions" });
      await expect(openCvLink).toBeVisible();
      await expect(actionsTrigger).toBeVisible();

      // Wait for any hero entrance scale animation to finish before checking painted geometry.
      await expect
        .poll(async () => {
          return openCvLink.evaluate(link => {
            const wrapper = link.parentElement;
            if (!wrapper) throw new Error("Missing CV wrapper");
            const trigger = wrapper.querySelector('button[aria-label="Show CV actions"]');
            if (!trigger) throw new Error("Missing CV trigger");

            const wrapperStyle = getComputedStyle(wrapper);
            const wrapperRect = wrapper.getBoundingClientRect();
            const innerHeight =
              wrapperRect.height -
              Number.parseFloat(wrapperStyle.borderTopWidth) -
              Number.parseFloat(wrapperStyle.borderBottomWidth);

            return {
              wrapperHeight: Math.round(wrapperRect.height * 10) / 10,
              linkDelta: Math.abs(link.getBoundingClientRect().height - innerHeight),
              triggerDelta: Math.abs(trigger.getBoundingClientRect().height - innerHeight),
            };
          });
        })
        .toEqual({
          wrapperHeight: 48,
          linkDelta: expect.any(Number),
          triggerDelta: expect.any(Number),
        });

      const geometry = await openCvLink.evaluate(link => {
        const wrapper = link.parentElement;
        if (!wrapper) throw new Error("Missing CV wrapper");
        const trigger = wrapper.querySelector('button[aria-label="Show CV actions"]');
        if (!trigger) throw new Error("Missing CV trigger");

        const wrapperStyle = getComputedStyle(wrapper);
        const wrapperRect = wrapper.getBoundingClientRect();
        const innerHeight =
          wrapperRect.height -
          Number.parseFloat(wrapperStyle.borderTopWidth) -
          Number.parseFloat(wrapperStyle.borderBottomWidth);

        return {
          wrapperHeight: wrapperRect.height,
          innerHeight,
          linkHeight: link.getBoundingClientRect().height,
          triggerHeight: trigger.getBoundingClientRect().height,
        };
      });

      expect(geometry.wrapperHeight).toBeCloseTo(48, 0);
      expect(geometry.linkHeight).toBeCloseTo(geometry.innerHeight, 0);
      expect(geometry.triggerHeight).toBeCloseTo(geometry.innerHeight, 0);

      // Verify clicks near the top and bottom edges of the trigger open and close the menu.
      const box = await actionsTrigger.boundingBox();
      if (!box) throw new Error("Missing CV trigger box");

      await actionsTrigger.click({ position: { x: box.width / 2, y: 3 } });
      await expect(page.getByRole("menu")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toBeHidden();

      await actionsTrigger.click({ position: { x: box.width / 2, y: box.height - 3 } });
      await expect(page.getByRole("menu")).toBeVisible();
    });
  });
}

async function expectPageToFitViewport(page: Page) {
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(390);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
    .toBeLessThanOrEqual(0);

  const [mainBounds, navBounds] = await Promise.all([
    page.locator("main").boundingBox(),
    page.locator(".site-nav-glass").boundingBox(),
  ]);

  expect(mainBounds).not.toBeNull();
  expect(navBounds).not.toBeNull();
  expect(mainBounds?.x ?? -1).toBeGreaterThanOrEqual(0);
  expect((mainBounds?.x ?? 0) + (mainBounds?.width ?? 0)).toBeLessThanOrEqual(391);
  expect(navBounds?.x ?? -1).toBeGreaterThanOrEqual(0);
  expect((navBounds?.x ?? 0) + (navBounds?.width ?? 0)).toBeLessThanOrEqual(391);
}

async function pinchMermaidWithPointers(viewport: Locator) {
  await viewport.scrollIntoViewIfNeeded();
  const bounds = await viewport.boundingBox();
  expect(bounds).not.toBeNull();

  const centerX = (bounds?.x ?? 0) + (bounds?.width ?? 0) / 2;
  const centerY = (bounds?.y ?? 0) + (bounds?.height ?? 0) / 2;
  const pointer = (pointerId: number, clientX: number, isPrimary: boolean, buttons: number) => ({
    bubbles: true,
    button: 0,
    buttons,
    cancelable: true,
    clientX,
    clientY: centerY,
    composed: true,
    isPrimary,
    pointerId,
    pointerType: "touch",
  });
  const firstStart = pointer(41, centerX - 24, true, 1);
  const secondStart = pointer(42, centerX + 24, false, 1);

  await viewport.dispatchEvent("pointerdown", firstStart);
  await viewport.dispatchEvent("pointerdown", secondStart);

  for (let step = 1; step <= 4; step += 1) {
    const halfDistance = 24 + step * 6;
    await viewport.dispatchEvent("pointermove", pointer(41, centerX - halfDistance, true, 1));
    await viewport.dispatchEvent("pointermove", pointer(42, centerX + halfDistance, false, 1));
  }

  await viewport.dispatchEvent("pointerup", pointer(41, centerX - 48, true, 0));
  await viewport.dispatchEvent("pointerup", pointer(42, centerX + 48, false, 0));
}

async function dragMermaidWithTouchPointer(viewport: Locator) {
  const bounds = await viewport.boundingBox();
  expect(bounds).not.toBeNull();

  const startX = (bounds?.x ?? 0) + (bounds?.width ?? 0) / 2;
  const startY = (bounds?.y ?? 0) + (bounds?.height ?? 0) / 2;
  const pointer = (clientX: number, clientY: number, buttons: number) => ({
    bubbles: true,
    button: 0,
    buttons,
    cancelable: true,
    clientX,
    clientY,
    composed: true,
    isPrimary: true,
    pointerId: 43,
    pointerType: "touch",
  });

  await viewport.dispatchEvent("pointerdown", pointer(startX, startY, 1));
  await viewport.dispatchEvent("pointermove", pointer(startX + 48, startY + 32, 1));
  await viewport.dispatchEvent("pointerup", pointer(startX + 48, startY + 32, 0));
}
