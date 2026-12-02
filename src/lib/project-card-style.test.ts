import { describe, expect, test } from "bun:test";

const globalsUrl = new URL("../styles/globals.css", import.meta.url);

describe("project card performance styles", () => {
  test("neutralizes shared project media transforms for reduced motion", async () => {
    const css = await Bun.file(globalsUrl).text();

    expect(css).toMatch(
      /@variant reduced-motion[\s\S]*?\.shared-project-media\s*\{[\s\S]*?transform:\s*none !important/,
    );
  });
});
