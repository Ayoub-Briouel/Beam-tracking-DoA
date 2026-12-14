import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {crossing,steps} from '../src/beamforming/trial.mjs';
import {precoder, steering, gain} from '../src/beamforming/precoding.mjs';
import {createEstimator,channelVector} from '../src/hybrid/estimate.mjs';
const read = name => readFileSync(new URL(name,import.meta.url));
const g = JSON.parse(read('../demo/data/geometry.json'));
const d = g.spacing_wavelengths;
const estimate = createEstimator(JSON.parse(read('../models/deepmimo/model.json')),new Float32Array(Uint8Array.from(read('../models/deepmimo/weights.bin')).buffer),d);
const angles = [-30,-10,10,30];
const vectors = angles.map(a=>steering(a,d));
assert.equal(precoder([vectors[0],vectors[0]],[0,0]),null);
precoder(vectors,[0,0,0,0]).forEach((w,i)=>{
  assert.ok(Math.abs(Math.hypot(...w)-1)<1e-9);
  angles.forEach((a,j)=>{
    if(i!==j) assert.ok(gain(w,channelVector({steering:a,distance:100,bearing:a},false,d))<1e-12);
  });
});
console.log('method,channel,policy,mae_deg,mean_sinr_db,outage_pct,recovery_s,open_outages,fallback_samples');
for(const method of ['music','fc','hybrid']) for(const mp of [false,true]){
  const trial=crossing(method,mp,g,estimate);
  let frame;
  for(let i=0;i<steps;i++){
    frame=trial.next();
    for(const pair of Object.values(frame.frames)) for(const p of pair){
      assert.ok(Number.isFinite(p.metrics.sinr));
      assert.ok(Math.abs(Math.hypot(...p.metrics.weights)-1)<1e-8);
    }
    if(i===100 && !mp && method==='music') assert.ok(frame.frames.ZF.every(p=>p.metrics.fallback));
  }
  assert.equal(trial.csv.length,steps*6+1);
  assert.equal(trial.next(),null);
  for(const r of frame.results){
    assert.equal(r.mae,frame.results[0].mae);
    console.log([method,mp?'multipath':'direct',r.strategy,r.mae.toFixed(3),r.sinr.toFixed(2),r.outage.toFixed(2),r.recovery?.toFixed(3),r.open,r.fallback].join(','));
  }
}
