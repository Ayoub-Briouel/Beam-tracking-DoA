import {evaluateDownlinks, liveMetrics, newLivePhone} from './live.mjs';

export const strategies = ['MRT','ZF','RZF'];
export const hz = 10, steps = 200;

export function crossing(method, multipath, geometry, estimate) {
  const stats = strategies.map(strategy => ({
    strategy, error:0, sinr:0, down:0, fallback:0, starts:[null,null], durations:[], previous:[]
  }));
  const csv = ['time_s,estimator,channel,strategy,phone,x_m,z_m,reference_deg,estimate_deg,sinr_db,connected,rzf_fallback'];
  let index = 0;
  function next() {
    if (index >= steps) return null;
    const time = index++ / hz;
    const phones = [newLivePhone([])];
    phones.push(newLivePhone(phones));
    phones.forEach((p,i) => {
      p.local = [(i ? -1 : 1)*(time-10)*8,1.5,i ? 170 : 140];
      p.metrics = liveMetrics(p,geometry.tx[2]);
      p.predictions = estimate(p.metrics,multipath);
    });
    const frames = {};
    for (const s of stats) {
      const pair = phones.map((p,i) => ({...p,metrics:{...p.metrics},wasConnected:s.previous[i]}));
      evaluateDownlinks(pair,method,multipath,geometry,s.strategy);
      frames[s.strategy] = pair;
      pair.forEach((p,i) => {
        const m = p.metrics;
        s.previous[i] = m.connected;
        s.error += Math.abs(m.steering-p.predictions[method]);
        s.sinr += m.sinr;
        s.fallback += Number(m.fallback);
        if (!m.connected) {
          s.down++;
          s.starts[i] ??= index;
        } else if (s.starts[i] !== null) {
          s.durations.push((index-s.starts[i])/hz);
          s.starts[i] = null;
        }
        csv.push([time,method,multipath?'multipath':'direct',s.strategy,p.id,p.local[0],p.local[2],
          m.steering,p.predictions[method],m.sinr,Number(m.connected),Number(m.fallback)].join(','));
      });
    }
    const n = index*2;
    return {frames,index,results:stats.map(s => ({
      strategy:s.strategy, mae:s.error/n, sinr:s.sinr/n, outage:100*s.down/n,
      recovery:s.durations.length ? s.durations.reduce((a,b)=>a+b,0)/s.durations.length : null,
      open:s.starts.filter(x=>x!==null).length, fallback:s.fallback
    }))};
  }
  return {next,csv};
}
