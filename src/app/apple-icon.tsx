import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// iOS / Android "Add to Home Screen" icon, rendered from the same artwork as the favicon (app/icon.svg)
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  // full-bleed square: iOS/Android round the corners themselves (pre-rounded corners show as light wedges)
  const svg = readFileSync(join(process.cwd(), "src", "app", "icon.svg"), "utf8").replace('rx="16"', 'rx="0"');
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  return new ImageResponse(
    (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} width={180} height={180} alt="" />
    ),
    size,
  );
}
