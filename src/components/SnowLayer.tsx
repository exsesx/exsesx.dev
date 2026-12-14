"use client";

import { type CSSProperties, useEffect, useState } from "react";
import { SNOW_CRYSTAL_PATHS, SNOW_FLAKES } from "@/lib/snow-crystals";
import { useSnowActive } from "./useSnowActive";

type FallStyle = CSSProperties & {
  "--snow-fall-duration": string;
  "--snow-fall-delay": string;
  "--snow-opacity": number;
};

type SwayStyle = CSSProperties & {
  "--snow-sway-duration": string;
  "--snow-sway-delay": string;
  "--snow-sway-x": string;
  "--snow-rotate": string;
};

/*
 * December snowfall. Renders nothing outside winter, when Snow or Motion is
 * off, or in reader focus mode. Pure GPU-composited CSS transforms (zero rAF,
 * zero canvas backing store), using coprime fall/sway durations so trajectories
 * stay organic and pausing automatically when the tab is hidden.
 */
export default function SnowLayer() {
  const snowActive = useSnowActive();

  if (!snowActive) {
    return null;
  }

  return <SnowField />;
}

function SnowField() {
  const [isPaused, setIsPaused] = useState(() => (typeof document !== "undefined" ? document.hidden : false));

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsPaused(document.hidden);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="snow-layer"
      data-snow-layer="active"
      data-snow-paused={isPaused ? "true" : undefined}
    >
      {SNOW_FLAKES.map(flake => {
        const fallStyle: FallStyle = {
          left: `${flake.xPct}%`,
          "--snow-fall-duration": `${flake.fallMs}ms`,
          "--snow-fall-delay": `${flake.fallDelayMs}ms`,
          "--snow-opacity": flake.opacity,
        };
        const swayStyle: SwayStyle = {
          width: `${flake.size}px`,
          height: `${flake.size}px`,
          "--snow-sway-duration": `${flake.swayMs}ms`,
          "--snow-sway-delay": `${flake.swayDelayMs}ms`,
          "--snow-sway-x": `${flake.swayPx}px`,
          "--snow-rotate": `${flake.rotateDeg}deg`,
        };

        return (
          <span
            key={flake.id}
            className={flake.desktopOnly ? "snow-flake snow-flake--desktop" : "snow-flake"}
            data-snow-depth={flake.layer}
            style={fallStyle}
          >
            {flake.kind === "crystal" ? (
              <svg aria-hidden="true" className="snow-flake-body" viewBox="0 0 24 24" fill="none" style={swayStyle}>
                {SNOW_CRYSTAL_PATHS.map(d => (
                  <path key={d} d={d} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                ))}
              </svg>
            ) : (
              <span className="snow-flake-body snow-flake-dot" style={swayStyle} />
            )}
          </span>
        );
      })}
    </div>
  );
}
