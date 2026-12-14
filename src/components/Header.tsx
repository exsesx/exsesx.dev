"use client";

import { BookOpenText, BriefcaseBusiness, Home } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MouseEvent, PointerEvent } from "react";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { MOTION_ATTRIBUTES, suppressEntryMotionProps } from "@/lib/motion-contract";
import { isMotionReduced } from "@/lib/motion-preference";
import { attachNavCondense } from "@/lib/nav-condense";
import { attachNavPill, type NavPillController } from "@/lib/nav-pill";
import { shouldScrollToTopForNavClick } from "@/lib/nav-scroll";
import { getPrimaryNavHref, isBlogPostPath, isProjectDetailPath, type PrimaryNavHref } from "@/lib/routes";
import { SITE_PROFILE } from "@/lib/site-profile";
import { cn } from "@/lib/utils";
import { useBlogFocus } from "./blog/BlogFocusProvider";
import HotkeysLoader from "./HotkeysLoader";
import { GithubIcon } from "./icons/lucide-github";
import LogoMark from "./LogoMark";
import NavBackButton from "./NavBackButton";
import ThemeSwitcher from "./ThemeSwitcher";
import { buttonVariants } from "./ui/button-variants";

const navigation: Array<{ href: PrimaryNavHref; label: string; icon: typeof Home }> = [
  { href: "/", label: "Home", icon: Home },
  { href: "/projects", label: "Projects", icon: BriefcaseBusiness },
  { href: "/blog/en", label: "Blog", icon: BookOpenText },
];

const navNames = ["home", "projects", "blog"] as const;

const navActionBaseClassName =
  "site-nav-tab relative z-10 inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full px-0 text-sm font-bold whitespace-nowrap outline-none select-none active:scale-[0.97] sm:px-2.5 lg:px-4 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

function scrollToPageTop() {
  const behavior = isMotionReduced() ? "auto" : "smooth";

  window.scrollTo({ behavior, top: 0 });
}

function shouldPreviewNavChange(event: MouseEvent<HTMLAnchorElement> | PointerEvent<HTMLAnchorElement>) {
  return event.button === 0 && !(event.metaKey || event.altKey || event.ctrlKey || event.shiftKey);
}

export default function Header() {
  const pathname = usePathname();
  const { isFocusMode, isPassiveHeaderHidden, revealHeader } = useBlogFocus();
  const activeNavHref = getPrimaryNavHref(pathname);
  const [visualActiveNavHref, setVisualActiveNavHref] = useState<PrimaryNavHref>(activeNavHref);
  const navFrameRef = useRef<HTMLDivElement | null>(null);
  const switcherRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const pillControllerRef = useRef<NavPillController | null>(null);
  const visualActiveNav =
    visualActiveNavHref === "/projects" ? "projects" : visualActiveNavHref === "/blog/en" ? "blog" : "home";
  const isReadingHeaderHidden = isFocusMode || isPassiveHeaderHidden;
  const isBackButtonActive = isProjectDetailPath(pathname) || isBlogPostPath(pathname);

  useEffect(() => {
    setVisualActiveNavHref(activeNavHref);
  }, [activeNavHref]);

  useEffect(() => {
    const frame = navFrameRef.current;

    if (!frame) {
      return;
    }

    return attachNavCondense(frame);
  }, []);

  // A drag picked a tab (or was cancelled): navigate, or settle back on the
  // current route without the tap-again scroll-to-top.
  const commitDraggedNav = useEffectEvent((index: number | null) => {
    const item = index === null ? undefined : navigation[index];

    if (!item || item.href === activeNavHref) {
      setVisualActiveNavHref(activeNavHref);

      return;
    }

    switcherRef.current?.querySelectorAll<HTMLAnchorElement>(":scope > a")[index ?? 0]?.click();
  });

  useEffect(() => {
    const switcher = switcherRef.current;
    const pill = pillRef.current;

    if (!switcher || !pill) {
      return;
    }

    const controller = attachNavPill(switcher, pill, {
      names: navNames,
      onCommit: index => commitDraggedNav(index),
    });

    pillControllerRef.current = controller;

    return () => {
      pillControllerRef.current = null;
      controller.dispose();
    };
  }, []);

  // Before paint, so the spring starts from where the pill was drawn.
  useLayoutEffect(() => {
    pillControllerRef.current?.moveTo(navNames.indexOf(visualActiveNav));
  }, [visualActiveNav]);

  function handleNavLinkClick(event: MouseEvent<HTMLAnchorElement>, href: PrimaryNavHref) {
    if (shouldPreviewNavChange(event)) {
      setVisualActiveNavHref(href);
    }

    if (shouldScrollToTopForNavClick({ pathname, href, scrollY: window.scrollY })) {
      event.preventDefault();
      scrollToPageTop();
    }
  }

  return (
    <>
      <div aria-hidden="true" className="safari-chrome-sample" data-safari-chrome-sample />
      <header lang="en" className="site-header fixed inset-x-0 top-0 z-50">
        <div aria-hidden="true" className="site-header-fade" />
        <div
          ref={navFrameRef}
          aria-hidden={isReadingHeaderHidden ? "true" : undefined}
          className="site-header-nav-frame"
          inert={isReadingHeaderHidden ? true : undefined}
          onFocusCapture={revealHeader}
        >
          {/* Three columns at every width, so the tabs hold one position on
              every route whatever the leading column carries. */}
          <nav className="site-nav-glass mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-1 rounded-full px-2 py-2 sm:gap-3 sm:px-3">
            <span aria-hidden="true" className="site-nav-surface" />
            <div
              className={`site-nav-leading flex min-w-0 items-center transition-[column-gap] duration-200 ease-[var(--ease-snap)] motion-reduce:transition-none ${isBackButtonActive ? "gap-x-1 min-[390px]:gap-x-1.5 sm:gap-x-0" : "gap-x-0"}`}
            >
              <NavBackButton active={isBackButtonActive} />
              <Link
                href="/"
                {...suppressEntryMotionProps}
                data-cuelume-navigate=""
                className="site-nav-brand-link flex min-w-0 items-center rounded-full px-0 py-1 text-foreground transition-colors duration-200 ease-[var(--ease-out)] hover:text-accent sm:px-2"
                aria-label="Oleh Vanin home"
                onClick={event => handleNavLinkClick(event, "/")}
                onPointerDown={event => {
                  if (shouldPreviewNavChange(event)) {
                    setVisualActiveNavHref("/");
                  }
                }}
              >
                <span className="logo-tile site-nav-logo grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary text-primary-foreground">
                  <LogoMark className="size-8" />
                </span>
                <span className="site-nav-brand-copy min-w-0 flex-col leading-none">
                  <span className="text-sm font-black tracking-tight">Oleh Vanin</span>
                  <span className="mt-1 text-[11px] font-bold tracking-normal text-muted-foreground">exsesx.dev</span>
                </span>
              </Link>
            </div>

            <div
              ref={switcherRef}
              className="site-nav-switcher relative grid items-center gap-1 rounded-full p-1 sm:grid-cols-3"
              data-back-active={isBackButtonActive ? "" : undefined}
              {...{ [MOTION_ATTRIBUTES.activeNav]: visualActiveNav }}
            >
              <span
                ref={pillRef}
                aria-hidden="true"
                className="site-nav-active-pill absolute inset-y-1 left-1 z-0 rounded-full"
                {...{ [MOTION_ATTRIBUTES.activeNav]: visualActiveNav }}
              >
                <span className="site-nav-active-pill-body" />
              </span>
              {navigation.map((item, index) => {
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href as Route}
                    {...suppressEntryMotionProps}
                    data-cuelume-navigate=""
                    aria-label={item.label}
                    aria-current={activeNavHref === item.href ? "page" : undefined}
                    draggable={false}
                    data-nav-name={navNames[index]}
                    className={cn(navActionBaseClassName, item.href === "/" && "site-nav-home-tab")}
                    onClick={event => handleNavLinkClick(event, item.href)}
                    onPointerDown={event => {
                      if (shouldPreviewNavChange(event)) {
                        setVisualActiveNavHref(item.href);
                      }
                    }}
                  >
                    <Icon data-icon="inline-start" strokeWidth={2.3} />
                    <span className="hidden sm:inline">{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="site-nav-actions md:@container/actions flex items-center justify-end gap-1 sm:gap-2">
              <div className="hidden shrink-0 @min-[10.5rem]/actions:grid @min-[10.5rem]/actions:empty:hidden">
                <HotkeysLoader />
              </div>
              <a
                data-cuelume-tap=""
                href={SITE_PROFILE.links.github}
                className={cn(
                  buttonVariants({ variant: "nav", size: "icon" }),
                  "@min-[14.5rem]/actions:w-auto @min-[14.5rem]/actions:gap-2 @min-[14.5rem]/actions:px-4 @min-[14.5rem]/actions:pl-3",
                )}
              >
                <GithubIcon data-icon="inline-start" strokeWidth={2.2} />
                <span className="sr-only @min-[14.5rem]/actions:not-sr-only">GitHub</span>
              </a>
              <span className="site-nav-theme inline-flex">
                <ThemeSwitcher />
              </span>
            </div>
          </nav>
        </div>
      </header>
    </>
  );
}
