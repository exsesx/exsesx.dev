import { readFile } from "node:fs/promises";
import path from "node:path";
import { BLOG_LOCALES } from "@/lib/blog";
import codexAgentsV2 from "./codex-agents-v2/post";
import codexMemories from "./codex-memories/post";
import codexUsageTrackers from "./codex-usage-trackers/post";
import macosTilingWindowManagers from "./macos-tiling-window-managers/post";
import { analyzeMdxSource } from "./reading";
import safari26InvisibleTintSampler from "./safari-26-invisible-tint-sampler/post";
import safariMcp from "./safari-mcp/post";
import shadcnCnBenchmarks from "./shadcn-cn-benchmarks/post";
import switchingFromFishToNushell from "./switching-from-fish-to-nushell/post";
import type { AnalyzedBlogPostSummary, BlogLocale, BlogPost, BlogPostEntry, BlogPostSummary } from "./types";
import umbraLightDarkWallpapers from "./umbra-light-dark-wallpapers/post";

const BLOG_SOURCE_DIRECTORY = "src/content/blog";

const posts: readonly BlogPost[] = [
  macosTilingWindowManagers,
  safariMcp,
  codexUsageTrackers,
  shadcnCnBenchmarks,
  switchingFromFishToNushell,
  safari26InvisibleTintSampler,
  umbraLightDarkWallpapers,
  codexMemories,
  codexAgentsV2,
];

type BlogPostQueryOptions = {
  includeDrafts?: boolean;
};

// Topic tags are written in English once per post; the Ukrainian editions show them in Ukrainian. Names of
// products and technologies (Codex, Safari, macOS, CSS) are not translated, so unknown tags pass through as written.
const UK_TAG_LABELS: Readonly<Record<string, string>> = {
  "AI engineering": "AI-інженерія",
  Apps: "Застосунки",
  "Developer tools": "Інструменти розробника",
  Memory: "Пам’ять",
  Performance: "Продуктивність",
  "Personal setup": "Особисте налаштування",
  "Window managers": "Віконні менеджери",
};

function localizeTags(tags: readonly string[], locale: BlogLocale) {
  if (locale !== "uk") {
    return tags;
  }

  return tags.map(tag => UK_TAG_LABELS[tag] ?? tag);
}

export function getBlogPosts(
  locale: BlogLocale,
  { includeDrafts = process.env.NODE_ENV === "development" }: BlogPostQueryOptions = {},
): BlogPostSummary[] {
  return posts
    .flatMap(post => {
      const entry = getBlogPost(locale, post.slug, { includeDrafts });

      if (!entry) {
        return [];
      }

      const { load: _load, sourcePath: _sourcePath, ...summary } = entry;

      return [summary];
    })
    .sort((left, right) => right.publishedAt.localeCompare(left.publishedAt));
}

export function getBlogPost(
  locale: BlogLocale,
  slug: string,
  { includeDrafts = process.env.NODE_ENV === "development" }: BlogPostQueryOptions = {},
): BlogPostEntry | null {
  const post = posts.find(candidate => candidate.slug === slug);
  const edition = post?.editions[locale];

  if (!post || !edition || (!includeDrafts && edition.status !== "published")) {
    return null;
  }

  return {
    ...edition,
    locale,
    slug: post.slug,
    tags: localizeTags(post.tags, locale),
  };
}

export function getPublishedBlogLocales(slug: string): BlogLocale[] {
  return BLOG_LOCALES.filter(locale => getBlogPost(locale, slug, { includeDrafts: false }) !== null);
}

export function getAllBlogPosts(options: BlogPostQueryOptions = {}): BlogPostSummary[] {
  return BLOG_LOCALES.flatMap(locale => getBlogPosts(locale, options)).sort((left, right) =>
    right.publishedAt.localeCompare(left.publishedAt),
  );
}

export async function analyzeBlogPost(article: BlogPostEntry) {
  // A fixed directory prefix keeps Turbopack from tracing the whole project into every Blog function.
  const sourcePath = path.relative(BLOG_SOURCE_DIRECTORY, article.sourcePath);

  if (path.isAbsolute(sourcePath) || sourcePath === ".." || sourcePath.startsWith(`..${path.sep}`)) {
    throw new Error(`Blog source path must stay inside ${BLOG_SOURCE_DIRECTORY}: ${article.sourcePath}`);
  }

  const source = await readFile(path.join(process.cwd(), BLOG_SOURCE_DIRECTORY, sourcePath), "utf8");

  return analyzeMdxSource(source);
}

export async function getBlogPostSummaries(
  locale: BlogLocale,
  options: BlogPostQueryOptions = {},
): Promise<AnalyzedBlogPostSummary[]> {
  return Promise.all(
    getBlogPosts(locale, options).map(async summary => {
      const article = getBlogPost(locale, summary.slug, options);

      if (!article) {
        throw new Error(`Missing Blog entry for ${locale}/${summary.slug}`);
      }

      return {
        ...summary,
        ...(await analyzeBlogPost(article)),
      };
    }),
  );
}

export { posts as blogManifest };
