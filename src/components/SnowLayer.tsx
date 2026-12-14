"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { getServerSnowSnapshot, getSnowSnapshot, subscribeToSnow } from "@/lib/snow-preference";
import { useMotionReduced } from "@/lib/use-motion-reduced";
import { useBlogFocus } from "./blog/BlogFocusProvider";

/*
 * December snow. Out of season, switched off, with Motion off, or in reader
 * focus mode nothing renders and the engine is never downloaded. Unmounting
 * stops the engine and takes the canvas with it, so switching off clears the
 * screen at once.
 */
export default function SnowLayer() {
  const snowSetting = useSyncExternalStore(subscribeToSnow, getSnowSnapshot, getServerSnowSnapshot);
  const motionReduced = useMotionReduced();
  const { isFocusMode } = useBlogFocus();

  if (snowSetting !== "on" || motionReduced || isFocusMode) {
    return null;
  }

  return <SnowCanvas />;
}

function SnowCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pileContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const pileContainer = pileContainerRef.current;

    if (canvas === null || pileContainer === null) {
      return;
    }

    let stopSnow: (() => void) | null = null;
    let isDisposed = false;

    import("@/lib/snow-engine")
      .then(({ startSnow }) => {
        if (!isDisposed) {
          stopSnow = startSnow(canvas, pileContainer);
        }
      })
      .catch(() => {
        // Decoration only: a chunk that fails to load leaves the page as it was.
      });

    return () => {
      isDisposed = true;
      stopSnow?.();
    };
  }, []);

  // The engine fills the pile container with one small canvas per pile.
  return (
    <>
      <div ref={pileContainerRef} aria-hidden="true" className="snow-piles" />
      {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas without tabIndex is not focusable, and the snow is decoration. */}
      <canvas ref={canvasRef} aria-hidden="true" className="snow-layer" />
    </>
  );
}
