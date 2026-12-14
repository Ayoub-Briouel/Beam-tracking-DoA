import { steering, precoder, gain } from './precoding.mjs';
import { channelVector } from '../hybrid/estimate.mjs';

export const RADIO = Object.freeze({
  powerDbm: 19, lossDb: 2, bandwidthHz: 20e6, noiseFigureDb: 7,
  exponent: 2.7, dropDb: 5, reconnectDb: 6,
});
const noiseDbm = -174 + 10 * Math.log10(RADIO.bandwidthHz) + RADIO.noiseFigureDb;
const radians = value => value * Math.PI / 180;
const panelLoss = bearing => Math.min(30, 12 * (bearing / 120) ** 2);
const lossAtMeter = ghz => 20 * Math.log10(4 * Math.PI * ghz * 1e9 / 299792458);
export const COVERAGE = Object.freeze({ halfAngle: 65, maxPhones: 4 });

// Per-user downlink budget with fixed total power across the four elements.
// Use the same complex channel as the estimators so reflected fields add coherently.
function receivedPower(metrics, weights, multipath, geometry) {
  const channel = channelVector(metrics, multipath, geometry.spacing_wavelengths);
  const gainDb = 10 * Math.log10(Math.max(1e-12, gain(weights, channel)));
  const pathLoss = lossAtMeter(geometry.frequency_ghz) +
    10 * RADIO.exponent * Math.log10(Math.max(1, metrics.distance));
  return RADIO.powerDbm + gainDb - pathLoss - RADIO.lossDb - panelLoss(metrics.bearing);
}

const milliwatts = dbm => 10 ** (dbm / 10);

// Schedule all noise-limited viable streams together. A failed decoder still
// sees co-channel transmissions until the streams separate or leave coverage.
export function evaluateDownlinks(phones, method, multipath, geometry, strategy = 'MRT') {
  // Use the same MRT probe for admission across all policies.
  const spacing = geometry.spacing_wavelengths;
  for (const phone of phones) {
    const m = phone.metrics;
    m.weights = steering(phone.predictions[method], spacing);
    m.fallback = false;
    m.powerDbm = receivedPower(m, m.weights, multipath, geometry);
    m.snr = m.powerDbm - noiseDbm;
    m.transmitting = m.inSector && m.snr >= RADIO.dropDb;
  }
  const active = phones.filter(p => p.metrics.transmitting).map(p => p.metrics);
  if (strategy !== 'MRT' && active.length > 1) {
    const columns = active.map(m => m.weights);
    // Unit steering columns, equal per-stream power, inverse probe SNR loading.
    const loading = active.map(m => 10 ** (-m.snr / 10));
    let beams = strategy === 'ZF' && precoder(columns, active.map(() => 0));
    const fallback = strategy === 'ZF' && !beams;
    if (!beams) beams = precoder(columns, loading);
    active.forEach((m,i) => {
      m.weights = beams[i];
      m.fallback = fallback;
      m.powerDbm = receivedPower(m, m.weights, multipath, geometry);
      m.snr = m.powerDbm - noiseDbm;
    });
  }
  for (const phone of phones) {
    const m = phone.metrics;
    m.retained = gain(m.weights, channelVector(m, false, spacing)) / 4;
    let total = 0;
    m.strongest = null;
    for (const other of phones) {
      if (phone === other || !other.metrics.transmitting) continue;
      // Evaluate the other user's weights through this receiver's channel.
      const power = receivedPower(m, other.metrics.weights, multipath, geometry);
      total += milliwatts(power);
      if (!m.strongest || power > m.strongest.power) {
        m.strongest = { name: other.name, power };
      }
    }
    m.interference = total ? 10 * Math.log10(total) : null;
    m.sinr = m.snr - 10 * Math.log10(1 + total / milliwatts(noiseDbm));
    m.threshold = phone.wasConnected === false ? RADIO.reconnectDb : RADIO.dropDb;
    m.connected = m.transmitting && m.sinr >= m.threshold;
    m.blocked = !m.connected && m.snr >= m.threshold && m.inSector;
  }
}

export function liveMetrics(phone, antennaHeight) {
  const [x, height, z] = phone.local;
  const horizontal = Math.hypot(x, z);
  const vertical = height - antennaHeight;
  const distance = Math.hypot(horizontal, vertical);
  const bearing = Math.atan2(x, z) * 180 / Math.PI;
  const inSector = Math.abs(bearing) <= COVERAGE.halfAngle;
  return {
    inSector, horizontal, distance,
    bearing,
    steering: Math.asin(x / distance) * 180 / Math.PI,
    elevation: Math.atan2(vertical, horizontal) * 180 / Math.PI,

  };
}

export function newLivePhone(phones) {
  const id = [1, 2, 3, 4].find(candidate => !phones.some(phone => phone.id === candidate));
  if (!id) return null;
  const positions = [[-90, 1.5, 240], [75, 1.5, 170], [-140, 1.5, 180], [105, 1.5, 110]];
  return { id, name: `Phone ${id}`, local: [...positions[id - 1]] };
}

export function sectorPoints(geometry) {
  const points = [[0, 0]];
  for (let angle = -COVERAGE.halfAngle; angle <= COVERAGE.halfAngle; angle++) {
    // Ideal direct-path contour at the drop threshold, shown only as a guide.
    const budget = RADIO.powerDbm + 10 * Math.log10(geometry.array_elements) - RADIO.lossDb
      - panelLoss(angle) - noiseDbm - RADIO.dropDb - lossAtMeter(geometry.frequency_ghz);
    const distance = 10 ** (budget / (10 * RADIO.exponent));
    const radius = Math.sqrt(Math.max(0, distance ** 2 - (geometry.tx[2] - 1.5) ** 2));
    points.push([radius * Math.sin(radians(angle)), radius * Math.cos(radians(angle))]);
  }
  return [...points, [0, 0]];
}
