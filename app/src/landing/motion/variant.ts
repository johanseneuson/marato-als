import { createContext, useContext, useSyncExternalStore } from "react";

export type Variant = "calm" | "bold";

/** ?v=bold switches the variant; anything else is calm. */
export const readVariant = (): Variant =>
  new URLSearchParams(window.location.search).get("v") === "bold" ? "bold" : "calm";

export interface MotionState {
  variant: Variant;
  reduced: boolean; // prefers-reduced-motion
  paused: boolean; // the hero's pause button stops every loop on the page
  setPaused: (p: boolean) => void;
}

export const MotionCtx = createContext<MotionState>({ variant: "calm", reduced: false, paused: false, setPaused: () => {} });
export const useMotion = () => useContext(MotionCtx);

const RM = "(prefers-reduced-motion: reduce)";
const sub = (cb: () => void) => {
  const m = window.matchMedia(RM);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
export function useReducedMotion() {
  return useSyncExternalStore(sub, () => window.matchMedia(RM).matches, () => false);
}
