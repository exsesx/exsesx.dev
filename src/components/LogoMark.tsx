import { type SVGProps, useId } from "react";

const logoPath = "M84 84 168 96 256 334 344 96 428 84 298 430c-4 10-12 16-23 16h-38c-11 0-19-6-23-16Z";
const prideStripePeriods = ["first", "second"] as const;
const prideStripeBands = [
  { id: "pink", color: "#FF4FA3" },
  { id: "red", color: "#F43F3F" },
  { id: "orange", color: "#FF8A00" },
  { id: "yellow", color: "#FFE500" },
  { id: "green", color: "#31C95E" },
  { id: "cyan", color: "#16B8D8" },
  { id: "blue", color: "#3457FF" },
  { id: "violet", color: "#8E44FF" },
] as const;

// Six-arm crystal centered in the inner V notch at (256, 152), radius 36.
const notchCrystalPaths = ["M256 116V188", "M224.8 134L287.2 170", "M287.2 134L224.8 170"] as const;

type LogoMarkProps = SVGProps<SVGSVGElement> & {
  snow?: boolean;
};

export default function LogoMark({ className, snow = false, ...props }: LogoMarkProps) {
  const clipPathId = `${useId().replace(/:/g, "")}-logo-pride-clip`;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 512 512"
      fill="none"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <defs>
        <clipPath id={clipPathId}>
          <path d={logoPath} />
        </clipPath>
      </defs>
      <path className="logo-mark-main" d={logoPath} fill="var(--logo-foreground, currentColor)" />
      <g className="logo-mark-pride" clipPath={`url(#${clipPathId})`}>
        <g className="logo-mark-pride-stripes">
          {prideStripePeriods.map((periodId, periodIndex) =>
            prideStripeBands.map((band, bandIndex) => (
              <rect
                key={`${periodId}-${band.id}`}
                x="0"
                y={periodIndex * 512 + bandIndex * 64}
                width="512"
                height="64"
                fill={band.color}
              />
            )),
          )}
        </g>
      </g>
      {snow ? (
        <g className="logo-mark-snow" data-logo-snow="active">
          <g className="logo-snow-settle">
            {notchCrystalPaths.map(d => (
              <path
                key={d}
                d={d}
                stroke="var(--logo-foreground, currentColor)"
                strokeWidth="20"
                strokeLinecap="round"
              />
            ))}
          </g>
          <circle className="logo-snow-grain-a" cx="128" cy="236" r="13" fill="var(--logo-foreground, currentColor)" />
          <circle className="logo-snow-grain-b" cx="384" cy="212" r="11" fill="var(--logo-foreground, currentColor)" />
        </g>
      ) : null}
    </svg>
  );
}
