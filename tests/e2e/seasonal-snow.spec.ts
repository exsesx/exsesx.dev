import { expect, type Page, test } from "@playwright/test";

async function freezeClockTo(page: Page, isoDate: string) {
  await page.addInitScript(fixedIso => {
    const fixedMs = new Date(fixedIso).getTime();
    const RealDate = Date;

    class FixedDate extends RealDate {
      constructor(...args: unknown[]) {
        if (args.length === 0) {
          super(fixedMs);
        } else {
          // @ts-expect-error forwarding arbitrary Date constructor overloads
          super(...args);
        }
      }

      static override now() {
        return fixedMs;
      }
    }

    Object.defineProperty(window, "Date", {
      configurable: true,
      writable: true,
      value: FixedDate,
    });
  }, isoDate);
}

if (!("Bun" in globalThis)) {
  test.describe("seasonal December snow", () => {
    test("mounts snow in December, respects edge inset, toggles cleanly, and persists across reload", async ({
      page,
    }) => {
      const consoleErrors: string[] = [];
      page.on("console", message => {
        if (message.type() === "error") consoleErrors.push(message.text());
      });
      page.on("pageerror", error => {
        consoleErrors.push(error.message);
      });

      await freezeClockTo(page, "2026-12-14T12:00:00Z");
      await page.goto("/");

      await expect(page.locator("html")).toHaveAttribute("data-season", "winter");

      const snowLayer = page.locator("canvas.snow-layer");
      await expect(snowLayer).toBeVisible();
      await expect(page.locator(".snow-piles")).toBeAttached();

      // Verify Safari 26 4px edge-probe clearance (canvas inset 8px from every edge).
      const insetCheck = await snowLayer.evaluate(canvas => {
        const rect = canvas.getBoundingClientRect();
        return {
          top: rect.top,
          left: rect.left,
          rightGap: window.innerWidth - rect.right,
          bottomGap: window.innerHeight - rect.bottom,
          backingWidth: (canvas as HTMLCanvasElement).width,
          backingHeight: (canvas as HTMLCanvasElement).height,
        };
      });

      expect(insetCheck.top).toBeGreaterThanOrEqual(7.5);
      expect(insetCheck.left).toBeGreaterThanOrEqual(7.5);
      expect(insetCheck.rightGap).toBeGreaterThanOrEqual(7.5);
      expect(insetCheck.bottomGap).toBeGreaterThanOrEqual(7.5);
      await expect.poll(() => snowLayer.evaluate(canvas => (canvas as HTMLCanvasElement).width)).toBeGreaterThan(0);

      // Toggle theme light <-> dark while snow is active.
      const appearanceButton = page.getByRole("button", { name: /^Theme:/ });
      await appearanceButton.click();
      const snowItem = page.getByRole("menuitemcheckbox", { name: /Snow/ });
      await expect(snowItem).toBeVisible();
      await expect(snowItem).toHaveAttribute("aria-checked", "true");

      await page.getByRole("menuitemradio", { name: "Dark" }).click();
      await expect(page.locator("html")).toHaveClass(/dark/);
      await expect(snowLayer).toBeVisible();

      await appearanceButton.click();
      await page.getByRole("menuitemradio", { name: "Light" }).click();
      await expect(page.locator("html")).toHaveClass(/light/);
      await expect(snowLayer).toBeVisible();

      // Turn Snow off and confirm immediate unmount + reload persistence.
      await appearanceButton.click();
      await snowItem.click();
      await expect(snowItem).toHaveAttribute("aria-checked", "false");
      await expect(snowLayer).toHaveCount(0);

      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-season", "winter");
      await expect(snowLayer).toHaveCount(0);

      // Turn Snow back on, then verify turning Motion off disables Snow and unmounts canvas.
      await appearanceButton.click();
      await page.getByRole("menuitemcheckbox", { name: /Snow/ }).click();
      await expect(snowLayer).toBeVisible();

      const motionItem = page.getByRole("menuitemcheckbox", { name: /Motion/ });
      await motionItem.click();
      await expect(snowLayer).toHaveCount(0);
      await expect(page.getByRole("menuitemcheckbox", { name: /Snow/ })).toBeDisabled();

      await motionItem.click();
      await expect(snowLayer).toBeVisible();
      await expect(page.getByRole("menuitemcheckbox", { name: /Snow/ })).toBeEnabled();

      expect(consoleErrors).toEqual([]);
    });

    test("suppresses snow in blog focus mode and restores it on exit", { tag: "@desktop-only" }, async ({ page }) => {
      await freezeClockTo(page, "2026-12-14T12:00:00Z");
      await page.goto("/blog/en/codex-agents-v2");

      const snowLayer = page.locator("canvas.snow-layer");
      await expect(snowLayer).toBeVisible();
      await expect(page.getByRole("button", { name: "Toggle keyboard shortcuts" })).toBeVisible();

      await page.keyboard.press("Control+.");
      await expect(page.locator('[data-blog-focus="true"]')).toBeVisible();
      await expect(snowLayer).toHaveCount(0);

      await page.keyboard.press("Control+.");
      await expect(page.locator('[data-blog-focus="true"]')).toHaveCount(0);
      await expect(snowLayer).toBeVisible();
    });

    test("does not mount snow or show the Snow menu item outside December", async ({ page }) => {
      await freezeClockTo(page, "2026-07-14T12:00:00Z");
      await page.goto("/");

      await expect(page.locator("html")).not.toHaveAttribute("data-season", "winter");
      await expect(page.locator("canvas.snow-layer")).toHaveCount(0);

      await page.getByRole("button", { name: /^Theme:/ }).click();
      await expect(page.getByRole("menuitemcheckbox", { name: /Motion/ })).toBeVisible();
      await expect(page.getByRole("menuitemcheckbox", { name: /Snow/ })).toHaveCount(0);
    });

    test("keeps snow disabled when prefers-reduced-motion is enabled", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await freezeClockTo(page, "2026-12-14T12:00:00Z");
      await page.goto("/");

      await expect(page.locator("html")).toHaveAttribute("data-season", "winter");
      await expect(page.locator("canvas.snow-layer")).toHaveCount(0);

      await page.getByRole("button", { name: /^Theme:/ }).click();
      const snowItem = page.getByRole("menuitemcheckbox", { name: /Snow/ });
      await expect(snowItem).toBeVisible();
      await expect(snowItem).toBeDisabled();
      await expect(snowItem).toHaveAttribute("aria-checked", "false");
    });
  });
}
