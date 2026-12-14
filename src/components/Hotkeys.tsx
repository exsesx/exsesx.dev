"use client";

import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  BriefcaseBusiness,
  Command,
  Focus,
  Home,
  Monitor,
  SunMoon,
  X,
} from "lucide-react";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { type ElementType, useEffect, useEffectEvent, useRef, useState } from "react";
import { BLOG_UI, type BlogLocale, getBlogLocaleFromPath } from "@/lib/blog";
import {
  BLOG_FOCUS_HOTKEY_ACTION,
  getHotkeyDecision,
  getHotkeySequenceKey,
  getPlatformModifierKey,
  type HotkeyRouteAction,
  type HotkeyState,
  isEditableTarget,
  type PlatformModifierKey,
  type QueuedHotkey,
} from "@/lib/hotkeys";
import { playInteractionSound, playPopupToggleSound } from "@/lib/interaction-sounds";
import { prepareHotkeyRouteNavigation } from "@/lib/route-intent";
import { SITE_PROFILE } from "@/lib/site-profile";
import { getThemeSnapshot, parseThemeSnapshot, persistThemeMode } from "@/lib/theme";
import { useBlogFocus } from "./blog/BlogFocusProvider";
import { GithubIcon } from "./icons/lucide-github";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";

type HotkeyAction = HotkeyRouteAction | "github" | "theme-toggle" | "theme-device";
type HotkeyIcon = ElementType<{ className?: string; strokeWidth?: number }>;

const HOTKEYS: Array<{
  sequence: readonly string[];
  action: HotkeyAction;
  description: string;
  icon: HotkeyIcon;
  repeatable?: boolean;
}> = [
  { sequence: ["g", "h"], action: "home", description: "Home", icon: Home, repeatable: true },
  { sequence: ["g", "p"], action: "projects", description: "Projects", icon: BriefcaseBusiness, repeatable: true },
  { sequence: ["g", "b"], action: "blog", description: "Blog", icon: BookOpenText, repeatable: true },
  { sequence: ["g", "t"], action: "theme-toggle", description: "Toggle theme", icon: SunMoon, repeatable: true },
  { sequence: ["g", "d"], action: "theme-device", description: "Device theme", icon: Monitor, repeatable: true },
  {
    sequence: ["g", "g"],
    action: "github",
    description: "GitHub",
    icon: GithubIcon,
  },
];
const NAVBAR_HOTKEYS: Array<{
  sequence: readonly string[];
  id: string;
  description: string;
  icon: HotkeyIcon;
}> = [
  { sequence: ["⇧", "h"], id: "navbar-left", description: "Navbar left", icon: ArrowLeft },
  { sequence: ["⇧", "l"], id: "navbar-right", description: "Navbar right", icon: ArrowRight },
];
const HOTKEY_MENU_ITEMS = [
  ...HOTKEYS.map(shortcut => ({
    sequence: shortcut.sequence,
    id: shortcut.action,
    description: shortcut.description,
    icon: shortcut.icon,
  })),
  ...NAVBAR_HOTKEYS,
];
const repeatableHotkeyActions = new Set<HotkeyAction>(
  HOTKEYS.flatMap(shortcut => (shortcut.repeatable ? [shortcut.action] : [])),
);
const CHARACTER_SHORTCUTS_STORAGE_KEY = "exsesx:character-shortcuts";

function getInitialCharacterShortcutsEnabled() {
  try {
    return window.localStorage.getItem(CHARACTER_SHORTCUTS_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

function createInitialHotkeyState(): HotkeyState<HotkeyAction> {
  return {
    isModalOpen: false,
    lastRepeatableAction: null,
    pendingSequence: [],
  };
}

function Hotkeys({
  allowBlogFocusShortcut = false,
  showHint = true,
  takeQueuedKeys,
}: {
  allowBlogFocusShortcut?: boolean;
  showHint?: boolean;
  takeQueuedKeys?: () => QueuedHotkey[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { exitFocusMode, isBlogArticle, isFocusMode, toggleFocusMode } = useBlogFocus();
  const [characterShortcutsEnabled, setCharacterShortcutsEnabled] = useState(getInitialCharacterShortcutsEnabled);
  const [hotkeyState, setHotkeyState] = useState<HotkeyState<HotkeyAction>>(createInitialHotkeyState);
  const hotkeyStateRef = useRef(hotkeyState);
  const lastPendingSequenceRef = useRef<string[]>([]);
  const isModalOpen = hotkeyState.isModalOpen;
  const pendingSequence = hotkeyState.pendingSequence;
  const isSequenceRendered = pendingSequence.length > 0;
  const displayedPendingSequence = isSequenceRendered ? pendingSequence : lastPendingSequenceRef.current;
  const modifierKey = getPlatformModifierKey();
  const blogLocale = getBlogLocaleFromPath(pathname) ?? "en";
  const blogCopy = BLOG_UI[blogLocale];

  function commitHotkeyState(nextState: HotkeyState<HotkeyAction>) {
    if (nextState.pendingSequence.length > 0) {
      lastPendingSequenceRef.current = nextState.pendingSequence;
    }

    hotkeyStateRef.current = nextState;
    setHotkeyState(current => (areHotkeyStatesEqual(current, nextState) ? current : nextState));
  }

  function setHotkeyModalOpen(isOpen: boolean, eventDetails: { event?: Event; reason: string }) {
    const wasOpen = hotkeyStateRef.current.isModalOpen;

    if (wasOpen === isOpen) {
      return;
    }

    const shouldRestoreReadingFocus = isFocusMode && wasOpen && !isOpen;

    playPopupToggleSound(isOpen, eventDetails.reason, eventDetails.event?.target, "panel");
    commitHotkeyState({
      ...hotkeyStateRef.current,
      isModalOpen: isOpen,
      pendingSequence: [],
    });

    if (shouldRestoreReadingFocus) {
      focusMainContent();
    }
  }

  function changeCharacterShortcutsEnabled(enabled: boolean) {
    setCharacterShortcutsEnabled(enabled);

    if (!enabled) {
      commitHotkeyState({ ...hotkeyStateRef.current, lastRepeatableAction: null, pendingSequence: [] });
    }

    try {
      window.localStorage.setItem(CHARACTER_SHORTCUTS_STORAGE_KEY, String(enabled));
    } catch {
      // The control still works for this page when browser storage is unavailable.
    }
  }

  const handleHotkeyKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const activeElement = document.activeElement;
    const decision = getHotkeyDecision({
      input: {
        altKey: event.altKey,
        characterShortcutsEnabled,
        ctrlKey: event.ctrlKey,
        defaultPrevented: event.defaultPrevented,
        isEditableTarget: isEditableTarget(event.target),
        isBlogFocusActive: isFocusMode,
        isBlogFocusShortcutEnabled: allowBlogFocusShortcut,
        key: event.key,
        metaKey: event.metaKey,
        pathname: window.location.pathname,
        shiftKey: event.shiftKey,
      },
      repeatableActions: repeatableHotkeyActions,
      shortcuts: HOTKEYS,
      state: hotkeyStateRef.current,
    });

    if (decision.preventDefault) {
      event.preventDefault();
    }

    if (hotkeyStateRef.current.pendingSequence.length === 0 && decision.nextState.pendingSequence.length > 0) {
      playInteractionSound("select");
    }

    const shouldRestoreReadingFocus =
      isFocusMode && hotkeyStateRef.current.isModalOpen && !decision.nextState.isModalOpen;

    if (!decision.action && hotkeyStateRef.current.isModalOpen !== decision.nextState.isModalOpen) {
      playInteractionSound("toggle");
    }

    commitHotkeyState(decision.nextState);

    if (decision.action) {
      playInteractionSound("tap");

      if (decision.action === BLOG_FOCUS_HOTKEY_ACTION) {
        const isEnteringFocusMode = !isFocusMode;
        toggleFocusMode();

        if (isEnteringFocusMode && shouldRehomeFocusForFocusMode(activeElement)) {
          focusMainContent();
        }
      } else {
        runHotkeyAction(decision.action, router);
      }
    }

    if (shouldRestoreReadingFocus) {
      focusMainContent();
    }
  });

  // Keys pressed while this module loaded run through the same path, in order.
  const replayQueuedKeys = useEffectEvent(() => {
    for (const init of takeQueuedKeys?.() ?? []) {
      handleHotkeyKeyDown(new KeyboardEvent("keydown", init));
    }
  });

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      handleHotkeyKeyDown(event);
    }

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    replayQueuedKeys();

    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, []);

  useEffect(() => {
    if (!allowBlogFocusShortcut && isFocusMode) {
      exitFocusMode();
    }
  }, [allowBlogFocusShortcut, exitFocusMode, isFocusMode]);

  return (
    <Dialog open={isModalOpen} onOpenChange={setHotkeyModalOpen}>
      {showHint ? (
        <HotkeyHint
          isSequenceRendered={isSequenceRendered}
          modifierKey={modifierKey}
          sequence={displayedPendingSequence}
        />
      ) : null}
      <HotkeyModal
        allowBlogFocusShortcut={allowBlogFocusShortcut}
        characterShortcutsEnabled={characterShortcutsEnabled}
        focusLabel={isFocusMode ? blogCopy.exitFocus : blogCopy.focus}
        focusLocale={blogLocale}
        isBlogArticle={isBlogArticle}
        modifierKey={modifierKey}
        onCharacterShortcutsChange={changeCharacterShortcutsEnabled}
      />
    </Dialog>
  );
}

export default Hotkeys;

function HotkeyHint({
  isSequenceRendered,
  modifierKey,
  sequence,
}: {
  isSequenceRendered: boolean;
  modifierKey: PlatformModifierKey;
  sequence: string[];
}) {
  return (
    <>
      <DialogTrigger
        lang="en"
        type="button"
        aria-label="Toggle keyboard shortcuts"
        aria-keyshortcuts="Meta+/ Control+/"
        className="hotkeys-corner-hint hotkeys-pointer-control col-start-1 row-start-1 hidden cursor-pointer grid-cols-1 grid-rows-1 border border-border text-foreground md:grid"
        data-pending={isSequenceRendered ? "true" : "false"}
      >
        <span
          aria-hidden="true"
          className="hotkeys-corner-state col-start-1 row-start-1 flex items-center justify-center"
          data-visible={isSequenceRendered ? "false" : "true"}
        >
          <span className="hotkeys-wait-sequence">
            <kbd className="hotkeys-trigger-key hotkeys-command-key">{modifierKey.key}</kbd>
            <kbd className="hotkeys-trigger-key">/</kbd>
          </span>
        </span>

        <span
          aria-hidden="true"
          className="hotkeys-chord-panel hotkeys-chord-waiting hotkeys-corner-state col-start-1 row-start-1 flex items-center justify-center gap-1"
          data-visible={isSequenceRendered ? "true" : "false"}
        >
          <span className="hotkeys-wait-sequence">
            {sequence.map((key, index) => (
              <span key={getHotkeySequenceKey("pending", key, index)} className="hotkeys-trigger-key">
                <kbd className="relative z-10 leading-none">{key}</kbd>
              </span>
            ))}
          </span>
          <span className="hotkeys-pending-mark">…</span>
        </span>
      </DialogTrigger>

      <span className="sr-only" aria-live="polite">
        {isSequenceRendered ? `${sequence.join(" ")} pressed; awaiting next shortcut key` : ""}
      </span>
    </>
  );
}

function HotkeyModal({
  allowBlogFocusShortcut,
  characterShortcutsEnabled,
  focusLabel,
  focusLocale,
  isBlogArticle,
  modifierKey,
  onCharacterShortcutsChange,
}: {
  allowBlogFocusShortcut: boolean;
  characterShortcutsEnabled: boolean;
  focusLabel: string;
  focusLocale: BlogLocale;
  isBlogArticle: boolean;
  modifierKey: PlatformModifierKey;
  onCharacterShortcutsChange: (enabled: boolean) => void;
}) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const menuItems =
    isBlogArticle && allowBlogFocusShortcut
      ? [
          ...HOTKEY_MENU_ITEMS,
          {
            sequence: [modifierKey.key, "."],
            id: BLOG_FOCUS_HOTKEY_ACTION,
            description: focusLabel,
            icon: Focus,
          },
        ]
      : HOTKEY_MENU_ITEMS;

  return (
    <DialogContent
      lang="en"
      initialFocus={closeButtonRef}
      className="hotkeys-panel glass-frost relative max-w-lg rounded-[1.75rem] p-4 text-foreground shadow-menu sm:p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden size-11 shrink-0 sm:grid place-items-center rounded-full bg-primary text-primary-foreground">
            <Command size={24} strokeWidth={2.35} />
          </span>
          <DialogTitle className="text-lg font-black tracking-normal">Keyboard shortcuts</DialogTitle>
        </div>
        <DialogClose
          ref={closeButtonRef}
          aria-label="Close keyboard shortcuts"
          className="hotkeys-pointer-control grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X aria-hidden="true" size={24} strokeWidth={2.5} />
        </DialogClose>
      </div>

      <div className="mt-4 rounded-2xl border border-border">
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm font-bold">
          Character shortcuts
          <input
            type="checkbox"
            checked={characterShortcutsEnabled}
            onChange={event => onCharacterShortcutsChange(event.target.checked)}
            aria-describedby="character-shortcuts-help"
            className="size-4 shrink-0 cursor-pointer accent-accent"
          />
        </label>
        <p id="character-shortcuts-help" className="px-3 pb-3 text-sm text-muted-foreground">
          Enable letter keys and the repeat shortcut. {modifierKey.key} shortcuts and Escape always work.
        </p>
      </div>

      <div className="my-3 grid">
        {menuItems.map(shortcut => {
          const Icon = shortcut.icon;

          return (
            <div key={shortcut.id} className="flex items-center justify-between min-h-11 gap-3 py-2">
              <div className="flex min-w-0 items-center gap-3">
                <Icon className="size-4 shrink-0 text-muted-foreground" strokeWidth={2.3} />
                <span
                  className="text-base font-bold"
                  lang={shortcut.id === BLOG_FOCUS_HOTKEY_ACTION ? focusLocale : undefined}
                >
                  {shortcut.description}
                </span>
              </div>
              <span className="flex shrink-0 items-center gap-1.5">
                {shortcut.sequence.map((key, index) => (
                  <kbd
                    key={getHotkeySequenceKey(shortcut.id, key, index)}
                    className="hotkeys-trigger-key hotkeys-command-key"
                  >
                    {key}
                  </kbd>
                ))}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-4 text-sm font-semibold text-muted-foreground">
        <span className="flex items-center gap-2">
          <kbd className="hotkeys-trigger-key hotkeys-command-key">{modifierKey.key} /</kbd>
          Toggle menu
        </span>
        <span className="flex items-center gap-2">
          <kbd className="hotkeys-trigger-key">.</kbd>
          Repeat last
        </span>
      </div>
    </DialogContent>
  );
}

function shouldRehomeFocusForFocusMode(target: Element | null) {
  return Boolean(
    target?.closest('.site-header, .hotkeys-corner-hint, [data-slot="dialog-content"], [data-slot="dropdown-menu"]'),
  );
}

function focusMainContent() {
  requestAnimationFrame(() => document.getElementById("main-content")?.focus({ preventScroll: true }));
}

function runHotkeyAction(action: HotkeyAction, router: ReturnType<typeof useRouter>) {
  if (action === "theme-toggle") {
    toggleThemeMode();
    return;
  }

  if (action === "theme-device") {
    persistThemeMode("system");
    return;
  }

  if (action === "github") {
    openInNewTab(SITE_PROFILE.links.github);
    return;
  }

  const { href, transitionTypes } = prepareHotkeyRouteNavigation(action);

  router.push(href as Route, { transitionTypes });
}

function areHotkeyStatesEqual(left: HotkeyState<HotkeyAction>, right: HotkeyState<HotkeyAction>) {
  return (
    left.isModalOpen === right.isModalOpen &&
    left.lastRepeatableAction === right.lastRepeatableAction &&
    left.pendingSequence.length === right.pendingSequence.length &&
    left.pendingSequence.every((key, index) => key === right.pendingSequence[index])
  );
}

function toggleThemeMode() {
  const { resolvedTheme } = parseThemeSnapshot(getThemeSnapshot());
  persistThemeMode(resolvedTheme === "dark" ? "light" : "dark");
}

function openInNewTab(href: string) {
  const link = document.createElement("a");
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.append(link);
  link.click();
  link.remove();
}
