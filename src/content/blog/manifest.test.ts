import { describe, expect, test } from "bun:test";
import path from "node:path";
import { socialVideoPath } from "@/lib/social-video";
import {
  analyzeBlogPost,
  blogManifest,
  getAllBlogPosts,
  getBlogPost,
  getBlogPostSummaries,
  getBlogPosts,
  getPublishedBlogLocales,
} from "./manifest";

describe("Blog manifest", () => {
  test("publishes the English and Ukrainian article editions newest first", () => {
    expect(getBlogPosts("en", { includeDrafts: false })).toEqual([
      expect.objectContaining({
        locale: "en",
        slug: "macos-tiling-window-managers",
        status: "published",
        title: "Six macOS tiling window managers, ranked",
      }),
      expect.objectContaining({
        locale: "en",
        slug: "safari-mcp",
        status: "published",
        title: "I let my AI agent use Safari",
      }),
      expect.objectContaining({
        locale: "en",
        slug: "codex-usage-trackers",
        status: "published",
        title: "I found a Codex usage tracker I like",
      }),
      expect.objectContaining({
        locale: "en",
        slug: "shadcn-cn-benchmarks",
        status: "published",
        title: "I tried shadcn's new cn on my site",
        titleCodeWords: ["cn"],
      }),
      expect.objectContaining({
        locale: "en",
        slug: "switching-from-fish-to-nushell",
        status: "published",
        title: "Why I replaced Fish with Nushell",
        seoTitle: "Why I replaced Fish with Nushell for structured data",
        description:
          "I replaced Fish with Nushell as my daily shell for structured data and typed pipelines. I kept jq, yq, rg, and fd for focused tasks.",
      }),
      expect.objectContaining({
        locale: "en",
        slug: "safari-26-invisible-tint-sampler",
        status: "published",
        title: "The invisible 11px element that fixed Safari 26 tinting",
        seoTitle: "Safari 26 toolbar tinting with an invisible 11px WebKit sampler",
        description:
          "How I traced Safari 26 toolbar tinting through WebKit and hid a reliable theme-aware sampler with background-clip: text.",
      }),
      expect.objectContaining({
        locale: "en",
        slug: "umbra-light-dark-wallpapers",
        status: "published",
        title: "Two wallpapers brought me back to Light Mode",
        seoTitle: "Umbra: separate wallpapers for macOS Light and Dark Mode",
        description:
          "Why I chose Umbra over a Raycast workaround to keep one wallpaper for Light Mode and another for Dark Mode.",
      }),
      expect.objectContaining({
        locale: "en",
        slug: "codex-memories",
        status: "published",
        title: "How I use Codex Memories between coding sessions",
        seoTitle: "How I use Codex Memories in 0.145.0: config, tools, and workflow",
        description:
          "My Codex Memories config, what each setting changes, and how memory fits into a source-checked coding workflow.",
      }),
      expect.objectContaining({
        locale: "en",
        slug: "codex-agents-v2",
        status: "published",
        title: "Codex Agents V2 in 0.145.0",
        seoTitle: "Codex Agents V2 in 0.145.0: what changed and how to enable it",
        description:
          "In Codex 0.145.0, enabling multi_agent_v2 forces V2 while model metadata can select it; V2 adds task trees and explicit context forking in one shared workspace.",
      }),
    ]);
    expect(getBlogPosts("uk", { includeDrafts: false })).toEqual([
      expect.objectContaining({
        locale: "uk",
        slug: "macos-tiling-window-managers",
        status: "published",
        title: "Шість тайлінгових віконних менеджерів для macOS: мій рейтинг",
      }),
      expect.objectContaining({
        locale: "uk",
        slug: "safari-mcp",
        status: "published",
        title: "Я дав AI-агенту доступ до Safari",
      }),
      expect.objectContaining({
        locale: "uk",
        slug: "codex-usage-trackers",
        status: "published",
        title: "Знайшов зручний трекер лімітів Codex",
      }),
      expect.objectContaining({
        locale: "uk",
        slug: "shadcn-cn-benchmarks",
        status: "published",
        title: "Я спробував новий cn від shadcn на своєму сайті",
        titleCodeWords: ["cn"],
      }),
      expect.objectContaining({
        locale: "uk",
        slug: "switching-from-fish-to-nushell",
        status: "published",
        title: "Чому я замінив Fish на Nushell",
        seoTitle: "Чому я замінив Fish на Nushell заради структурованих даних",
        description:
          "Я замінив Fish на Nushell як щоденну оболонку заради структурованих даних і типізованих конвеєрів. Для окремих завдань залишив jq, yq, rg і fd.",
      }),
      expect.objectContaining({
        locale: "uk",
        slug: "safari-26-invisible-tint-sampler",
        status: "published",
        title: "Невидимий 11-піксельний семплер для Safari 26",
        seoTitle: "Тонування панелей Safari 26 через невидимий 11-піксельний семплер WebKit",
        description:
          "Як я розібрав механізм тонування панелей Safari 26 у коді WebKit і сховав надійний семплер теми через background-clip: text.",
      }),
      expect.objectContaining({
        locale: "uk",
        slug: "umbra-light-dark-wallpapers",
        status: "published",
        title: "Дві шпалери, які повернули мене до світлої теми",
        seoTitle: "Umbra: окремі шпалери для світлої й темної теми macOS",
        description:
          "Чому я вибрав Umbra замість обхідної схеми з Raycast, щоб мати окремі шпалери для світлої й темної теми.",
      }),
      expect.objectContaining({
        locale: "uk",
        slug: "codex-memories",
        status: "published",
        title: "Як я використовую Codex Memories у роботі",
        seoTitle: "Як я використовую Codex Memories у версії 0.145.0: конфігурація, інструменти та робочий процес",
        description:
          "Моя конфігурація Codex Memories, призначення кожного параметра й місце пам’яті в роботі з перевіркою джерел.",
      }),
      expect.objectContaining({
        locale: "uk",
        slug: "codex-agents-v2",
        status: "published",
        title: "Codex Agents V2 у версії 0.145.0",
        seoTitle: "Codex Agents V2 у версії 0.145.0: що змінилося та як їх увімкнути",
        description:
          "У Codex 0.145.0 V2 можна примусово вибрати через multi_agent_v2; Codex також може вибрати цей режим за метаданими моделі. V2 має дерево завдань, явне успадкування контексту й спільний робочий простір.",
      }),
    ]);
  });

  test("derives index reading details and the article table of contents from MDX", async () => {
    const articles = await getBlogPostSummaries("en", { includeDrafts: false });
    const article = articles.find(post => post.slug === "shadcn-cn-benchmarks");
    if (!article) throw new Error("Missing reading-analysis fixture");

    expect(article.readingMinutes).toBeGreaterThanOrEqual(5);
    expect(article.headings).toContainEqual({
      depth: 2,
      id: "i-changed-the-inputs",
      text: "I changed the inputs",
    });
    expect(article.headings.at(-1)).toEqual({ depth: 2, id: "sources", text: "Sources" });
  });

  test("keeps the Memories diagram free of WebKit-unstable Mermaid edge labels", async () => {
    const [english, ukrainian] = await Promise.all([
      Bun.file(new URL("./codex-memories/en.mdx", import.meta.url)).text(),
      Bun.file(new URL("./codex-memories/uk.mdx", import.meta.url)).text(),
    ]);

    expect(english).toContain('gate --> pipeline["Phase 1: extract task memories');
    expect(english).toContain('gate --> skip["Skip this pass"]');
    expect(english).not.toMatch(/gate -->\|(?:Yes|No)\|/);
    expect(ukrainian).toContain('gate --> pipeline["Фаза 1: сформувати записи пам’яті');
    expect(ukrainian).toContain('gate --> skip["Пропустити запуск"]');
    expect(ukrainian).not.toMatch(/gate -->\|(?:Так|Ні)\|/);
  });

  test("looks up both editions and exposes their published translation alternates", () => {
    expect(getPublishedBlogLocales("shadcn-cn-benchmarks")).toEqual(["en", "uk"]);
    expect(getBlogPost("en", "switching-from-fish-to-nushell", { includeDrafts: false })).toMatchObject({
      locale: "en",
      slug: "switching-from-fish-to-nushell",
      status: "published",
    });
    expect(getBlogPost("uk", "switching-from-fish-to-nushell", { includeDrafts: false })).toMatchObject({
      locale: "uk",
      slug: "switching-from-fish-to-nushell",
      status: "published",
    });
    expect(getPublishedBlogLocales("switching-from-fish-to-nushell")).toEqual(["en", "uk"]);
    expect(getBlogPost("en", "safari-26-invisible-tint-sampler", { includeDrafts: false })).toMatchObject({
      locale: "en",
      slug: "safari-26-invisible-tint-sampler",
      status: "published",
    });
    expect(getBlogPost("uk", "safari-26-invisible-tint-sampler", { includeDrafts: false })).toMatchObject({
      locale: "uk",
      slug: "safari-26-invisible-tint-sampler",
      status: "published",
    });
    expect(getPublishedBlogLocales("safari-26-invisible-tint-sampler")).toEqual(["en", "uk"]);
    expect(getBlogPost("en", "umbra-light-dark-wallpapers", { includeDrafts: false })).toMatchObject({
      locale: "en",
      slug: "umbra-light-dark-wallpapers",
      status: "published",
    });
    expect(getBlogPost("uk", "umbra-light-dark-wallpapers", { includeDrafts: false })).toMatchObject({
      locale: "uk",
      slug: "umbra-light-dark-wallpapers",
      status: "published",
    });
    expect(getPublishedBlogLocales("umbra-light-dark-wallpapers")).toEqual(["en", "uk"]);
    expect(getBlogPost("en", "codex-memories", { includeDrafts: false })).toMatchObject({
      locale: "en",
      slug: "codex-memories",
      status: "published",
    });
    expect(getBlogPost("uk", "codex-memories", { includeDrafts: false })).toMatchObject({
      locale: "uk",
      slug: "codex-memories",
      status: "published",
    });
    expect(getPublishedBlogLocales("codex-memories")).toEqual(["en", "uk"]);
    expect(getBlogPost("en", "codex-agents-v2", { includeDrafts: false })).toMatchObject({
      locale: "en",
      slug: "codex-agents-v2",
      status: "published",
    });
    expect(getBlogPost("uk", "codex-agents-v2", { includeDrafts: false })).toMatchObject({
      locale: "uk",
      slug: "codex-agents-v2",
      status: "published",
    });
    expect(getPublishedBlogLocales("codex-agents-v2")).toEqual(["en", "uk"]);
  });

  test("ships social images and videos for the Blog index and every published edition", async () => {
    const articles = getAllBlogPosts({ includeDrafts: false });

    expect(await Bun.file(new URL("../../../public/images/og/blog.png", import.meta.url)).exists()).toBe(true);

    expect(await Bun.file(new URL("../../../public/videos/og/blog.mp4", import.meta.url)).exists()).toBe(true);

    for (const article of articles) {
      const video = socialVideoPath(article.socialImage.path);
      expect(await Bun.file(new URL(`../../../public${video}`, import.meta.url)).exists()).toBe(true);
      expect(await Bun.file(new URL(`../../../public${article.socialImage.path}`, import.meta.url)).exists()).toBe(
        true,
      );
    }
  });

  test("keeps every edition sourcePath inside src/content/blog and rejects escaping paths", async () => {
    const editions = blogManifest.flatMap(post => Object.values(post.editions));

    expect(editions.length).toBeGreaterThan(0);

    for (const edition of editions) {
      const relative = path.relative("src/content/blog", edition.sourcePath);

      expect(path.isAbsolute(relative)).toBe(false);
      expect(relative === ".." || relative.startsWith(`..${path.sep}`)).toBe(false);
      expect(await Bun.file(new URL(`../../../${edition.sourcePath}`, import.meta.url)).exists()).toBe(true);
    }

    const sample = getBlogPost("en", "shadcn-cn-benchmarks", { includeDrafts: true });
    if (!sample) throw new Error("Missing sample blog post");

    await expect(analyzeBlogPost({ ...sample, sourcePath: "src/app/layout.tsx" })).rejects.toThrow(
      "Blog source path must stay inside src/content/blog",
    );
  });
});
