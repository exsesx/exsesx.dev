import { ArrowRight, Rss } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import AsciiField from "@/components/AsciiField";
import BlogIndexTimeline from "@/components/blog/BlogIndexTimeline";
import BlogLocaleSwitcher from "@/components/blog/BlogLocaleSwitcher";
import BlogTags from "@/components/blog/BlogTags";
import BlogTitle from "@/components/blog/BlogTitle";
import { buttonVariants } from "@/components/ui/button-variants";
import { getBlogPostSummaries, getBlogPosts } from "@/content/blog/manifest";
import { BLOG_LOCALES, BLOG_UI, formatBlogDate, getBlogIndexPath, getBlogPostPath, isBlogLocale } from "@/lib/blog";
import { createBlogIndexMetadata } from "@/lib/metadata";
import { buildBlogIndexStructuredData, serializeStructuredData } from "@/lib/structured-data";

/* The newest entry is set a size up, in the same grid as the others. */
const INDEX_ROW_STYLES = {
  lead: {
    title: "section-title max-w-[24ch]",
    summary: "text-lead",
  },
  rest: {
    title: "text-balance text-title font-bold text-foreground",
    summary: "text-base leading-7",
  },
} as const;

type BlogIndexPageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: BlogIndexPageProps): Promise<Metadata> {
  const { locale } = await params;

  if (!isBlogLocale(locale)) {
    notFound();
  }

  const publishedLocales = BLOG_LOCALES.filter(
    published => getBlogPosts(published, { includeDrafts: false }).length > 0,
  );

  return createBlogIndexMetadata(locale, publishedLocales);
}

export default async function BlogIndexPage({ params }: BlogIndexPageProps) {
  const { locale } = await params;

  if (!isBlogLocale(locale)) {
    notFound();
  }

  const posts = await getBlogPostSummaries(locale);
  const copy = BLOG_UI[locale];
  const structuredData = buildBlogIndexStructuredData(locale, posts);

  return (
    <>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD is generated from the typed local Blog manifest.
        dangerouslySetInnerHTML={{ __html: serializeStructuredData(structuredData) }}
      />
      <main id="main-content" tabIndex={-1} className="blog-index flex w-full flex-col pb-section-s">
        {/* The masthead sits on the site's ASCII field, which fills the columns beside the title
            (a band above it on phones); the copy keeps the field clear around its lines, and the
            field starts below the header's first 64px so the nav never rests on glyphs. */}
        <header className="relative isolate" data-ascii-host="">
          <AsciiField className="absolute inset-x-0 top-16 bottom-0 -z-10" />
          <div className="page-safe-inline mx-auto grid w-full max-w-7xl gap-8 pb-section-s pt-36 lg:grid-cols-12 lg:gap-x-8 lg:pt-32">
            <div className="min-w-0 lg:col-span-9">
              <h1 className="display-title motion-rise text-display font-black text-foreground" data-ascii-avoid="">
                {copy.title}
              </h1>
              <p
                className="motion-rise motion-delay-1 mt-8 max-w-[48ch] text-pretty text-lead text-muted-foreground"
                data-ascii-avoid=""
              >
                {copy.description}
              </p>
              <div className="motion-rise motion-delay-2 mt-8 flex items-center gap-3" data-ascii-avoid="">
                <BlogLocaleSwitcher currentLocale={locale} />
                {posts.length > 0 ? (
                  <a
                    className="blog-rss-link"
                    href={`/blog/${locale}/rss.xml`}
                    aria-label={copy.rssFeed}
                    data-cuelume-tap=""
                  >
                    <Rss size={16} strokeWidth={2.4} />
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </header>

        {posts.length > 0 ? (
          /* One index, newest first, read as a commit log: a rail runs down the left edge with a
             node centred on each post, the newest post is HEAD, and the post fills the rest.
             Entries part by space alone; the rail is drawn in CSS from each row's node, the
             title link stretches over its row so the whole post is one target, and one dot
             rides the rail to whichever post is lit. */
          <BlogIndexTimeline className="blog-index-list page-safe-inline mx-auto w-full max-w-7xl">
            {posts.map((post, index) => {
              const styles = INDEX_ROW_STYLES[index === 0 ? "lead" : "rest"];

              return (
                <li key={post.slug}>
                  <article className="grid gap-y-3 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)] sm:items-baseline sm:gap-x-8 lg:grid-cols-12">
                    <p className="blog-index-meta flex gap-x-6 text-sm leading-6 tabular-nums text-muted-foreground sm:flex-col lg:col-span-3">
                      <span className="blog-index-node" aria-hidden="true">
                        <span className="blog-index-circle">
                          <span className="blog-index-core" />
                        </span>
                      </span>
                      <time dateTime={post.publishedAt}>{formatBlogDate(post.publishedAt, locale)}</time>
                      <span>
                        {post.readingMinutes} {copy.minRead}
                      </span>
                    </p>
                    <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
                      <h2 className={styles.title}>
                        <Link
                          className="blog-index-link"
                          data-cuelume-navigate=""
                          href={getBlogPostPath(locale, post.slug)}
                        >
                          <BlogTitle title={post.title} codeWords={post.titleCodeWords} />
                        </Link>
                      </h2>
                      <p className={`max-w-[60ch] text-pretty text-muted-foreground ${styles.summary}`}>
                        {post.description}
                      </p>
                      <BlogTags label={copy.tags} tags={post.tags} />
                    </div>
                  </article>
                </li>
              );
            })}
          </BlogIndexTimeline>
        ) : (
          <section className="blog-empty-state page-safe-inline mx-auto min-h-64 w-full max-w-7xl">
            <h2 className="section-title max-w-[24ch]">{copy.emptyTitle}</h2>
            <p className="mt-6 max-w-[48ch] text-pretty text-lead text-muted-foreground">{copy.emptyDescription}</p>
            <div className="mt-8">
              <Link
                href={locale === "en" ? "/projects" : getBlogIndexPath("en")}
                data-cuelume-navigate=""
                className={buttonVariants({ variant: "glass", size: "lg" })}
              >
                {copy.emptyAction}
                <ArrowRight data-icon="inline-end" strokeWidth={2.5} />
              </Link>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
