import { useMotion } from "../motion/variant";
import { useS } from "../strings";

/** Small fixed control to compare the two motion variants (?v=calm / ?v=bold). */
export default function VariantSwitch() {
  const s = useS();
  const { variant } = useMotion();
  const href = (v: string) => `?v=${v}${window.location.hash}`;
  return (
    <nav className="lp-variant" aria-label={s("motion")}>
      <span>{s("motion")}</span>
      <a href={href("calm")} aria-current={variant === "calm" ? "page" : undefined}>{s("calm")}</a>
      <a href={href("bold")} aria-current={variant === "bold" ? "page" : undefined}>{s("bold")}</a>
    </nav>
  );
}
