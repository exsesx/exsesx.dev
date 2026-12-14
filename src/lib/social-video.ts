export function socialVideoPath(imagePath: string) {
  const name = imagePath.replace(/^\/images\/(?:og\/)?/, "").replace(/\.png$/, "");

  return `/videos/og/${name}.mp4`;
}
