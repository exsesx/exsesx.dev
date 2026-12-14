import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import sharp from "sharp";
import { socialVideoPath } from "../src/lib/social-video";
import { socialCards, sweepMs } from "./generate-social-images";

type Card = ReturnType<typeof socialCards>[number];

async function assertPosterMatchesRenderer(card: Card, poster: Buffer) {
  const rendered = await sharp(Buffer.from(card.render())).removeAlpha().raw().toBuffer();
  const original = await sharp(poster).removeAlpha().raw().toBuffer();

  if (!rendered.equals(original)) {
    throw new Error(`Poster differs from the renderer: ${card.imagePath}. Regenerate the share image first.`);
  }
}

async function* frames(card: Card, poster: Buffer) {
  for (let frame = 0; frame < 120; frame++) {
    const elapsed = (frame * 1000) / 30 - 1500;
    if (elapsed <= 0 || elapsed >= sweepMs + 1000) {
      yield poster;
      continue;
    }

    yield await sharp(Buffer.from(card.render(elapsed)))
      .png({ compressionLevel: 1 })
      .toBuffer();
  }
}

// Keep the input signature in the MP4 so clean checkouts can skip unchanged cards.
const renderer = createHash("sha256");
for (const source of [
  import.meta.url,
  new URL("./generate-social-images.ts", import.meta.url),
  new URL("../src/lib/ascii-field.ts", import.meta.url),
]) {
  renderer.update(await readFile(new URL(source)));
}

for (const card of socialCards(process.argv[2])) {
  const output = path.join("public", socialVideoPath(card.imagePath));
  const poster = await readFile(path.join("public", card.imagePath));
  const signature = renderer.copy().update(card.render()).update(poster).digest("hex");
  if (await Bun.file(output).exists()) {
    const probe = Bun.spawnSync([
      "ffprobe",
      "-v",
      "error",
      "-show_entries",
      "format_tags=comment",
      "-of",
      "default=nw=1:nk=1",
      output,
    ]);
    if (probe.success && probe.stdout.toString().trim() === signature) continue;
  }

  await assertPosterMatchesRenderer(card, poster);
  await mkdir(path.dirname(output), { recursive: true });

  const temporary = `${output}.${randomUUID()}.mp4`;
  const encoder = spawn(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-f",
      "image2pipe",
      "-framerate",
      "30",
      "-c:v",
      "png",
      "-i",
      "pipe:0",
      "-an",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "17",
      "-movflags",
      "+faststart",
      "-metadata",
      `comment=${signature}`,
      temporary,
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );

  try {
    const [[code]] = await Promise.all([once(encoder, "close"), pipeline(frames(card, poster), encoder.stdin)]);
    if (code !== 0) throw new Error(`ffmpeg failed for ${output} (exit ${code})`);

    await rename(temporary, output);
    console.log(output);
  } finally {
    encoder.kill();
    await rm(temporary, { force: true });
  }
}
