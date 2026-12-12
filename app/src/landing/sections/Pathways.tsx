import { useT } from "../../i18n";
import Accordion, { type AccItem } from "../motion/Accordion";
import { useS } from "../strings";

export default function Pathways() {
  const s = useS();
  const t = useT();
  const link = (href: string, text: string) => <a className="lp-link" href={href}>{text}</a>;
  const synth = <span className="lp-synth lp-synth-inline">{s("synthetic")}</span>;
  const items: AccItem[] = [
    { id: "nut", title: s("pathNutrition"), short: s("pathNutritionShort"),
      body: <><p>{s("pathNutritionBody")}</p>{link("/", s("openDashboard"))}</> },
    { id: "niv", title: s("pathBreathing"), short: s("pathBreathingShort"),
      body: <><p>{s("pathBreathingBody")}</p>{link("/", s("openDashboard"))}</> },
    { id: "neck", title: s("pathNeck"), short: s("pathNeckShort"),
      body: <><p>{s("pathNeckBody")}</p>{link("/necksense/", s("tryNeck"))}</> },
    { id: "passive", title: s("pathPassive"), short: s("pathPassiveShort"), tag: synth,
      body: <><p>{s("pathPassiveBody")}</p>{link("/", s("openDashboard"))}</> },
    { id: "voice", title: s("pathVoice"), short: s("pathVoiceShort"),
      body: <><p>{t("voiceFinding")}</p><p className="lp-note">{t("voiceNote")}</p>{link("/", s("openDashboard"))}</> },
  ];
  return (
    <section className="lp-sec lp-pathways" aria-labelledby="pathways-h">
      <div className="lp-wrap lp-grid">
        <h2 id="pathways-h" className="lp-h2 lp-col-head">{s("pathwaysH")}</h2>
        <div className="lp-col-body"><Accordion items={items} initial="nut" /></div>
      </div>
    </section>
  );
}
