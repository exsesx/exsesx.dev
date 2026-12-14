"use client";

import { useSyncExternalStore } from "react";
import { useBlogFocus } from "@/components/blog/BlogFocusProvider";
import { getServerSnowSnapshot, getSnowSnapshot, subscribeToSnow } from "./snow-preference";
import { useMotionReduced } from "./use-motion-reduced";

/*
 * Whether December snow should render right now. Requires winter season, the
 * visitor's Snow toggle on, effective Motion on, and reader focus mode off.
 */
export function useSnowActive() {
  const snowSetting = useSyncExternalStore(subscribeToSnow, getSnowSnapshot, getServerSnowSnapshot);
  const motionReduced = useMotionReduced();
  const { isFocusMode } = useBlogFocus();

  return snowSetting === "on" && !motionReduced && !isFocusMode;
}
