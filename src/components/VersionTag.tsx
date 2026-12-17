import { cn } from "../lib/utils";

const tagClassName =
  "flex items-center gap-2 text-xs font-semibold text-muted-foreground transition-colors duration-200 hover:text-foreground";

export default function VersionTag() {
  const commitHash = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;

  if (!commitHash) {
    return null;
  }

  const owner = process.env.NEXT_PUBLIC_VERCEL_GIT_REPO_OWNER;
  const slug = process.env.NEXT_PUBLIC_VERCEL_GIT_REPO_SLUG;
  const short = commitHash.substring(0, 7);

  const content = (
    <>
      <span aria-hidden="true" className="h-px w-7 bg-linear-to-r from-transparent to-foreground/20" />
      {short}
      <span aria-hidden="true" className="h-px w-7 bg-linear-to-l from-transparent to-foreground/20" />
    </>
  );

  return (
    <div className="site-version-tag flex w-full justify-center px-4 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))]">
      {owner && slug ? (
        <a
          href={`https://github.com/${owner}/${slug}/commit/${commitHash}`}
          target="_blank"
          rel="noreferrer"
          title={commitHash}
          className={cn(
            tagClassName,
            "min-h-10 rounded-full px-3 underline-offset-4 hover:underline focus-visible:underline pointer-coarse:min-h-11",
          )}
        >
          {content}
        </a>
      ) : (
        <span title={commitHash} className={cn(tagClassName, "py-3")}>
          {content}
        </span>
      )}
    </div>
  );
}
