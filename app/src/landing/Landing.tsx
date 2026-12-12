import { useMemo, useState } from "react";
import DitherBand from "./motion/DitherBand";
import { useLenis } from "./motion/useLenis";
import { MotionCtx, readVariant, useReducedMotion } from "./motion/variant";
import Built from "./sections/Built";
import Evidence from "./sections/Evidence";
import Exploded from "./sections/Exploded";
import ForecastFigure from "./sections/ForecastFigure";
import Hero from "./sections/Hero";
import HowItWorks from "./sections/HowItWorks";
import Limits from "./sections/Limits";
import Pathways from "./sections/Pathways";
import Problem from "./sections/Problem";
import VariantSwitch from "./sections/VariantSwitch";

export default function Landing() {
  const variant = useMemo(readVariant, []);
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const bold = variant === "bold";
  useLenis(bold && !reduced);

  return (
    <MotionCtx.Provider value={{ variant, reduced, paused, setPaused }}>
      <div className="lp" data-variant={variant}>
        <Hero />
        <DitherBand from="var(--lp-night)" to="var(--lp-paper)" height={bold ? 220 : 160} />
        <main id="main" tabIndex={-1}>
          <Problem />
          {bold && <DitherBand from="var(--lp-paper)" to="var(--lp-paper-2)" height={96} cell={6} />}
          <Exploded />
          <ForecastFigure />
          <Pathways />
          {bold && <DitherBand from="var(--lp-paper)" to="var(--lp-paper-2)" height={96} cell={6} />}
          <Evidence />
          <HowItWorks />
          <Built />
          <Limits />
        </main>
        <VariantSwitch />
      </div>
    </MotionCtx.Provider>
  );
}
