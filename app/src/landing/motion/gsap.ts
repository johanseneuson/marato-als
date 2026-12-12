import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/** Enter/exit and on-screen easings (Emil Kowalski): never ease-in. */
export const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
export const EASE_MOVE = "cubic-bezier(0.77, 0, 0.175, 1)";
gsap.registerEase?.("lpOut", (p: number) => 1 - Math.pow(1 - p, 4));

/** gsap.matchMedia conditions every motion block is gated with. */
export const MQ = {
  motion: "(prefers-reduced-motion: no-preference)",
  reduce: "(prefers-reduced-motion: reduce)",
  wide: "(min-width: 900px)",
  fine: "(hover: hover) and (pointer: fine)",
};

export { gsap, ScrollTrigger, useGSAP };
