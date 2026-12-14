import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReadingProgress from "../components/blog/ReadingProgress";

const globalsCssUrl = new URL("../styles/globals.css", import.meta.url);
const focusProviderUrl = new URL("../components/blog/BlogFocusProvider.tsx", import.meta.url);
const headerUrl = new URL("../components/Header.tsx", import.meta.url);

describe("Blog production styles", () => {
  test("uses a Shiki theme selector that survives the Next CSS minifier", async () => {
    const css = await Bun.file(globalsCssUrl).text();

    expect(css).toContain("code[data-theme] span");
    expect(css).not.toContain('code[data-theme*=" "] span');
  });

  test("switches appearance-specific Blog figures with the document theme", async () => {
    const css = await Bun.file(globalsCssUrl).text();

    expect(css).toMatch(/\.blog-figure-image--dark,\s*html\.dark \.blog-figure-image--light\s*\{[^}]*display:\s*none/s);
    expect(css).toMatch(/html\.dark \.blog-figure-image--dark\s*\{[^}]*display:\s*block/s);
  });

  test("underlines Blog prose links at rest so they never rely on color alone", async () => {
    const css = await Bun.file(globalsCssUrl).text();
    const blogCss = css.slice(css.indexOf("/* Blog"));

    expect(css).toMatch(/\.blog-prose li > a:not\(\.source-link\) \{[^}]*text-decoration-line:\s*underline/s);
    expect(css).toMatch(/\.source-link-label \{[^}]*text-decoration-line:\s*underline/s);
    expect(blogCss).toMatch(/a:not\(\.source-link\)\s*\{\s*@variant interact\b/);
    expect(blogCss).toMatch(/\.source-link\s*\{\s*@variant interact\s*\{\s*&\s*\.source-link-label\b/);
    expect(blogCss).toMatch(/\.blog-back-link\s*\{\s*@variant interact\b/);
  });

  test("keeps compact Blog controls smaller on precise pointers and touch-friendly elsewhere", async () => {
    const css = await Bun.file(globalsCssUrl).text();

    expect(css).toMatch(/\.blog-locale-link::before\s*\{[^}]*inset:\s*-0\.25rem 0/s);
    expect(css).toMatch(/\.blog-code-action\s*\{[^}]*width:\s*2\.75rem;[^}]*height:\s*2\.75rem/s);
    expect(css).toMatch(
      /@media \(hover: hover\) and \(pointer: fine\)\s*\{[\s\S]*?\.blog-code-action\s*\{[^}]*width:\s*2\.25rem;[^}]*height:\s*2\.25rem/s,
    );
    expect(css).toMatch(/\.blog-back-link\s*\{[^}]*min-height:\s*2\.75rem/s);
  });

  test("keeps Blog pointer motion gated and transparency preferences effective", async () => {
    const css = await Bun.file(globalsCssUrl).text();

    expect(css).toMatch(/@media \(hover: hover\) and \(pointer: fine\) \{[\s\S]*?\.blog-back-link:hover svg/);
    expect(css).toMatch(
      /@media \(prefers-reduced-transparency: reduce\) \{[\s\S]*?\.blog-toc-drawer,[\s\S]*?backdrop-filter:\s*none/,
    );
  });

  test("keeps the reading-progress surface non-painting until its first measured commit", async () => {
    const css = await Bun.file(globalsCssUrl).text();
    const markup = renderToStaticMarkup(createElement(ReadingProgress, { articleId: "article-content" }));

    expect(markup).toMatch(/<div(?=[^>]*class="blog-reading-progress")(?=[^>]*hidden)/);
    expect(css).toMatch(/\.blog-reading-progress\[hidden\]\s*\{[^}]*display:\s*none/s);
  });

  test("removes the hidden reading header from keyboard and assistive technology", async () => {
    const header = await Bun.file(headerUrl).text();

    expect(header).toContain("inert={isReadingHeaderHidden ? true : undefined}");
  });

  test("confirms every explicit Focus toggle with one Base UI toast", async () => {
    const provider = await Bun.file(focusProviderUrl).text();

    expect(provider).toContain('import { Toast } from "@base-ui/react/toast"');
    expect(provider).toContain("showFocusToast(copy.focusModeOn)");
    expect(provider).toContain("showFocusToast(copy.focusModeOff)");
    expect(provider).toContain('<Toast.Viewport className="blog-focus-toast-viewport">');
  });

  test("uses opacity-only article header changes when reduced motion is requested", async () => {
    const css = await Bun.file(globalsCssUrl).text();
    const reducedMotionCss = css.slice(css.indexOf("@variant reduced-motion {"));

    expect(reducedMotionCss).toMatch(
      /\[data-blog-article="true"\] \.site-header-nav-frame\s*\{[^}]*transform:\s*none[^}]*opacity 140ms var\(--ease-out\)/s,
    );
    expect(reducedMotionCss).toMatch(
      /\[data-blog-article="true"\]\[data-blog-passive-hidden="true"\][\s\S]*?\.site-header-nav-frame\s*\{[^}]*transform:\s*none[^}]*opacity 160ms var\(--ease-out\)/s,
    );
    expect(reducedMotionCss).toMatch(
      /&\[data-blog-focus-bootstrap\] \[data-blog-article="true"\] \.site-header-nav-frame,[\s\S]*?\[data-blog-header-motion="instant"\] \.site-header-fade\s*\{\s*transition:\s*none/s,
    );
    expect(css).toMatch(
      /@variant reduced-motion[\s\S]*?\.site-header-nav-frame,[\s\S]*?\.site-header-fade,[\s\S]*?\.nav-back-button\s*\{\s*transition:\s*none/s,
    );
  });
});
