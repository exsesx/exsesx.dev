import { describe, expect, test } from "bun:test";
import { socialCards } from "../../scripts/generate-social-images";
import { createPageMetadata, createProjectSocialImage, projectsSocialImage, rootMetadata } from "./metadata";
import { projects } from "./projects";
import { socialVideoPath } from "./social-video";

describe("social share videos", () => {
  test("ships both PNG poster and MP4 video for every card from socialCards()", async () => {
    const cards = socialCards();

    expect(cards.length).toBeGreaterThanOrEqual(3 + projects.length);

    for (const card of cards) {
      const posterFile = Bun.file(new URL(`../../public${card.imagePath}`, import.meta.url));
      const videoFile = Bun.file(new URL(`../../public${socialVideoPath(card.imagePath)}`, import.meta.url));

      expect(await posterFile.exists()).toBe(true);
      expect(posterFile.size).toBeGreaterThan(0);
      expect(await videoFile.exists()).toBe(true);
      expect(videoFile.size).toBeGreaterThan(0);
    }
  });

  test("advertises versioned og:video metadata for home, projects, and every project page", () => {
    expect(rootMetadata.openGraph?.videos).toEqual([
      {
        url: expect.stringMatching(/^https:\/\/.*\/videos\/og\/social-preview\.mp4\?v=\d+$/),
        secureUrl: expect.stringMatching(/^https:\/\/.*\/videos\/og\/social-preview\.mp4\?v=\d+$/),
        type: "video/mp4",
        width: 1200,
        height: 630,
      },
    ]);

    const projectsMeta = createPageMetadata({
      title: "Projects",
      description: "Client work",
      path: "/projects",
      image: projectsSocialImage,
    });

    expect(projectsMeta.openGraph?.videos).toEqual([
      {
        url: expect.stringMatching(/^https:\/\/.*\/videos\/og\/projects\.mp4\?v=\d+$/),
        secureUrl: expect.stringMatching(/^https:\/\/.*\/videos\/og\/projects\.mp4\?v=\d+$/),
        type: "video/mp4",
        width: 1200,
        height: 630,
      },
    ]);

    for (const project of projects) {
      const meta = createPageMetadata({
        title: project.name,
        description: project.description,
        path: `/project/${project.slug}`,
        image: createProjectSocialImage(project.slug, project.name),
      });

      expect(meta.openGraph?.videos).toEqual([
        {
          url: expect.stringMatching(new RegExp(`^https://.*/videos/og/project-${project.slug}\\.mp4\\?v=\\d+$`)),
          secureUrl: expect.stringMatching(new RegExp(`^https://.*/videos/og/project-${project.slug}\\.mp4\\?v=\\d+$`)),
          type: "video/mp4",
          width: 1200,
          height: 630,
        },
      ]);
    }
  });
});
