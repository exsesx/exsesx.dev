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

async function readMaskImage(page: Page) {
  return page.locator('[data-masthead-snow="active"]').evaluate(el => {
    const style = getComputedStyle(el);
    return style.maskImage || style.webkitMaskImage || "";
  });
}

if (!("Bun" in globalThis)) {
  test.describe("seasonal December snow", () => {
    test("masks copy and ECG trace, toggles in-place, persists, and settles cleanly with zero running animations", async ({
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
      await expect(page.locator("canvas.snow-layer")).toHaveCount(0);
      await expect(page.locator(".snow-piles")).toHaveCount(0);

      const mastheadSnow = page.locator('[data-masthead-snow="active"]');
      const logoSnow = page.locator('[data-logo-snow="active"]');

      await expect(mastheadSnow).toBeVisible();
      await expect(mastheadSnow).toHaveAttribute("data-snow-masked", "true");
      await expect(logoSnow).toBeVisible();

      // Decode the actual mask PNG and verify zero alpha over copy and the extended ECG trace,
      // plus non-zero alpha in open masthead space.
      const maskAudit = await mastheadSnow.evaluate(async snowEl => {
        const style = getComputedStyle(snowEl);
        const maskValue = style.maskImage || style.webkitMaskImage || "";
        const match = maskValue.match(/url\("?(data:image\/png;base64,[^")]+)"?\)/);
        if (!match) {
          throw new Error(`Expected PNG data URL mask, got: ${maskValue}`);
        }

        const img = new Image();
        img.src = match[1];
        await img.decode();

        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Missing 2d context");
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

        const fieldRect = snowEl.getBoundingClientRect();
        const alphaAt = (clientX: number, clientY: number) => {
          const mx = Math.min(
            canvas.width - 1,
            Math.max(0, Math.floor(((clientX - fieldRect.left) / fieldRect.width) * canvas.width)),
          );
          const my = Math.min(
            canvas.height - 1,
            Math.max(0, Math.floor(((clientY - fieldRect.top) / fieldRect.height) * canvas.height)),
          );
          return data[(my * canvas.width + mx) * 4 + 3];
        };

        const heading = document.querySelector("h1");
        if (!heading) throw new Error("Missing h1");
        const headingRect = heading.getBoundingClientRect();
        const copyAlpha = alphaAt(
          headingRect.left + headingRect.width * 0.25,
          headingRect.top + headingRect.height * 0.3,
        );

        const pulse = document.querySelector<HTMLElement>("[data-ascii-trace]");
        let ecgAlpha: number | null = null;
        if (pulse) {
          const pulseRect = pulse.getBoundingClientRect();
          const baseline = Number.parseFloat(pulse.dataset.asciiBaseline ?? "") || 0.5;
          const probeX = pulseRect.right + 48;
          const probeY = pulseRect.top + pulseRect.height * baseline;
          if (probeX < fieldRect.right - 16) {
            ecgAlpha = alphaAt(probeX, probeY);
          }
        }

        let maxAlpha = 0;
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] > maxAlpha) maxAlpha = data[i];
        }

        return { copyAlpha, ecgAlpha, maxAlpha };
      });

      expect(maskAudit.copyAlpha).toBe(0);
      if (maskAudit.ecgAlpha !== null) {
        expect(maskAudit.ecgAlpha).toBe(0);
      }
      expect(maskAudit.maxAlpha).toBeGreaterThan(100);

      // Same-document toggle off -> on without reloading exercises the cached-mask remount path.
      const appearanceButton = page.getByRole("button", { name: /^Theme:/ });
      await appearanceButton.click();
      const snowItem = page.getByRole("menuitemcheckbox", { name: /Snow/ });
      await expect(snowItem).toHaveAttribute("aria-checked", "true");

      await snowItem.click();
      await expect(snowItem).toHaveAttribute("aria-checked", "false");
      await expect(mastheadSnow).toHaveCount(0);
      await expect(logoSnow).toHaveCount(0);

      await snowItem.click();
      await expect(snowItem).toHaveAttribute("aria-checked", "true");
      await expect(mastheadSnow).toBeVisible();
      await expect(mastheadSnow).toHaveAttribute("data-snow-masked", "true");
      await expect(logoSnow).toBeVisible();

      // Theme switching preserves both surfaces.
      await page.getByRole("menuitemradio", { name: "Dark" }).click();
      await expect(page.locator("html")).toHaveClass(/dark/);
      await expect(logoSnow).toBeVisible();

      await appearanceButton.click();
      await page.getByRole("menuitemradio", { name: "Light" }).click();
      await expect(page.locator("html")).toHaveClass(/light/);
      await expect(logoSnow).toBeVisible();

      // Wait for finite flurry & logo animations to finish (<= 5.5s):
      // MastheadSnow unmounts completely, zero snow animations keep running,
      // settled V crystal sits inside the logo tile, and companion grains fade to 0.
      await expect(mastheadSnow).toHaveCount(0, { timeout: 6500 });

      await expect
        .poll(async () => {
          return page.evaluate(() => {
            const running = document.getAnimations().filter(animation => {
              const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
              return (
                animation.playState === "running" &&
                target instanceof Element &&
                Boolean(target.closest(".masthead-snow") || target.closest(".logo-mark-snow"))
              );
            });
            return running.length;
          });
        })
        .toBe(0);

      const logoSettlement = await page.evaluate(() => {
        const tile = document.querySelector(".site-nav-logo");
        const settle = document.querySelector(".logo-snow-settle");
        const grainA = document.querySelector(".logo-snow-grain-a");
        const grainB = document.querySelector(".logo-snow-grain-b");
        if (!tile || !settle || !grainA || !grainB) return null;

        const tileRect = tile.getBoundingClientRect();
        const settleRect = settle.getBoundingClientRect();
        return {
          inside:
            settleRect.width > 0 &&
            settleRect.height > 0 &&
            settleRect.left >= tileRect.left &&
            settleRect.right <= tileRect.right &&
            settleRect.top >= tileRect.top &&
            settleRect.bottom <= tileRect.bottom,
          centerOffsetX: Math.abs(settleRect.left + settleRect.width / 2 - (tileRect.left + tileRect.width / 2)),
          settleOpacity: Number.parseFloat(getComputedStyle(settle).opacity),
          grainAOpacity: Number.parseFloat(getComputedStyle(grainA).opacity),
          grainBOpacity: Number.parseFloat(getComputedStyle(grainB).opacity),
        };
      });

      expect(logoSettlement).not.toBeNull();
      expect(logoSettlement?.inside).toBe(true);
      expect(logoSettlement?.centerOffsetX).toBeLessThanOrEqual(2);
      expect(logoSettlement?.settleOpacity).toBeGreaterThan(0.9);
      expect(logoSettlement?.grainAOpacity).toBe(0);
      expect(logoSettlement?.grainBOpacity).toBe(0);

      // Persistence across reload when turned off, and Motion switch interaction.
      await appearanceButton.click();
      await page.getByRole("menuitemcheckbox", { name: /Snow/ }).click();
      await expect(logoSnow).toHaveCount(0);

      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-season", "winter");
      await expect(mastheadSnow).toHaveCount(0);
      await expect(logoSnow).toHaveCount(0);

      await appearanceButton.click();
      await page.getByRole("menuitemcheckbox", { name: /Snow/ }).click();
      await expect(logoSnow).toBeVisible();

      const motionItem = page.getByRole("menuitemcheckbox", { name: /Motion/ });
      await motionItem.click();
      await expect(mastheadSnow).toHaveCount(0);
      await expect(logoSnow).toHaveCount(0);
      await expect(page.getByRole("menuitemcheckbox", { name: /Snow/ })).toBeDisabled();

      await motionItem.click();
      await expect(logoSnow).toBeVisible();
      await expect(page.getByRole("menuitemcheckbox", { name: /Snow/ })).toBeEnabled();

      expect(consoleErrors).toEqual([]);
    });

    test("rebuilds the snow mask across breakpoint resize and client navigation", { tag: "@desktop-only" }, async ({
      page,
    }) => {
      await freezeClockTo(page, "2026-12-14T12:00:00Z");
      await page.goto("/");

      const mastheadSnow = page.locator('[data-masthead-snow="active"]');
      await expect(mastheadSnow).toHaveAttribute("data-snow-masked", "true");
      const initialMask = await readMaskImage(page);
      expect(initialMask).toContain("data:image/png;base64,");

      // Resize across the 1024px wide/narrow AsciiField breakpoint while flurry is active.
      await page.setViewportSize({ width: 900, height: 900 });
      await expect.poll(() => readMaskImage(page)).not.toBe(initialMask);
      await expect(mastheadSnow).toHaveAttribute("data-snow-masked", "true");

      // Client-side navigation mounts a fresh masked flurry on the destination masthead.
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.locator(".site-nav-switcher").getByRole("link", { name: "Projects" }).click();
      await expect(page).toHaveURL(/\/projects$/);
      await expect(mastheadSnow).toBeVisible();
      await expect(mastheadSnow).toHaveAttribute("data-snow-masked", "true");
      const projectsMask = await readMaskImage(page);
      expect(projectsMask).toContain("data:image/png;base64,");
      expect(projectsMask).not.toBe(initialMask);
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
