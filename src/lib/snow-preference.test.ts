import { afterEach, describe, expect, test } from "bun:test";
import {
  getServerSnowSnapshot,
  getSnowSnapshot,
  SNOW_STORAGE_KEY,
  setSnowEnabled,
  subscribeToSnow,
} from "./snow-preference";

const originalWindow = globalThis.window;
const originalDocument = globalThis.document;
const originalMutationObserver = globalThis.MutationObserver;

function setGlobal(name: "document" | "window" | "MutationObserver", value: unknown) {
  Object.defineProperty(globalThis, name, { configurable: true, value, writable: true });
}

function installTestEnvironment({
  season,
  throwOnGet = false,
  throwOnSet = false,
}: {
  season?: string;
  throwOnGet?: boolean;
  throwOnSet?: boolean;
}) {
  const eventTarget = new EventTarget();
  const storedValues = new Map<string, string>();
  const dataset: Record<string, string | undefined> = season === undefined ? {} : { season };
  let observerCallback: (() => void) | null = null;
  let disconnected = false;

  setGlobal(
    "MutationObserver",
    class {
      constructor(callback: () => void) {
        observerCallback = callback;
      }

      observe() {}

      disconnect() {
        disconnected = true;
      }
    },
  );

  setGlobal("window", {
    addEventListener: eventTarget.addEventListener.bind(eventTarget),
    dispatchEvent: eventTarget.dispatchEvent.bind(eventTarget),
    localStorage: {
      getItem: (key: string) => {
        if (throwOnGet) throw new Error("Storage read blocked");
        return storedValues.get(key) ?? null;
      },
      setItem: (key: string, value: string) => {
        if (throwOnSet) throw new Error("QuotaExceededError");
        storedValues.set(key, value);
      },
    },
    removeEventListener: eventTarget.removeEventListener.bind(eventTarget),
  });
  setGlobal("document", { documentElement: { dataset } });

  return {
    dataset,
    storedValues,
    emitStorage(key: string | null) {
      const event = new Event("storage");
      Object.defineProperty(event, "key", { value: key });
      eventTarget.dispatchEvent(event);
    },
    emitSeasonChange(nextSeason?: string) {
      if (nextSeason === undefined) {
        delete dataset.season;
      } else {
        dataset.season = nextSeason;
      }
      observerCallback?.();
    },
    isDisconnected: () => disconnected,
  };
}

afterEach(() => {
  setGlobal("window", originalWindow);
  setGlobal("document", originalDocument);
  setGlobal("MutationObserver", originalMutationObserver);
});

describe("snow preference", () => {
  test("renders out-of-season on the server and outside winter", () => {
    expect(getServerSnowSnapshot()).toBe("out-of-season");

    installTestEnvironment({ season: undefined });
    expect(getSnowSnapshot()).toBe("out-of-season");

    installTestEnvironment({ season: "pride" });
    expect(getSnowSnapshot()).toBe("out-of-season");
  });

  test("defaults to on in winter and persists visitor toggles", () => {
    const { storedValues } = installTestEnvironment({ season: "winter" });

    expect(getSnowSnapshot()).toBe("on");

    setSnowEnabled(false);
    expect(getSnowSnapshot()).toBe("off");
    expect(storedValues.get(SNOW_STORAGE_KEY)).toBe("false");

    setSnowEnabled(true);
    expect(getSnowSnapshot()).toBe("on");
    expect(storedValues.get(SNOW_STORAGE_KEY)).toBe("true");
  });

  test("keeps the in-memory toggle working when setItem fails while getItem still succeeds", () => {
    const { storedValues } = installTestEnvironment({ season: "winter", throwOnSet: true });
    storedValues.set(SNOW_STORAGE_KEY, "true");

    setSnowEnabled(false);

    expect(getSnowSnapshot()).toBe("off");

    setSnowEnabled(true);

    expect(getSnowSnapshot()).toBe("on");
  });

  test("falls back to volatile state when storage reads and writes both throw", () => {
    installTestEnvironment({ season: "winter", throwOnGet: true, throwOnSet: true });

    setSnowEnabled(false);
    expect(getSnowSnapshot()).toBe("off");

    setSnowEnabled(true);
    expect(getSnowSnapshot()).toBe("on");
  });

  test("subscribes to season changes and relevant cross-tab storage updates", () => {
    const env = installTestEnvironment({ season: "winter", throwOnSet: true });
    let notifications = 0;

    const unsubscribe = subscribeToSnow(() => {
      notifications += 1;
    });

    setSnowEnabled(false);
    expect(getSnowSnapshot()).toBe("off");
    expect(notifications).toBe(1);

    // Unrelated storage key does not override local fallback or notify.
    env.emitStorage("exsesx:unrelated");
    expect(notifications).toBe(1);
    expect(getSnowSnapshot()).toBe("off");

    // Cross-tab update for snow key resets failed-write fallback and notifies.
    env.storedValues.set(SNOW_STORAGE_KEY, "true");
    env.emitStorage(SNOW_STORAGE_KEY);
    expect(notifications).toBe(2);
    expect(getSnowSnapshot()).toBe("on");

    // Season leaving winter notifies and reports out-of-season.
    env.emitSeasonChange(undefined);
    expect(notifications).toBe(3);
    expect(getSnowSnapshot()).toBe("out-of-season");

    unsubscribe();
    expect(env.isDisconnected()).toBe(true);
  });
});
