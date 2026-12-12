// Voice task card (pa-ta-ka). The test itself runs on the NeckSense pages (/necksense/voice.html): it records in the
// browser and computes syllable rate with sensor/web/voice.mjs, a port of core/vocals.py that matches Python exactly
// (paper/results/T104.md). Nothing is sent to the server. This card shows the real-data context (VOC-ALS, T98).
// Check by hand: node app/src/voice/check.mjs  (synthetic click train at 6/s → 6.0 ± 0.2).
import ref from "../../../fixtures/voice_reference.json";
import { useT } from "../i18n";
import "./VoiceCard.css";

const VOICE_URL = ((import.meta.env.VITE_NECKSENSE_URL as string | undefined) ?? "/necksense/") + "voice.html";
const MAX = 4;

export default function VoiceCard() {
  const t = useT();
  return (
    <section className="card voice-card">
      <header className="voice-head">
        <div>
          <h2>{t("voiceTitle")}</h2>
          <p className="muted small">{t("voiceSub")}</p>
        </div>
        <a className="sensor-open" href={VOICE_URL} target="_blank" rel="noreferrer">{t("openVoice")}</a>
      </header>
      <p className="small">{t("voiceFinding")}</p>
      <div className="voice-ref" role="img" aria-label={t("voiceRefLabel")}>
        {ref.groups.map((g) => (
          <div className="voice-row" key={g.key}>
            <span className="voice-name">{t(`voiceGroup_${g.key}` as Parameters<typeof t>[0])} <em>n={g.n}</em></span>
            <span className="voice-track">
              <span className={`voice-iqr voice-${g.key}`} style={{ left: `${(g.q25 / MAX) * 100}%`, width: `${((g.q75 - g.q25) / MAX) * 100}%` }} />
              <span className="voice-median" style={{ left: `${(g.median / MAX) * 100}%` }} title={`${g.median.toFixed(2)}/s`} />
            </span>
            <span className="voice-val">{g.median.toFixed(1)}/s</span>
          </div>
        ))}
      </div>
      <p className="muted small">{t("voiceNote")}</p>
    </section>
  );
}
