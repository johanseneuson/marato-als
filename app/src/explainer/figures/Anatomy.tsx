import { useEffect, useId, useState } from "react";
import modelData from "./anatomy_model.json";
import "./anatomy.css";

type Onset = "bulbar" | "spinal";
type PartId = "tongue" | "pharynx" | "larynx" | "oesophagus" | "trachea" | "lungs" | "diaphragm";

interface Point {
  month: number;
  q1_speech: number;
  q3_swallowing: number;
  bulbar_strength: number;
  weight_loss_pct: number;
  fvc_pct_pred: number;
  q10_dyspnea: number;
  q11_orthopnea: number;
  q12_resp_insufficiency: number;
  resp_strength: number;
  nutrition_met: boolean;
  niv_met: boolean;
}

interface Trajectory {
  onset: Onset;
  nutrition_month: number | null;
  niv_month: number | null;
  first_event: string;
  points: Point[];
}

const PARTS: Record<PartId, { name: string; domain: "bulbar" | "resp"; role: string; measure: string }> = {
  tongue: {
    name: "Tongue (genioglossus & intrinsic muscles)",
    domain: "bulbar",
    role: "Shapes speech and propels the food bolus posteriorly into the pharynx.",
    measure: "ALSFRS-R q1 speech & q3 swallowing",
  },
  pharynx: {
    name: "Pharynx (constrictors)",
    domain: "bulbar",
    role: "Sequentially contracts to clear food past the airway into the upper oesophagus.",
    measure: "ALSFRS-R q3 swallowing (proxy <= 2)",
  },
  larynx: {
    name: "Larynx & epiglottis",
    domain: "bulbar",
    role: "Elevates and seals the glottis during swallowing to prevent aspiration.",
    measure: "ALSFRS-R q3 swallowing & aspiration risk",
  },
  oesophagus: {
    name: "Oesophagus",
    domain: "bulbar",
    role: "Posterior muscular conduit to the stomach; gastrostomy (PEG/RIG) bypasses oral/pharyngeal failure.",
    measure: "Weight loss >= 10% from baseline (EAN 2024)",
  },
  trachea: {
    name: "Trachea & main bronchi",
    domain: "resp",
    role: "Cartilage-ringed airway conducting air to the lungs; kept clear by cough peak flow.",
    measure: "Airway clearance & FVC % predicted",
  },
  lungs: {
    name: "Lungs (pleural volume)",
    domain: "resp",
    role: "Expand passively as the diaphragm descends; vital capacity falls as inspiratory muscles weaken.",
    measure: "FVC % predicted (NIV proxy < 50%, AAN 2009)",
  },
  diaphragm: {
    name: "Diaphragm",
    domain: "resp",
    role: "Primary inspiratory muscle dome; weakness causes orthopnea when lying flat and nocturnal hypoventilation.",
    measure: "ALSFRS-R q11 orthopnea & q12 resp. insufficiency (<= 3)",
  },
};

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

export default function Anatomy() {
  const uid = useId().replace(/:/g, "");
  const [onset, setOnset] = useState<Onset>("bulbar");
  const [month, setMonth] = useState<number>(6);
  const [activePart, setActivePart] = useState<PartId | null>(null);
  const [breathing, setBreathing] = useState<boolean>(true);
  const [phase, setPhase] = useState<number>(0);

  const trajectories = modelData.trajectories as Record<Onset, Trajectory>;
  const traj = trajectories[onset];
  const pt = traj.points[Math.min(Math.max(month, 0), traj.points.length - 1)];

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (mq?.matches || !breathing) {
      setPhase(0);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      // Calm 4.2s respiratory cycle
      const s = Math.sin(((now - t0) / 4200) * Math.PI * 2);
      setPhase((s + 1) * 0.5);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [breathing]);

  // Anatomical parameters driven directly by the synthetic model point
  const bStr = pt.bulbar_strength; // 0.12 .. 1.0
  const rStr = pt.resp_strength;   // 0.12 .. 1.0

  // Tongue thins and flattens slightly as bulbar strength drops
  const tongueArch = lerp(114, 96, bStr);
  const tongueOp = lerp(0.45, 0.96, bStr);
  const pharynxW = lerp(12, 18, bStr);
  const epiglottisTilt = lerp(-6, -24, bStr);

  // Diaphragm excursion & thickness scale with respiratory strength
  const breathAmp = lerp(2.5, 13, rStr);
  const diaphY = 326 + phase * breathAmp;
  const diaphThick = lerp(4.5, 11, rStr);
  const lungScaleY = 1 + (phase * breathAmp) / 145;
  const lungOp = lerp(0.48, 0.92, rStr);

  const partAttrs = (id: PartId) => ({
    className: `anat-part${activePart === id ? " is-active" : ""}`,
    tabIndex: 0,
    role: "button" as const,
    "aria-label": `${PARTS[id].name}. ${PARTS[id].role}`,
    onMouseEnter: () => setActivePart(id),
    onMouseLeave: () => setActivePart(null),
    onFocus: () => setActivePart(id),
    onBlur: () => setActivePart(null),
  });

  const inspected = activePart ? PARTS[activePart] : null;
  const firstLabel =
    traj.first_event === "nutrition"
      ? `Nutrition first (mo ${traj.nutrition_month})`
      : traj.first_event === "niv"
        ? `NIV first (mo ${traj.niv_month})`
        : "Neither crossed by mo 24";

  return (
    <figure className="how-fig anat-card" aria-label="Fig. 1: Operable anatomy of swallowing and breathing decline">
      <div className="how-fig-head">
        <span className="how-fig-id">Fig. 1</span>
        <span className="how-fig-title">Swallowing and breathing pathways across 24 months</span>
        <span className="synthetic-tag" title={modelData.source}>
          Synthetic trajectory
        </span>
      </div>

      <div className="anat-controls">
        <div className="anat-seg" role="group" aria-label="Onset type">
          <button
            type="button"
            className={onset === "bulbar" ? "on" : ""}
            onClick={() => {
              setOnset("bulbar");
              setMonth(trajectories.bulbar.nutrition_month ?? 6);
            }}
          >
            Bulbar onset
          </button>
          <button
            type="button"
            className={onset === "spinal" ? "on" : ""}
            onClick={() => {
              setOnset("spinal");
              setMonth(trajectories.spinal.niv_month ?? 19);
            }}
          >
            Spinal onset
          </button>
        </div>

        <label className="anat-slider-wrap">
          <span className="how-k">Month from visit 1</span>
          <input
            type="range"
            min={0}
            max={24}
            step={1}
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            aria-label="Months since first clinic visit"
          />
          <span className="how-mono anat-mo">mo {month}</span>
        </label>

        <button
          type="button"
          className="how-btn anat-pause"
          onClick={() => setBreathing((b) => !b)}
          aria-pressed={!breathing}
        >
          {breathing ? "Pause motion" : "Play motion"}
        </button>
      </div>

      <div className="anat-stage">
        <svg
          viewBox="0 0 640 400"
          className="anat-svg"
          role="img"
          aria-label={`Sagittal head, neck and thorax cutaway at month ${month} for ${onset} onset`}
        >
          <defs>
            <linearGradient id={`${uid}-skin`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fbfaf7" />
              <stop offset="65%" stopColor="#f0ede4" />
              <stop offset="100%" stopColor="#e4dfd2" />
            </linearGradient>
            <linearGradient id={`${uid}-muscle`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c77966" />
              <stop offset="60%" stopColor="#a95a49" />
              <stop offset="100%" stopColor="#843f31" />
            </linearGradient>
            <linearGradient id={`${uid}-lung`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e8eef5" />
              <stop offset="55%" stopColor="#cfdce9" />
              <stop offset="100%" stopColor="#b0c4d9" />
            </linearGradient>
            <linearGradient id={`${uid}-lung-warn`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f9e6e4" />
              <stop offset="100%" stopColor="#e6bbb6" />
            </linearGradient>
            <linearGradient id={`${uid}-air`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f5f4ef" />
              <stop offset="100%" stopColor="#e6e4dc" />
            </linearGradient>
          </defs>

          {/* Subtle drafting grid */}
          <g className="anat-grid" opacity="0.45">
            {[80, 160, 240, 320].map((y) => (
              <line key={y} x1="20" y1={y} x2="620" y2={y} stroke="#e5e5e5" strokeWidth="1" />
            ))}
          </g>

          {/* 1. Head, neck & upper torso silhouette (back layer) */}
          <path
            d="M 185 28 C 145 28, 120 55, 118 88 L 106 105 C 102 110, 106 116, 113 116 L 116 128 C 112 135, 115 144, 124 146 L 128 164 C 134 172, 152 174, 164 176 L 166 206 C 148 216, 128 232, 122 258 L 116 376 L 340 376 L 336 258 C 330 232, 308 214, 286 202 L 284 156 C 304 134, 314 102, 310 72 C 306 42, 260 28, 185 28 Z"
            fill={`url(#${uid}-skin)`}
            stroke="#c9c4b8"
            strokeWidth="1.25"
          />

          {/* 2. Cervical & upper thoracic vertebrae (C1-T4 structural anchor) */}
          <g className="anat-spine" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <rect
                key={i}
                x={252 + (i > 4 ? (i - 4) * 2 : 0)}
                y={84 + i * 24}
                width={18}
                height={18}
                rx={3}
                fill="#e7e4dc"
                stroke="#beb9ac"
                strokeWidth="1"
              />
            ))}
          </g>

          {/* 3. Nasal cavity & hard/soft palate */}
          <path
            d="M 122 86 C 142 74, 178 72, 206 82 C 218 86, 226 98, 226 112 L 210 112 C 204 100, 182 95, 146 96 L 122 96 Z"
            fill={`url(#${uid}-air)`}
            stroke="#c5c0b4"
            strokeWidth="1"
          />

          {/* 4. Oesophagus (posterior muscular tube behind trachea) */}
          <g {...partAttrs("oesophagus")}>
            <path
              d={`M 232 152 C 236 188, 236 244, 232 346 L ${232 + 12} 346 C 248 244, 248 188, 244 152 Z`}
              fill={pt.nutrition_met ? "#d7e6f7" : "#ebe6dc"}
              stroke={pt.nutrition_met ? "#2a6fbf" : "#9b9487"}
              strokeWidth={pt.nutrition_met ? 1.6 : 1.1}
            />
          </g>

          {/* 5. Pharynx (oropharynx -> hypopharynx) */}
          <g {...partAttrs("pharynx")}>
            <path
              d={`M 212 104 C 228 106, 238 118, 240 156 L ${240 - pharynxW} 156 C ${236 - pharynxW} 126, 224 116, 208 114 Z`}
              fill={pt.nutrition_met ? "#d7e6f7" : "#f3efe6"}
              stroke={pt.nutrition_met ? "#2a6fbf" : "#8c867a"}
              strokeWidth={pt.nutrition_met ? 1.6 : 1.1}
            />
          </g>

          {/* 6. Tongue (muscular body; thins as q3_swallowing declines) */}
          <g {...partAttrs("tongue")}>
            <path
              d={`M 126 126 C 144 ${tongueArch}, 182 ${tongueArch - 4}, 206 118 C 214 128, 210 144, 192 148 C 166 152, 138 144, 126 134 Z`}
              fill={`url(#${uid}-muscle)`}
              fillOpacity={tongueOp}
              stroke={pt.nutrition_met ? "#2a6fbf" : "#7a3b2e"}
              strokeWidth={pt.nutrition_met ? 1.6 : 1.1}
            />
            {/* Tongue muscle fiber lines */}
            <path
              d={`M 142 132 C 162 ${tongueArch + 12}, 184 ${tongueArch + 12}, 198 128`}
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.35"
              strokeWidth="1"
            />
          </g>

          {/* 7. Larynx & epiglottis */}
          <g {...partAttrs("larynx")}>
            <path
              d="M 198 158 L 222 158 L 224 186 L 196 186 Z"
              fill="#eceae2"
              stroke="#8f897d"
              strokeWidth="1.1"
            />
            {/* Epiglottis leaf */}
            <path
              d="M 208 156 C 212 146, 218 142, 222 145"
              fill="none"
              stroke="#7a3b2e"
              strokeWidth="2.4"
              strokeLinecap="round"
              transform={`rotate(${epiglottisTilt} 208 156)`}
            />
            {/* Vocal fold hint */}
            <line x1="201" y1="172" x2="219" y2="172" stroke="#8f897d" strokeWidth="1.2" strokeDasharray="3 2" />
          </g>

          {/* 8. Trachea with hyaline cartilage C-rings */}
          <g {...partAttrs("trachea")}>
            <rect
              x="202"
              y="186"
              width="20"
              height="68"
              rx="3"
              fill={`url(#${uid}-air)`}
              stroke="#8f897d"
              strokeWidth="1.1"
            />
            {[194, 203, 212, 221, 230, 239, 248].map((y) => (
              <line key={y} x1="203" y1={y} x2="221" y2={y} stroke="#b5b0a4" strokeWidth="1.5" />
            ))}
          </g>

          {/* 9. Lungs (left & right lobes; scale with breathing cycle & FVC) */}
          <g
            {...partAttrs("lungs")}
            transform={`translate(212, 252) scale(1, ${lungScaleY.toFixed(4)}) translate(-212, -252)`}
          >
            {/* Right lung (viewer left) */}
            <path
              d="M 200 242 C 170 236, 142 256, 138 292 C 136 314, 146 326, 166 324 C 184 322, 198 314, 202 302 Z"
              fill={pt.niv_met ? `url(#${uid}-lung-warn)` : `url(#${uid}-lung)`}
              fillOpacity={lungOp}
              stroke={pt.niv_met ? "#d92d20" : "#6f89a6"}
              strokeWidth={pt.niv_met ? 1.5 : 1.15}
            />
            {/* Left lung (viewer right) */}
            <path
              d="M 224 242 C 254 236, 286 256, 290 292 C 292 314, 282 326, 260 324 C 242 322, 228 314, 224 302 Z"
              fill={pt.niv_met ? `url(#${uid}-lung-warn)` : `url(#${uid}-lung)`}
              fillOpacity={lungOp}
              stroke={pt.niv_met ? "#d92d20" : "#6f89a6"}
              strokeWidth={pt.niv_met ? 1.5 : 1.15}
            />
            {/* Bronchial branching */}
            <path
              d="M 212 248 L 184 268 M 184 268 L 166 266 M 184 268 L 172 288 M 212 248 L 242 268 M 242 268 L 260 264 M 242 268 L 254 290"
              fill="none"
              stroke={pt.niv_met ? "#b84a40" : "#5d7894"}
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </g>

          {/* 10. Diaphragm dome (excursion & thickness scale with respiratory strength) */}
          <g {...partAttrs("diaphragm")}>
            <path
              d={`M 134 ${diaphY + 12} C 166 ${diaphY - 14}, 258 ${diaphY - 14}, 294 ${diaphY + 12} L 294 ${diaphY + 12 + diaphThick} C 258 ${diaphY - 14 + diaphThick}, 166 ${diaphY - 14 + diaphThick}, 134 ${diaphY + 12 + diaphThick} Z`}
              fill={pt.niv_met ? "#d92d20" : `url(#${uid}-muscle)`}
              fillOpacity={lerp(0.5, 0.94, rStr)}
              stroke={pt.niv_met ? "#9e1c13" : "#7a3b2e"}
              strokeWidth="1.2"
            />
          </g>

          {/* Leader lines & crisp anatomical labels (every line ends on a dot) */}
          <g className="anat-labels" fontFamily="Inter, system-ui, sans-serif" fontSize="11.5">
            {/* Bulbar group */}
            <circle cx="176" cy="126" r="2.8" fill="#1a1a1a" />
            <line x1="176" y1="126" x2="364" y2="74" stroke="#a3a098" strokeWidth="1" />
            <text x="370" y="78" fill="#1a1a1a" fontWeight="500">
              Tongue &amp; pharynx
            </text>
            <text x="370" y="93" fill="#737373" fontSize="10.5" className="how-mono">
              q3 swallowing {pt.q3_swallowing.toFixed(1)}/4 · wt {pt.weight_loss_pct > 0 ? `−${pt.weight_loss_pct}%` : "0%"}
            </text>

            {/* Oesophagus / nutrition threshold */}
            <circle cx="238" cy="170" r="3" fill={pt.nutrition_met ? "#2a6fbf" : "#1a1a1a"} />
            <line
              x1="238"
              y1="170"
              x2="364"
              y2="146"
              stroke={pt.nutrition_met ? "#2a6fbf" : "#a3a098"}
              strokeWidth={pt.nutrition_met ? 1.4 : 1}
            />
            <text x="370" y="144" fill={pt.nutrition_met ? "#2a6fbf" : "#1a1a1a"} fontWeight="600">
              {pt.nutrition_met ? `Nutrition proxy met (mo ${traj.nutrition_month})` : "Oesophagus / nutrition pathway"}
            </text>
            <text x="370" y="159" fill="#737373" fontSize="10.5" className="how-mono">
              {pt.nutrition_met
                ? "q3 <= 2 or weight loss >= 10% (T6, EAN 2024)"
                : "Gastrostomy window not yet crossed"}
            </text>

            {/* Lungs / FVC */}
            <circle cx="268" cy="276" r="2.8" fill="#1a1a1a" />
            <line x1="268" y1="276" x2="364" y2="246" stroke="#a3a098" strokeWidth="1" />
            <text x="370" y="244" fill="#1a1a1a" fontWeight="500">
              Lungs &amp; airway
            </text>
            <text x="370" y="259" fill="#737373" fontSize="10.5" className="how-mono">
              FVC {pt.fvc_pct_pred.toFixed(0)}% pred · q10 dyspnea {pt.q10_dyspnea.toFixed(1)}/4
            </text>

            {/* Diaphragm / NIV threshold */}
            <circle cx="256" cy={diaphY + 2} r="3" fill={pt.niv_met ? "#d92d20" : "#1a1a1a"} />
            <line
              x1="256"
              y1={diaphY + 2}
              x2="364"
              y2="322"
              stroke={pt.niv_met ? "#d92d20" : "#a3a098"}
              strokeWidth={pt.niv_met ? 1.4 : 1}
            />
            <text x="370" y="320" fill={pt.niv_met ? "#d92d20" : "#1a1a1a"} fontWeight="600">
              {pt.niv_met ? `NIV proxy met (mo ${traj.niv_month})` : "Diaphragm / breathing drive"}
            </text>
            <text x="370" y="335" fill="#737373" fontSize="10.5" className="how-mono">
              {pt.niv_met
                ? "FVC < 50% or q11/q12 <= 3 (T6, AAN 2009)"
                : `q11 orthopnea ${pt.q11_orthopnea.toFixed(1)}/4 · NIV threshold not yet crossed`}
            </text>
          </g>
        </svg>

        <div className="anat-inspect" aria-live="polite">
          {inspected ? (
            <>
              <strong>{inspected.name}</strong> — {inspected.role}{" "}
              <span className="how-mono muted">({inspected.measure})</span>
            </>
          ) : (
            <span className="muted">
              Hover or tab to any structure (tongue, pharynx, larynx, oesophagus, trachea, lungs, diaphragm) to inspect
              its role. Drag the slider to scrub 0–24 months.
            </span>
          )}
        </div>
      </div>

      {/* Live readout strip driven by the exact same model point */}
      <div className="how-strip anat-readout" role="list" aria-label="Model readout at selected month">
        <div className="how-cell" role="listitem">
          <span className="how-k">Swallowing (q3)</span>
          <span className={`how-v how-mono${pt.nutrition_met ? " how-nut" : ""}`}>{pt.q3_swallowing.toFixed(1)} / 4</span>
        </div>
        <div className="how-cell" role="listitem">
          <span className="how-k">Weight loss</span>
          <span className={`how-v how-mono${pt.weight_loss_pct >= 10 ? " how-nut" : ""}`}>
            {pt.weight_loss_pct.toFixed(1)}%
          </span>
        </div>
        <div className="how-cell" role="listitem">
          <span className="how-k">FVC % predicted</span>
          <span className={`how-v how-mono${pt.niv_met ? " how-niv" : ""}`}>{pt.fvc_pct_pred.toFixed(0)}%</span>
        </div>
        <div className="how-cell" role="listitem">
          <span className="how-k">Order ({onset})</span>
          <span className="how-v how-mono">{firstLabel}</span>
        </div>
      </div>

      <figcaption className="how-fig-foot">
        <span>
          <strong>Sources:</strong> Synthetic trajectory from <code>core/synth.py</code> (typical patient). Thresholds:
          10% weight loss &amp; FVC &lt; 50% (EAN 2024, AAN 2009); ALSFRS-R item cut-offs assumed (T6). Real PRO-ACT
          nutrition median: 210 d bulbar vs 552 d spinal (T78).
        </span>
        <span className="muted">Educational anatomical schematic — not medical advice.</span>
      </figcaption>
    </figure>
  );
}
