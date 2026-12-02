import { describe, expect, test } from "bun:test";

const loaderUrl = new URL("../components/HotkeysLoader.tsx", import.meta.url);
const hotkeysUrl = new URL("../components/Hotkeys.tsx", import.meta.url);

describe("hotkey loading and motion contracts", () => {
  test("stands in for the corner hint with the dialog trigger's exact surface until it loads", async () => {
    const loader = await Bun.file(loaderUrl).text();
    const source = await Bun.file(hotkeysUrl).text();
    const hintClassName = /className="(hotkeys-corner-hint[^"]*)"/;

    expect(loader.match(hintClassName)?.[1]).toBe(source.match(hintClassName)?.[1]);
    expect(loader).toContain('aria-label="Toggle keyboard shortcuts"');
  });
});
