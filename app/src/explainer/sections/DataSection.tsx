export default function DataSection() {
  return (
    <section id="data" className="how-sec">
      <div className="how-sec-k">03 · The data</div>
      <h2>Real PRO-ACT records, explicit proxy outcomes</h2>
      <p className="how-prose">
        All model training and validation runs on the Pooled Resource Open-Access ALS Clinical Trials database
        (PRO-ACT):{" "}
        <strong title="Source: paper/results/T5.md (real PRO-ACT)">9,751 patients</strong> and{" "}
        <strong title="Source: paper/results/T5.md (real PRO-ACT)">84,890 visits</strong>, split 80/20 by patient
        (7,801 train / 1,950 held-out test, T78). Demo patients shown in the dashboard are{" "}
        <span className="synthetic-tag">Synthetic data</span> so no real trial record is exposed in the browser.
      </p>

      <div className="how-strip" role="list" aria-label="PRO-ACT cohort summary">
        <div className="how-cell" role="listitem" title="Source: paper/results/T5.md">
          <span className="how-k">Patients</span>
          <span className="how-v how-mono">9,751</span>
        </div>
        <div className="how-cell" role="listitem" title="Source: paper/results/T5.md">
          <span className="how-k">Visits</span>
          <span className="how-v how-mono">84,890</span>
        </div>
        <div className="how-cell" role="listitem" title="Source: paper/results/T78.md">
          <span className="how-k">Held-out test</span>
          <span className="how-v how-mono">1,950 pts</span>
        </div>
        <div className="how-cell" role="listitem" title="Source: paper/results/T78.md">
          <span className="how-k">Nutrition median (bulbar vs spinal)</span>
          <span className="how-v how-mono">210 vs 552 d</span>
        </div>
      </div>

      <h3>What is real vs inferred</h3>
      <p className="how-prose">
        PRO-ACT does not record exact gastrostomy or NIV start dates. We define transparent clinical proxies from
        routine visit fields, grounded where possible in published thresholds and tested across 7 alternative
        definitions (T77):
      </p>

      <table className="how-table">
        <thead>
          <tr>
            <th>Outcome proxy</th>
            <th>First visit meeting</th>
            <th>Basis &amp; check</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <span className="how-dot how-dot-nut" />
              Nutrition (gastrostomy window)
            </td>
            <td className="how-mono">weight loss ≥ 10% OR q3_swallowing ≤ 2</td>
            <td>
              10% weight loss supported by EAN 2024 / AAN 2009; item cut-off assumed (T6). Checked against PRO-ACT&apos;s
              real tube questionnaire marker (Q5b, 1,431 patients): proxy fired at or before the tube visit in{" "}
              <strong title="Source: paper/results/T169.md">94%</strong> (median 98 d earlier), though specificity is
              low (28% of proxy-positive patients had a tube recorded, T169).
            </td>
          </tr>
          <tr>
            <td>
              <span className="how-dot how-dot-niv" />
              Respiratory (NIV criteria)
            </td>
            <td className="how-mono">FVC &lt; 50% pred OR q11 ≤ 3 OR q12 ≤ 3</td>
            <td>
              FVC &lt; 50% predicted supported by guidelines (AAN 2009 / EAN 2024); orthopnea (q11) and respiratory
              insufficiency (q12) cut-offs assumed (T6). FVC is recorded or derived on 49.7% of visits (T5).
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}
