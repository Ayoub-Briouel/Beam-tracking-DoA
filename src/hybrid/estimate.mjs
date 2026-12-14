// Inference for the Colab normalized FC network and its residual tree ensemble.
const rad = Math.PI / 180;
const elements = [0, 1, 2, 3];

function dense(input, layer, relu) {
  const { weights, bias } = layer;
  const out = new Float32Array(bias.length);
  let offset = 0;
  for (let i = 0; i < out.length; i++) {
    let value = bias[i];
    for (let j = 0; j < input.length; j++) value += weights[offset++] * input[j];
    out[i] = relu ? Math.max(0, value) : 1 / (1 + Math.exp(-value));
  }
  return out;
}

function treeValue(nodes, features) {
  let index = 0;
  while (nodes[index][2] !== 0) {
    const [feature, threshold, left, right] = nodes[index];
    index = features[feature] <= threshold ? left : right;
  }
  return nodes[index][4];
}

// The principal eigenvector of hh* + noiseVariance I is h / ||h||.
// Coherent echoes of a single pilot are included in h before normalization.
export function channelVector(metrics, multipath, spacing) {
  const phase = 2 * Math.PI * spacing * Math.sin(metrics.steering * rad);
  const echoPhase = 2 * Math.PI * spacing * Math.sin((metrics.steering + 14) * rad);
  const delay = metrics.distance * 0.045 + metrics.bearing * 0.025;
  const echo = multipath ? 0.48 : 0;
  const real = elements.map(i => Math.cos(i * phase) + echo * Math.cos(i * echoPhase + delay));
  const imag = elements.map(i => Math.sin(i * phase) + echo * Math.sin(i * echoPhase + delay));
  return { real, imag };
}

function observation(metrics, multipath, spacing) {
  const { real, imag } = channelVector(metrics, multipath, spacing);
  const norm = Math.hypot(...real, ...imag);
  return { real: real.map(x => x / norm), imag: imag.map(x => x / norm) };
}

function covarianceInput({real, imag}, model) {
  // Population covariance is stationary over the eight FC windows.
  const packed = [];
  for (const i of elements) {
    for (const j of elements) {
      const value = i > j
        ? imag[i] * real[j] - real[i] * imag[j]
        : real[i] * real[j] + imag[i] * imag[j];
      packed.push(value - (i === j ? 0.25 : 0));
    }
  }
  const norm = Math.sqrt(8) * Math.hypot(...packed);
  return Float32Array.from(model.center, (mean, i) => (packed[i % 16] / norm - mean) / model.scale);
}

function project({real, imag}, phases) {
  const re = elements.map(i => real[i] * Math.cos(phases[i]) + imag[i] * Math.sin(phases[i]));
  const im = elements.map(i => imag[i] * Math.cos(phases[i]) - real[i] * Math.sin(phases[i]));
  const sumR = re.reduce((a,b) => a+b);
  const sumI = im.reduce((a,b) => a+b);
  return { re, im, score: (sumR ** 2 + sumI ** 2) / 4, rotation: Math.atan2(sumI, sumR) };
}

export function createEstimator(model, values, spacing) {
  let offset = 0;
  function take(size) {
    const result = values.subarray(offset, offset + size);
    offset += size;
    return result;
  }
  const layers = model.sizes.map((size, i) => {
    const inputs = i === 0 ? 128 : model.sizes[Math.min(i - 1, 3)];
    return { weights: take(inputs * size), bias: take(size) };
  });
  if (offset !== values.length) throw Error('Live network size mismatch');
  const scan = Array.from({length: 101}, (_, k) =>
    elements.map(i => 2 * Math.PI * spacing * i * Math.sin((k - 50) * rad)));
  return function estimate(metrics, multipath) {
    const signal = observation(metrics, multipath, spacing);
    // Single-source MUSIC: maximizing the signal projection minimizes noise projection.
    const scores = scan.map(phases => project(signal, phases).score);
    const k = scores.indexOf(Math.max(...scores));
    const music = k - 50;
    const peak = project(signal, scan[k]);
    const left = scores[k-1], right = scores[k+1];
    const offsetBin = k === 0 || k === 100 ? 0 :
      (right - left) / (2 * Math.max(2 * peak.score - left - right, 1e-10));
    const cos = Math.cos(peak.rotation), sin = Math.sin(peak.rotation);
    let x = covarianceInput(signal, model);
    for (let i = 0; i < 4; i++) x = dense(x, layers[i], true);
    const a = dense(x, layers[4], false)[0], b = dense(x, layers[5], false)[0];
    const fc = (a + b) * 74 - 74;
    const features = [music, offsetBin, 1 - peak.score,
      ...elements.map(i => peak.re[i] * cos + peak.im[i] * sin),
      ...elements.map(i => peak.im[i] * cos - peak.re[i] * sin),
      fc - music, (a - b) * 148];
    let correction = model.base;
    for (const tree of model.trees) correction += treeValue(tree, features);
    const hybrid = Math.max(-50, Math.min(50, music + model.alpha * correction));
    return { music, fc, hybrid };
  };
}
