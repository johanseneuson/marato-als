// Synthetic check of the feature maths: normal vs slow/stiff/jerky nodding. SYNTHETIC, not people.
import { contractFeatures } from "./features.mjs";
function rnd(seed){let s=seed;return()=>((s=(s*1664525+1013904223)%4294967296)/4294967296);}
function make({amp,freq,noise,off,tremor,hold},seed){
  const r=rnd(seed), fs=30, nod=[], hd=[];
  for(let i=0;i<15*fs;i++){const t=i/fs; const p=amp*Math.sin(2*Math.PI*freq*t)+tremor*Math.sin(2*Math.PI*7*t)+noise*(r()-.5);
    nod.push({t,pitch:p,yaw:off*p*(r()-.3),roll:off*0.5*p*(r()-.5)});}
  for(let i=0;i<20*fs;i++){const t=35+i/fs; const drop= t-35>hold? 2*(t-35-hold):0; hd.push({t,pitch:drop+noise*(r()-.5),yaw:0,roll:0});}
  return {nod,hold:hd};
}
const groups={normal:{amp:35,freq:0.8,noise:1,off:0.1,tremor:0,hold:20},"slow/stiff":{amp:18,freq:0.4,noise:1,off:0.3,tremor:1.5,hold:9}};
for(const [g,p] of Object.entries(groups)){
  const rows=[1,2,3,4,5].map(s=>contractFeatures(make(p,s)));
  const avg=k=>(rows.reduce((a,r)=>a+r[k],0)/rows.length).toFixed(2);
  console.log(g, JSON.stringify({neck_peak_vel_dps:avg("neck_peak_vel_dps"),neck_smoothness:avg("neck_smoothness"),neck_offplane_ratio:avg("neck_offplane_ratio"),hold_s:avg("hold_s")}));
}
