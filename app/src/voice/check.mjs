// Hand check for the voice task: the browser algorithm (sensor/web/voice.mjs) on a synthetic click train.
// Run: node app/src/voice/check.mjs   (the full JS = Python comparison is node sensor/web/voice_check.mjs)
import { ddkFeatures, toneBursts } from "../../../sensor/web/voice.mjs";

const f = ddkFeatures(toneBursts(6.0, 30, 16000), 16000);
const ok = Math.abs(f.ddk_rate - 6.0) <= 0.2;
console.log(`${ok ? "ok" : "FAIL"}: 6.0/s click train → ${f.ddk_rate.toFixed(2)}/s, ${f.syllables} syllables`);
process.exit(ok ? 0 : 1);
