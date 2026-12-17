import { getAdjacentPrimaryNavHref, isBlogPostPath, type NavbarHotkeyDirection } from "./routes";

export const BLOG_FOCUS_HOTKEY_ACTION = "blog-focus" as const;
export const CHARACTER_SHORTCUTS_CHANGE_EVENT = "exsesx:character-shortcuts-change";
export const CHARACTER_SHORTCUTS_STORAGE_KEY = "exsesx:character-shortcuts";

let volatileCharacterShortcutsEnabled: boolean | null = null;

function getStoredCharacterShortcutsEnabled() {
  if (typeof window === "undefined") {
    return true;
  }

  try {
    return window.localStorage.getItem(CHARACTER_SHORTCUTS_STORAGE_KEY) !== "false";
  } catch {
    return volatileCharacterShortcutsEnabled ?? true;
  }
}

export function getCharacterShortcutsSnapshot() {
  return getStoredCharacterShortcutsEnabled();
}

export function getServerCharacterShortcutsSnapshot() {
  return true;
}

export function subscribeToCharacterShortcuts(callback: () => void) {
  window.addEventListener(CHARACTER_SHORTCUTS_CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);

  return () => {
    window.removeEventListener(CHARACTER_SHORTCUTS_CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function setCharacterShortcutsEnabled(enabled: boolean) {
  volatileCharacterShortcutsEnabled = enabled;

  try {
    window.localStorage.setItem(CHARACTER_SHORTCUTS_STORAGE_KEY, String(enabled));
  } catch {}

  window.dispatchEvent(new Event(CHARACTER_SHORTCUTS_CHANGE_EVENT));
}

// A keydown captured before the shortcut dialog loaded, replayed once it mounts.
export type QueuedHotkey = Pick<KeyboardEventInit, "altKey" | "ctrlKey" | "key" | "metaKey" | "shiftKey">;

export type PlatformModifierKey = {
  key: "⌘" | "⌃";
};

export interface HotkeyShortcut<TAction extends string = string> {
  sequence: readonly string[];
  action: TAction;
}

export interface HotkeyInputCapabilities {
  hasHover: boolean;
  hasCoarsePointer: boolean;
}

export type HotkeyRouteAction = "home" | "projects" | "blog";

export type { NavbarHotkeyDirection };

export type HotkeyState<TAction extends string = string> = {
  isModalOpen: boolean;
  lastRepeatableAction: TAction | null;
  pendingSequence: string[];
};

export type HotkeyDecisionInput = {
  altKey?: boolean;
  characterShortcutsEnabled: boolean;
  ctrlKey?: boolean;
  defaultPrevented?: boolean;
  isEditableTarget?: boolean;
  isBlogFocusActive?: boolean;
  isBlogFocusShortcutEnabled?: boolean;
  key: string;
  metaKey?: boolean;
  pathname: string;
  shiftKey?: boolean;
};

export type HotkeyDecision<TAction extends string = string> = {
  action?: TAction | typeof BLOG_FOCUS_HOTKEY_ACTION;
  nextState: HotkeyState<TAction>;
  preventDefault: boolean;
};

type HotkeyDecisionOptions<TAction extends string> = {
  input: HotkeyDecisionInput;
  repeatableActions: ReadonlySet<TAction>;
  shortcuts: readonly HotkeyShortcut<TAction>[];
  state: HotkeyState<TAction>;
};

export function shouldEnableHotkeys(capabilities: HotkeyInputCapabilities) {
  return capabilities.hasHover || !capabilities.hasCoarsePointer;
}

export function getNavbarHotkeyRoute(pathname: string, direction: NavbarHotkeyDirection) {
  return getAdjacentPrimaryNavHref(pathname, direction);
}

export function getHotkeyDecision<TAction extends string>({
  input,
  repeatableActions,
  shortcuts,
  state,
}: HotkeyDecisionOptions<TAction>): HotkeyDecision<TAction> {
  if (input.defaultPrevented || input.isEditableTarget) {
    return keepState(state);
  }

  if (input.key === "Escape") {
    if (state.isModalOpen || state.pendingSequence.length > 0) {
      return {
        nextState: resetInteractionState(state),
        preventDefault: true,
      };
    }

    if (input.isBlogFocusActive) {
      return {
        action: BLOG_FOCUS_HOTKEY_ACTION,
        nextState: resetInteractionState(state),
        preventDefault: true,
      };
    }

    return keepState(state);
  }

  if (isBlogFocusShortcut(input)) {
    if (!input.isBlogFocusShortcutEnabled || !isBlogPostPath(input.pathname)) {
      return keepState(state);
    }

    return {
      action: BLOG_FOCUS_HOTKEY_ACTION,
      nextState: resetInteractionState(state),
      preventDefault: true,
    };
  }

  if (isHelpShortcut(input)) {
    return {
      nextState: {
        ...state,
        isModalOpen: !state.isModalOpen,
        pendingSequence: [],
      },
      preventDefault: true,
    };
  }

  if (!input.characterShortcutsEnabled || input.metaKey || input.ctrlKey || input.altKey) {
    return keepState(state);
  }

  if (input.shiftKey) {
    const navbarDirection = getNavbarHotkeyDirection(input.key);

    if (navbarDirection) {
      const href = getNavbarHotkeyRoute(input.pathname, navbarDirection);

      return {
        action: (href === "/" ? "home" : href === "/projects" ? "projects" : "blog") as TAction,
        nextState: resetInteractionState(state),
        preventDefault: true,
      };
    }
  }

  const normalizedKey = normalizeSequenceKey(input.key);

  if (!normalizedKey) {
    return keepState(state);
  }

  if (normalizedKey === "." && state.pendingSequence.length === 0) {
    if (state.lastRepeatableAction === null) {
      return keepState(state);
    }

    return {
      action: state.lastRepeatableAction,
      nextState: resetInteractionState(state),
      preventDefault: true,
    };
  }

  const result = pressHotkeySequence(shortcuts, state.pendingSequence, normalizedKey);

  if (result.state === "idle") {
    return {
      nextState: {
        ...state,
        pendingSequence: [],
      },
      preventDefault: false,
    };
  }

  if (result.state === "pending") {
    return {
      nextState: {
        ...state,
        pendingSequence: result.sequence,
      },
      preventDefault: true,
    };
  }

  return {
    action: result.action,
    nextState: {
      ...resetInteractionState(state),
      lastRepeatableAction: repeatableActions.has(result.action) ? result.action : state.lastRepeatableAction,
    },
    preventDefault: true,
  };
}

export function getHotkeySequenceKey(action: string, key: string, index: number) {
  return `${action}-${index}-${key}`;
}

function keepState<TAction extends string>(state: HotkeyState<TAction>): HotkeyDecision<TAction> {
  return {
    nextState: state,
    preventDefault: false,
  };
}

function resetInteractionState<TAction extends string>(state: HotkeyState<TAction>) {
  return {
    ...state,
    isModalOpen: false,
    pendingSequence: [],
  };
}

function isHelpShortcut(input: HotkeyDecisionInput) {
  return !input.altKey && Boolean(input.metaKey || input.ctrlKey) && (input.key === "?" || input.key === "/");
}

function isBlogFocusShortcut(input: HotkeyDecisionInput) {
  return !input.altKey && Boolean(input.metaKey || input.ctrlKey) && input.key === ".";
}

function normalizeSequenceKey(key: string) {
  return key.length === 1 ? key : undefined;
}

function getNavbarHotkeyDirection(key: string): NavbarHotkeyDirection | null {
  const normalizedKey = key.toLowerCase();

  if (normalizedKey === "h") {
    return "left";
  }

  if (normalizedKey === "l") {
    return "right";
  }

  return null;
}

function pressHotkeySequence<TAction extends string>(
  shortcuts: readonly HotkeyShortcut<TAction>[],
  pendingSequence: readonly string[],
  key: string,
): { state: "idle" } | { state: "pending"; sequence: string[] } | { state: "matched"; action: TAction } {
  const buffer = [...pendingSequence, key];
  const match = shortcuts.find(shortcut => isSameSequence(shortcut.sequence, buffer));

  if (match) {
    return { state: "matched", action: match.action };
  }

  const hasPotentialMatch = shortcuts.some(shortcut => isSequencePrefix(shortcut.sequence, buffer));

  if (hasPotentialMatch) {
    return { state: "pending", sequence: buffer };
  }

  return { state: "idle" };
}

function isSameSequence(sequence: readonly string[], buffer: readonly string[]) {
  return sequence.length === buffer.length && isSequencePrefix(sequence, buffer);
}

function isSequencePrefix(sequence: readonly string[], buffer: readonly string[]) {
  if (buffer.length > sequence.length) {
    return false;
  }

  return buffer.every((key, index) => sequence[index] === key);
}

export function getPlatformModifierKey(): PlatformModifierKey {
  const isApplePlatform =
    typeof navigator !== "undefined" &&
    (/Mac|iPhone|iPad|iPod/.test(navigator.platform) ||
      (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

  return { key: isApplePlatform ? "⌘" : "⌃" };
}

export function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable ||
    target.closest("input, textarea, select, [contenteditable='true'], [role='textbox']") !== null
  );
}
