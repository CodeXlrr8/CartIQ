"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

export interface CountUpProps {
  value: number;
  format: (n: number) => string;
  /** Animation length in ms; kept within the 150–300ms motion budget. */
  duration?: number;
}

const MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeToMotionPreference(onChange: () => void) {
  const query = window.matchMedia(MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function readMotionPreference() {
  return window.matchMedia(MOTION_QUERY).matches;
}

/**
 * Counts from 0 to `value` once on first mount, then follows later values
 * directly. Starts from the same number on the server and the client, so
 * hydration matches, and jumps straight to the final figure when the user
 * prefers reduced motion.
 */
export function CountUp({ value, format, duration = 300 }: CountUpProps) {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeToMotionPreference,
    readMotionPreference,
    () => false
  );
  const [counting, setCounting] = useState(0);
  const [counted, setCounted] = useState(false);
  const countedRef = useRef(false);

  useEffect(() => {
    if (prefersReducedMotion || countedRef.current) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      setCounting(value * (1 - Math.pow(1 - progress, 3)));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
        return;
      }
      countedRef.current = true;
      setCounted(true);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // `countedRef` stops this restarting once the first count has landed;
    // a moved target mid-count simply animates to the new number.
  }, [value, duration, prefersReducedMotion]);

  const shown = prefersReducedMotion || counted ? value : counting;

  return <span className="tabular">{format(shown)}</span>;
}
