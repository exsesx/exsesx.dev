import { describe, expect, test } from "bun:test";
import { DrawerBackdropCssVariables, DrawerPopupCssVariables } from "@base-ui/react/drawer";
import { createNoFlashScript, DRAWER_SWIPE_PROPERTIES } from "./no-flash-script";

describe("no-flash script", () => {
  test("pre-registers the swipe properties Base UI's Drawer registers on first open", () => {
    const names = DRAWER_SWIPE_PROPERTIES.map(property => property.name);

    expect(names.sort()).toEqual(
      [
        DrawerPopupCssVariables.swipeMovementX,
        DrawerPopupCssVariables.swipeMovementY,
        DrawerPopupCssVariables.snapPointOffset,
        DrawerBackdropCssVariables.swipeProgress,
        DrawerPopupCssVariables.swipeStrength,
      ].sort(),
    );
  });

  test("marks html[data-season] as winter in December, pride in June, and unset otherwise", () => {
    const script = createNoFlashScript("#131313", "#f6f3ef");

    const runInMonth = (isoDate: string) => {
      const dataset: Record<string, string> = {};
      const classes = new Set<string>();
      const meta = { content: "", isConnected: true, setAttribute: () => {} };
      const fakeElement = {
        classList: {
          add: (name: string) => classes.add(name),
          remove: (name: string) => classes.delete(name),
          contains: (name: string) => classes.has(name),
        },
        dataset,
        style: { setProperty: () => {}, backgroundColor: "", colorScheme: "" },
      };
      const fakeDocument = {
        documentElement: fakeElement,
        querySelector: () => meta,
        createElement: () => meta,
        head: { appendChild: () => {} },
      };
      const fakeWindow = {
        matchMedia: () => ({ media: "(prefers-color-scheme: dark)", matches: false, addEventListener: () => {} }),
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        setInterval: () => 1,
        addEventListener: () => {},
      };
      const fakeStorage = { getItem: () => null };
      const fixedTime = new Date(isoDate).getTime();
      const FakeDate = class extends Date {
        constructor() {
          super(fixedTime);
        }
      };

      const fn = new Function("window", "document", "localStorage", "Date", "CSS", script);
      fn(fakeWindow, fakeDocument, fakeStorage, FakeDate, undefined);

      return dataset.season;
    };

    expect(runInMonth("2026-12-14T12:00:00Z")).toBe("winter");
    expect(runInMonth("2026-06-14T12:00:00Z")).toBe("pride");
    expect(runInMonth("2026-07-14T12:00:00Z")).toBeUndefined();
  });
});
