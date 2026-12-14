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
    test("mounts CSS snow continuously across scroll with 8px Safari inset, zero canvas/rAF, and clean toggles", async ({
      page,
      isMobile,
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

      // Zero canvas or pile container; logo remains clean (no winter logo mark).
      await expect(page.locator("canvas.snow-layer")).toHaveCount(0);
      await expect(page.locator(".snow-piles")).toHaveCount(0);
      await expect(page.locator('[data-logo-snow="active"]')).toHaveCount(0);

      const snowLayer = page.locator('[data-snow-layer="active"]');
      await expect(snowLayer).toBeVisible();

      // Verify Safari 26 4px edge-probe clearance (inset 8px on all four viewport edges).
      const inset = await snowLayer.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return {
          top: rect.top,
          left: rect.left,
          rightGap: window.innerWidth - rect.right,
          bottomGap: window.innerHeight - rect.bottom,
        };
      });
      expect(inset.top).toBeGreaterThanOrEqual(7.5);
      expect(inset.left).toBeGreaterThanOrEqual(7.5);
      expect(inset.rightGap).toBeGreaterThanOrEqual(7.5);
      expect(inset.bottomGap).toBeGreaterThanOrEqual(7.5);

      // Verify responsive flake counts (mobile subset vs full desktop) and active CSS motion.
      const visibleFlakes = await snowLayer.evaluate(el => {
        const flakes = Array.from(el.querySelectorAll(".snow-flake"));
        return flakes.filter(flake => getComputedStyle(flake).display !== "none").length;
      });
      if (isMobile) {
        expect(visibleFlakes).toBeGreaterThanOrEqual(12);
        expect(visibleFlakes).toBeLessThanOrEqual(20);
      } else {
        expect(visibleFlakes).toBe(28);
      }

      // Confirm flakes actively animate via CSS and remain visible when scrolled down.
      await page.evaluate(() => window.scrollTo(0, 700));
      await expect(snowLayer).toBeVisible();
      const firstFlake = snowLayer.locator(".snow-flake").first();
      const y1 = await firstFlake.evaluate(el => el.getBoundingClientRect().top);
      await page.waitForTimeout(250);
      const y2 = await firstFlake.evaluate(el => el.getBoundingClientRect().top);
      expect(y2).not.toBe(y1);

      // Theme switching preserves snow cleanly.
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

      // In-place toggle off -> on, plus reload persistence.
      await appearanceButton.click();
      await snowItem.click();
      await expect(snowItem).toHaveAttribute("aria-checked", "false");
      await expect(snowLayer).toHaveCount(0);

      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-season", "winter");
      await expect(snowLayer).toHaveCount(0);

      await appearanceButton.click();
      await page.getByRole("menuitemcheckbox", { name: /Snow/ }).click();
      await expect(snowLayer).toBeVisible();

      // Turning Motion off disables Snow and unmounts snow layer immediately.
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

      const snowLayer = page.locator('[data-snow-layer="active"]');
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
      await expect(page.locator('[data-snow-layer="active"]')).toHaveCount(0);

      await page.getByRole("button", { name: /^Theme:/ }).click();
      await expect(page.getByRole("menuitemcheckbox", { name: /Motion/ })).toBeVisible();
      await expect(page.getByRole("menuitemcheckbox", { name: /Snow/ })).toHaveCount(0);
    });

    test("keeps snow disabled when prefers-reduced-motion is enabled", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await freezeClockTo(page, "2026-12-14T12:00:00Z");
      await page.goto("/");

      await expect(page.locator("html")).toHaveAttribute("data-season", "winter");
      await expect(page.locator('[data-snow-layer="active"]')).toHaveCount(0);

      await page.getByRole("button", { name: /^Theme:/ }).click();
      const snowItem = page.getByRole("menuitemcheckbox", { name: /Snow/ });
      await expect(snowItem).toBeVisible();
      await expect(snowItem).toBeDisabled();
      await expect(snowItem).toHaveAttribute("aria-checked", "false");
    });
  });
}
