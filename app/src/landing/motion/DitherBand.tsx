import { useEffect, useRef } from "react";
import { ScrollTrigger } from "./gsap";
import { useMotion } from "./variant";

// 8x8 Bayer matrix, normalised to 0..1.
const B8 = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
].map((v) => (v + 0.5) / 64);

const rgb = (css: string, el: Element) => {
  const v = css.match(/^var\((--[\w-]+)\)$/);
  if (v) css = getComputedStyle(el).getPropertyValue(v[1]).trim() || "#000";
  const c = document.createElement("canvas").getContext("2d")!;
  c.fillStyle = css;
  c.fillRect(0, 0, 1, 1);
  return c.getImageData(0, 0, 1, 1).data;
};

interface Props {
  from: string; // colour at the top
  to: string; // colour at the bottom
  height?: number; // css px
  cell?: number; // dither cell in css px
  /** scroll: the boundary slides with scroll while the band crosses the viewport. static: one frame. */
  mode?: "scroll" | "static";
}

/**
 * Ordered (Bayer) dither between two section colours. Decorative, never on data.
 * Under reduced motion or mode="static" it draws once at the midpoint.
 */
export default function DitherBand({ from, to, height = 160, cell = 4, mode = "scroll" }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { reduced } = useMotion();

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const a = rgb(from, canvas), b = rgb(to, canvas);
    let cols = 0, rows = 0, img: ImageData | null = null, progress = 0.5, raf = 0;

    const draw = () => {
      raf = 0;
      if (!img) return;
      const d = img.data;
      // p in -0.6..0.6 shifts the boundary through the band as it scrolls past.
      const shift = (progress - 0.5) * 1.2;
      for (let y = 0; y < rows; y++) {
        const t = (y + 0.5) / rows + shift;
        for (let x = 0; x < cols; x++) {
          const on = B8[(y & 7) * 8 + (x & 7)] < t;
          const c = on ? b : a, i = (y * cols + x) * 4;
          d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const size = () => {
      cols = Math.max(1, Math.ceil(canvas.clientWidth / cell));
      rows = Math.max(1, Math.ceil(height / cell));
      canvas.width = cols; canvas.height = rows;
      img = ctx.createImageData(cols, rows);
      queue();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(canvas);

    let st: ScrollTrigger | undefined;
    if (mode === "scroll" && !reduced) {
      st = ScrollTrigger.create({
        trigger: canvas, start: "top bottom", end: "bottom top",
        onUpdate: (s) => { progress = 0.15 + s.progress * 0.7; queue(); },
      });
    }
    return () => { ro.disconnect(); st?.kill(); cancelAnimationFrame(raf); };
  }, [from, to, height, cell, mode, reduced]);

  return <canvas ref={ref} className="lp-dither" style={{ height }} aria-hidden="true" />;
}
