/*
 * The visitor's Snow setting, offered only in season. The no-flash script's
 * setSeason() marks html[data-season="winter"] in December and re-checks
 * hourly; that attribute is the single answer to "is it snow season". Snow is
 * motion, so callers also require Motion to be on.
 */
export const SNOW_CHANGE_EVENT = "exsesx:snow-change";
export const SNOW_STORAGE_KEY = "exsesx:snow";
const SNOW_SEASON = "winter";

export type SnowSetting = "out-of-season" | "on" | "off";

let volatileSnowEnabled: boolean | null = null;
// Set when the last write failed while reads still work (a full quota), so
// the stored value is stale and the in-memory one wins.
let didSnowWriteFail = false;

function getStoredSnowEnabled() {
  if (didSnowWriteFail && volatileSnowEnabled !== null) {
    return volatileSnowEnabled;
  }

  try {
    return window.localStorage.getItem(SNOW_STORAGE_KEY) !== "false";
  } catch {
    return volatileSnowEnabled ?? true;
  }
}

export function getSnowSnapshot(): SnowSetting {
  if (document.documentElement.dataset.season !== SNOW_SEASON) {
    return "out-of-season";
  }

  return getStoredSnowEnabled() ? "on" : "off";
}

// Pages are prerendered, so the server never knows the season. It renders no
// snow and no toggle; the client fills them in after hydration.
export function getServerSnowSnapshot(): SnowSetting {
  return "out-of-season";
}

export function subscribeToSnow(callback: () => void) {
  const seasonObserver = new MutationObserver(callback);
  const handleStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== SNOW_STORAGE_KEY) {
      return;
    }

    didSnowWriteFail = false;
    callback();
  };

  seasonObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-season"] });
  window.addEventListener(SNOW_CHANGE_EVENT, callback);
  window.addEventListener("storage", handleStorage);

  return () => {
    seasonObserver.disconnect();
    window.removeEventListener(SNOW_CHANGE_EVENT, callback);
    window.removeEventListener("storage", handleStorage);
  };
}

export function setSnowEnabled(enabled: boolean) {
  volatileSnowEnabled = enabled;

  try {
    window.localStorage.setItem(SNOW_STORAGE_KEY, String(enabled));
    didSnowWriteFail = false;
  } catch {
    // Restricted storage should not make the setting unusable.
    didSnowWriteFail = true;
  }

  window.dispatchEvent(new Event(SNOW_CHANGE_EVENT));
}
