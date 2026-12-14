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
    test("mounts masked masthead flurry and V-notch logo crystal in December, toggles cleanly, and persists", async ({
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

      // No fixed viewport snow overlay or pile container exists in Design D.
      await expect(page.locator("canvas.snow-layer")).toHaveCount(0);
      await expect(page.locator(".snow-piles")).toHaveCount(0);

      const mastheadSnow = page.locator('[data-masthead-snow="active"]');
      const logoSnow = page.locator('[data-logo-snow="active"]');

      await expect(mastheadSnow).toBeVisible();
      await expect(mastheadSnow).toHaveAttribute("data-snow-masked", "true");
      await expect(logoSnow).toBeVisible();

      const maskImage = await mastheadSnow.evaluate(el => {
        const style = getComputedStyle(el);
        return style.maskImage || style.webkitMaskImage;
      });
      expect(maskImage).toContain("data:image/png;base64,");

      // Flurry and logo crystal use finite animations (zero perpetual animations after settling).
      const animationCounts = await page.evaluate(() => {
        const snowAnims = document.getAnimations().filter(animation => {
          const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
          return target instanceof Element && (target.closest(".masthead-snow") || target.closest(".logo-mark-snow"));
        });
        const infinite = snowAnims.filter(animation => animation.effect?.getTiming().iterations === Infinity).length;
        return { total: snowAnims.length, infinite };
      });
      expect(animationCounts.total).toBeGreaterThan(0);
      expect(animationCounts.infinite).toBe(0);

      // Theme switching preserves both snow surfaces cleanly.
      const appearanceButton = page.getByRole("button", { name: /^Theme:/ });
      await appearanceButton.click();
      const snowItem = page.getByRole("menuitemcheckbox", { name: /Snow/ });
      await expect(snowItem).toBeVisible();
      await expect(snowItem).toHaveAttribute("aria-checked", "true");

      await page.getByRole("menuitemradio", { name: "Dark" }).click();
      await expect(page.locator("html")).toHaveClass(/dark/);
      await expect(mastheadSnow).toBeVisible();
      await expect(logoSnow).toBeVisible();

      await appearanceButton.click();
      await page.getByRole("menuitemradio", { name: "Light" }).click();
      await expect(page.locator("html")).toHaveClass(/light/);
      await expect(mastheadSnow).toBeVisible();
      await expect(logoSnow).toBeVisible();

      // Turning Snow off unmounts both surfaces immediately and persists across reload.
      await appearanceButton.click();
      await snowItem.click();
      await expect(snowItem).toHaveAttribute("aria-checked", "false");
      await expect(mastheadSnow).toHaveCount(0);
      await expect(logoSnow).toHaveCount(0);

      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-season", "winter");
      await expect(mastheadSnow).toHaveCount(0);
      await expect(logoSnow).toHaveCount(0);

      // Re-enabling Snow remounts both surfaces and reapplies the avoidance mask.
      await appearanceButton.click();
      await page.getByRole("menuitemcheckbox", { name: /Snow/ }).click();
      await expect(mastheadSnow).toBeVisible();
      await expect(mastheadSnow).toHaveAttribute("data-snow-masked", "true");
      await expect(logoSnow).toBeVisible();

      // Turning Motion off disables Snow and unmounts both surfaces.
      const motionItem = page.getByRole("menuitemcheckbox", { name: /Motion/ });
      await motionItem.click();
      await expect(mastheadSnow).toHaveCount(0);
      await expect(logoSnow).toHaveCount(0);
      await expect(page.getByRole("menuitemcheckbox", { name: /Snow/ })).toBeDisabled();

      await motionItem.click();
      await expect(mastheadSnow).toBeVisible();
      await expect(logoSnow).toBeVisible();
      await expect(page.getByRole("menuitemcheckbox", { name: /Snow/ })).toBeEnabled();

      expect(consoleErrors).toEqual([]);
    });

    test("suppresses snow in blog focus mode and restores it on exit", { tag: "@desktop-only" }, async ({ page }) => {
      await freezeClockTo(page, "2026-12-14T12:00:00Z");
      await page.goto("/blog/en/codex-agents-v2");

      const mastheadSnow = page.locator('[data-masthead-snow="active"]');
      const logoSnow = page.locator('[data-logo-snow="active"]');
      await expect(mastheadSnow).toBeVisible();
      await expect(logoSnow).toBeVisible();
      await expect(page.getByRole("button", { name: "Toggle keyboard shortcuts" })).toBeVisible();

      await page.keyboard.press("Control+.");
      await expect(page.locator('[data-blog-focus="true"]')).toBeVisible();
      await expect(mastheadSnow).toHaveCount(0);
      await expect(logoSnow).toHaveCount(0);

      await page.keyboard.press("Control+.");
      await expect(page.locator('[data-blog-focus="true"]')).toHaveCount(0);
      await expect(mastheadSnow).toBeVisible();
      await expect(logoSnow).toBeVisible();
    });

    test("does not mount snow or show the Snow menu item outside December", async ({ page }) => {
      await freezeClockTo(page, "2026-07-14T12:00:00Z");
      await page.goto("/");

      await expect(page.locator("html")).not.toHaveAttribute("data-season", "winter");
      await expect(page.locator('[data-masthead-snow="active"]')).toHaveCount(0);
      await expect(page.locator('[data-logo-snow="active"]')).toHaveCount(0);

      await page.getByRole("button", { name: /^Theme:/ }).click();
      await expect(page.getByRole("menuitemcheckbox", { name: /Motion/ })).toBeVisible();
      await expect(page.getByRole("menuitemcheckbox", { name: /Snow/ })).toHaveCount(0);
    });

    test("keeps snow disabled when prefers-reduced-motion is enabled", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await freezeClockTo(page, "2026-12-14T12:00:00Z");
      await page.goto("/");

      await expect(page.locator("html")).toHaveAttribute("data-season", "winter");
      await expect(page.locator('[data-masthead-snow="active"]')).toHaveCount(0);
      await expect(page.locator('[data-logo-snow="active"]')).toHaveCount(0);

      await page.getByRole("button", { name: /^Theme:/ }).click();
      const snowItem = page.getByRole("menuitemcheckbox", { name: /Snow/ });
      await expect(snowItem).toBeVisible();
      await expect(snowItem).toBeDisabled();
      await expect(snowItem).toHaveAttribute("aria-checked", "false");
    });
  });
}
