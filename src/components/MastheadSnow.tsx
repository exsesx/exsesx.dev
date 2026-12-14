"use client";

import type { CSSProperties, Ref } from "react";
import { MASTHEAD_FLAKES, SNOW_CRYSTAL_PATHS } from "@/lib/snow-crystals";

type FlakeStyle = CSSProperties & {
  "--snow-drift-x": string;
  "--snow-fall-y": string;
  "--snow-rotate": string;
  "--snow-opacity": number;
};

/*
 * Bounded masthead crystal flurry mounted inside AsciiField's decorative
 * wrapper. Uses CSS transform/opacity animations only (zero rAF, zero canvas),
 * finishes cleanly within 4.5 s, and receives AsciiField's pre-keep avoidance
 * mask so no flake crosses copy or interactive controls.
 */
export default function MastheadSnow({ ref }: { ref?: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} aria-hidden="true" className="masthead-snow" data-masthead-snow="active">
      {MASTHEAD_FLAKES.map(flake => {
        const style: FlakeStyle = {
          left: `${flake.xPct}%`,
          top: `${flake.yPct}%`,
          width: `${flake.size}px`,
          height: `${flake.size}px`,
          animationDuration: `${flake.durationMs}ms`,
          animationDelay: `${flake.delayMs}ms`,
          "--snow-drift-x": `${flake.driftX}px`,
          "--snow-fall-y": `${flake.fallY}px`,
          "--snow-rotate": `${flake.rotateDeg}deg`,
          "--snow-opacity": flake.opacity,
        };

        return (
          <svg
            key={flake.id}
            aria-hidden="true"
            className="masthead-snow-flake"
            viewBox="0 0 24 24"
            fill="none"
            style={style}
          >
            {flake.kind === "crystal" ? (
              SNOW_CRYSTAL_PATHS.map(d => (
                <path key={d} d={d} stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
              ))
            ) : (
              <path d="M12 4.5L19.5 12L12 19.5L4.5 12Z" fill="currentColor" />
            )}
          </svg>
        );
      })}
    </div>
  );
}
