import { useS } from "../strings";

// Side (sagittal) view facing left, drawn in base coordinates and shifted right by 100 so the layers
// have room to separate: swallowing structures move up-left, breathing structures down-right.
// Schematic, not to scale.

const RINGS = Array.from({ length: 10 }, (_, i) => 412 + i * 19);
const vx = (t: number) => 528 + Math.sin(t * Math.PI * 0.9) * 40 - t * 6;
// Brainstem into the spinal cord, threaded through the vertebral bodies drawn below.
const CORD = "M470 236 C490 280 520 320 " + `${vx(0) + 15} 360 ` +
  Array.from({ length: 17 }, (_, i) => { const t = i / 16; return `L${(vx(t) + 15).toFixed(1)} ${(373 + t * 590).toFixed(1)}`; }).join(" ");

export default function Anatomy() {
  const s = useS();
  return (
    <svg className="lp-anat" viewBox="0 0 1000 1000" role="img" aria-label={s("anatomyAlt")}>
      <g transform="translate(100 0)">
        {/* Neutral body: skin outline, brain, spine, palate */}
        <g className="lp-anat-base">
          <path className="a-skin" d="M420 60 C520 55 590 120 592 210 C594 280 570 330 545 360 C530 380 528 420 532 470
            C540 520 585 545 600 580 C612 650 612 820 600 960 L300 960 C292 850 285 700 300 600 C310 560 350 530 372 500
            C380 470 378 430 372 405 C365 385 330 380 304 372 C288 368 282 352 286 338 C288 326 280 318 281 308
            C282 300 279 296 280 290 C281 280 284 270 283 262 C272 258 252 256 247 246 C243 236 262 214 274 190
            C280 178 268 168 272 152 C280 110 330 62 420 60 Z" />
          <path className="a-brain" d="M318 150 C322 96 392 78 452 86 C520 94 566 130 568 186 C569 226 548 250 512 252
            C486 254 470 240 450 246 C410 258 360 250 336 228 C318 212 314 182 318 150 Z" />
          <path className="a-brain-fold" d="M360 120 C380 140 372 170 396 182 M430 100 C426 130 446 150 440 180 M494 110
            C480 140 510 160 500 200 M350 200 C380 196 400 214 430 210" />
          <path className="a-cord" d={CORD} />
          {Array.from({ length: 17 }, (_, i) => {
            const t = i / 16, y = 360 + t * 590;
            const x = vx(t);
            return <rect key={i} className="a-vert" x={x} y={y} width={30} height={26} rx={6} />;
          })}
          <path className="a-palate" d="M290 262 C330 258 380 258 410 262 C428 266 438 278 444 292" />
        </g>

        {/* Swallowing: tongue, pharynx, oesophagus (to the stomach) */}
        <g className="lp-anat-bulbar">
          <path className="a-fill" d="M445 232 C452 280 442 330 434 400 L462 400 C472 330 480 280 476 232 Z" />
          <path className="a-fill" d="M434 400 C440 520 455 650 465 770 L490 770 C482 650 470 520 462 400 Z" />
          <path className="a-fill" d="M465 770 C430 790 400 840 420 880 C450 910 520 892 520 842 C520 804 502 778 490 770 Z" />
          <path className="a-fill a-strong" d="M296 292 C300 268 360 250 410 262 C440 270 446 300 432 330 C420 352 390 360 360 350
            C330 340 302 318 296 292 Z" />
          <path className="a-line" d="M430 352 C440 362 446 374 444 386" />
          <g className="lp-anat-labels">
            <path className="a-lead" d="M290 316 L312 312" />
            <text x="282" y="322" textAnchor="end">{s("partTongue")}</text>
            <path className="a-lead" d="M460 214 L460 232" />
            <text x="460" y="204" textAnchor="middle">{s("partPharynx")}</text>
            <path className="a-lead" d="M432 612 L452 612" />
            <text x="424" y="618" textAnchor="end">{s("partOesophagus")}</text>
          </g>
        </g>

        {/* Breathing: larynx and trachea, lung, diaphragm */}
        <g className="lp-anat-resp">
          <path className="a-fill a-lung" d="M410 512 C360 515 322 585 314 660 C308 715 316 748 330 768 C372 738 410 712 445 706
            C500 712 548 748 588 792 C600 740 598 640 572 585 C548 540 470 508 410 512 Z" />
          <path className="a-line" d="M342 612 C420 640 500 690 560 760" />
          <path className="a-fill" d="M386 392 C390 470 396 540 402 600 L426 600 C424 540 420 470 420 392 Z" />
          {RINGS.map((y) => <path key={y} className="a-ring" d={`M${389 + (y - 412) * 0.06} ${y} L${421 + (y - 412) * 0.03} ${y}`} />)}
          <path className="a-line" d="M414 600 C420 620 430 632 446 640 M414 600 C404 622 392 636 376 646" />
          <path className="a-dia" d="M306 786 C340 760 390 708 445 700 C510 702 560 750 606 812" />
          <g className="lp-anat-labels">
            <path className="a-lead" d="M424 476 L446 476" />
            <text x="452" y="482">{s("partTrachea")}</text>
            <path className="a-lead" d="M580 610 L600 610" />
            <text x="606" y="616">{s("partLungs")}</text>
            <path className="a-lead" d="M596 800 L612 812" />
            <text x="618" y="824">{s("partDiaphragm")}</text>
          </g>
        </g>
      </g>
    </svg>
  );
}
