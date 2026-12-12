# Design brief: unslop everything

Every page (dashboard, NeckSense, explainer, README/Devpost text) follows this. Goal: it should look like a tool a
neurology unit at Bellvitge would actually use, and read like a careful paper, not like an AI demo.

## What "slop" means here (remove on sight)
- Decoration that carries no information: gradients, glows, glassmorphism, blurred blobs, drop shadows on everything,
  emoji, sparkles, pill badges on every noun, icons next to every heading, animated counters.
- Generic dashboard grammar: a grid of identical cards, 4 KPI tiles at the top, uppercase grey section labels on every box,
  "insights" panels. Each screen has **one** main thing; the rest is supporting.
- Marketing copy: "AI-powered", "seamless", "revolutionize", "empower", "unlock", "cutting-edge", "leveraging",
  "comprehensive", "robust", exclamation marks, rhetorical questions, three-adjective lists, em-dash chains.
- Numbers without provenance. Every number on screen comes from the API, a results file or a cited source, and you can
  hover or tap it to see where it came from and on what data (real PRO-ACT vs synthetic).
- Motion for its own sake. Things move only to show change: a forecast moving after a visit, a threshold being crossed.

## Visual system (aligned with Sindri — `2chaynz/Junction-2K26`; tokens live in `app/src/styles.css`)
- Clean drafting-sheet grammar, not heavy app chrome: primary surface `#ffffff`, canvas `#f6f6f5`, hairlines `#e5e5e5`
  (`--line-strong: #cfcfcf`), ink `#1a1a1a`, dim `#737373`.
- Sharp semantic accents, used sparingly: nutrition / swallowing `#2a6fbf` (blue), breathing / NIV `#d92d20` (red-orange),
  ok `#1a7f37`, synthetic data `#8a6d00` on `#fbf3d4`. Nothing else is coloured.
- Shell & navigation (like Sindri `shell.css`): 2-row top bar — Row 1: wordmark + context/breadcrumb (`48px`), Row 2:
  horizontal tabs (`38px`) with a `2px` bottom indicator on the active tab. No heavy sidebar chrome or pill nav buttons.
- High-density structure without card clutter: hairline-divided tables, key-value metadata strips (`10px` uppercase mono
  keys + crisp values), numbered `01–04` criteria grids, and side-by-side comparison columns (`two`).
- Type: `Inter` for UI, `JetBrains Mono` for numbers, indices, codes, and metadata keys, `Source Serif 4` for `/how`
  explainer prose and figure titles. Scale 12 / 14 / 16 / 20 / 28 / 40. Tabular figures for all numbers. Sentence case
  for headings and labels (only `10px` mono metadata keys use uppercase tracking).
- Spacing on a 4 px grid; generous whitespace; max text width 68ch. Radius `4px` (`--r: 4px`, not 14). Borders `1px`
  hairlines, no shadows except a single subtle one (`0 3px 12px #0002`) on floating menus.
- Charts: thin lines (1.5 px), direct labels at line ends instead of legends where possible, light grid, uncertainty as a
  soft band, thresholds as dashed lines with a text label. Axis text 11 px muted.
- Figures (explainer): framed card with "Fig. N" + title in serif, one-line hint ("drag the slider to move through 24
  months"), a live readout, and a source line under it. Same small model drives the drawing and the numbers.
- Must look right at 1440 px and 390 px wide. Check zoomed in at 200%. Keyboard reachable, visible focus, contrast AA.

## Copy rules
- Plain, short, specific, calm. Say what it is and what it isn't ("research prototype, not a medical device").
- Clinician view: clinical vocabulary (ALSFRS-R, FVC % predicted, NIV, PEG/RIG). Family view: no jargon, no fear words.
- Uncertainty in words and numbers: "likely within 2 to 5 months (80% range)".
- Label synthetic data every time it appears, in the same place and style.

## The explainer page (`/how`)
A single scrolling page that explains the whole project, structured like Sindri's `HowItWorks.tsx` (crisp lede, interactive
flow, side-by-side comparison, `01–04` criteria grid) and built using the **`wheresryan22/anatomy`** and **`Garinmckayl/anima`**
skills and isometric SVG kits (`kit/iso-kit.ts`, `kit/iso.css`, `kit/react/draw.tsx`, `kit/blob.mjs`, `kit/branch.mjs`,
four-tone shading, painter's order, framed `Fig. N` cards with live readouts and cited sources). Sections:
1. **The problem**: an anatomical figure (head, neck, chest; tongue, pharynx, oesophagus, diaphragm, lungs) where
   swallowing and breathing weaken over months; a time slider; bulbar vs spinal onset toggle. Driven by the synthetic
   cohort's decline model; thresholds light up when crossed. Cite the clinical thresholds (memory/LITERATURE.md).
2. **The question**: which comes first and when, and why timing matters (EAN 2024; cite).
3. **The data**: PRO-ACT cohort numbers from results files; what's real vs inferred (proxy outcomes).
4. **The model**: animated system diagram: visit → features → two landmark survival models → curves → which-first →
   act-before date → summaries. Hover a node to trace its inputs and outputs; step-through mode.
5. **Updating every visit**: a small replay showing the forecast tightening as visits arrive (reuse API).
6. **The sensor**: NeckSense head-motion features (webcam/AirPods) and the passive-monitoring idea, clearly marked as
   prototype + synthetic.
7. **Does it work?**: dynamic vs first-visit performance, calibration, subgroups, from `/api/model` / results files.
8. **Limits**: proxy outcomes, trial population, no patient sensor data, not a medical device.
9. **How we built it**: 5 people, many agents, tickets and the board (numbers from GitHub at build time).

## Recommended agent skills (install on demand)
When working on `design/unslop` or `/how` tickets, agents can install or reference these skills (no need to pre-install globally):
- **UI craft & audit:** `npx impeccable install` (`pbakaus/impeccable`), `npx skills add Nutlope/hallmark` (URL design DNA + audit), `npx skills add Leonxlnx/taste-skill`
- **Copy de-slop:** `npx skills add blader/humanizer` (or `hardikpandya/stop-slop`)
- **`/how` interactive isometric figures:** `npx skills add wheresryan22/anatomy` (systems/machines), `npx skills add Garinmckayl/anima` (sourced biology/anatomy; kits in `kit/iso-kit.ts`, `kit/iso.css`, `kit/react/draw.tsx`, `kit/blob.mjs`, `kit/branch.mjs`)
