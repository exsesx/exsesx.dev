import { describe, expect, test } from "bun:test";

const globalsUrl = new URL("../styles/globals.css", import.meta.url);

function getRuleBody(css: string, selector: string) {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`${escapedSelector}\\s*\\{(?<body>[\\s\\S]*?)\\n\\}`))?.groups?.body ?? "";
}

describe("glass tier contracts", () => {
  test("defines reduced-transparency-safe light frost", async () => {
    const css = await Bun.file(globalsUrl).text();
    const frostRule = getRuleBody(css, ".glass-frost");

    expect(frostRule).not.toBe("");
    expect(css).toMatch(
      /@media \(prefers-reduced-transparency: reduce\)[\s\S]*?\.glass-frost,[\s\S]*?backdrop-filter:\s*none/,
    );
  });
});
