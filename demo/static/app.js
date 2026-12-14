import { crossing, hz, steps } from '/src/beamforming/trial.mjs';
import { createEstimator } from '/src/hybrid/estimate.mjs';
import * as THREE from './vendor/three.module.js';
import { COVERAGE, evaluateDownlinks, liveMetrics, newLivePhone, sectorPoints } from '/src/beamforming/live.mjs';

let estimateLive;

const $ = (id) => document.getElementById(id);
const methodNames = { music: 'MUSIC', fc: 'Improved DeepAoANet', hybrid: 'Hybrid' };
const colors = { beam: 0x218c78, ground: 0xe7ece4, ink: 0x324c40, phone: 0x334d46 };
const state = { mode: 'experiment', phone: 98924, method: 'music', channel: 'multipath' };
let livePhones = [], savedExperimentPhone = 98924, savedLivePhone = 1;
let coverageGroup, drag = null, dragFrame = 0;
const liveBeams = new Map();
const phoneColors = [0x218c78, 0x4078ce, 0xaa60b9, 0xc78226];
const scale = 0.08;
const heightScale = scale * 4;
let data, renderer, scene, camera, beamGroup;
const phoneModels = new Map();
const selectable = [];
const radians = (angle) => angle * Math.PI / 180;
const number = (value, digits = 2) => value.toFixed(digits);
const angle = (value) => `${value > 0 ? '+' : ''}${number(value)}°`;

function arrayPower(target, steering) {
  const difference = Math.sin(radians(target)) - Math.sin(radians(steering));
  let real = 0, imaginary = 0;
  for (let index = 0; index < data.geometry.array_elements; index++) {
    const phase = 2 * Math.PI * data.geometry.spacing_wavelengths * index * difference;
    real += Math.cos(phase);
    imaginary += Math.sin(phase);
  }
  return Math.min(1, (real * real + imaginary * imaginary) / data.geometry.array_elements ** 2);
}

function mesh(geometry, color, position, parent = scene) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.1 });
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...position);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function line(points, color, dashed = false, parent = scene) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = dashed
    ? new THREE.LineDashedMaterial({ color, dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.7 })
    : new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 });
  const object = new THREE.Line(geometry, material);
  if (dashed) object.computeLineDistances();
  parent.add(object);
  return object;
}

function roundedBox(width, height, depth, radius) {
  const shape = new THREE.Shape();
  const x = -width / 2, y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true,
    bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 3, steps: 1, curveSegments: 8 });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

function strut(start, end, radius, color, parent = scene) {
  const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
  const object = mesh(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 10), color,
    a.clone().add(b).multiplyScalar(0.5).toArray(), parent);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  object.material.metalness = 0.7;
  object.material.roughness = 0.35;
  return object;
}

function makeAntenna(top) {
  const steel = 0x879296;
  mesh(roundedBox(2.3, 0.28, 2.3, 0.1), 0xb9bcb2, [0, 0.12, -0.4]);
  // Three tapered legs with cross bracing, mounted on a concrete footing.
  const corners = [[-0.55, 0.05], [0.55, 0.05], [0, -0.85]];
  for (const [cornerIndex, [x, z]] of corners.entries()) {
    strut([x, 0.2, z], [x * 0.35, top + 0.7, z * 0.35], 0.055, steel);
    for (let level = 0.7; level < top - 0.4; level += 1.15) {
      const shrink = 1 - 0.65 * level / (top + 0.7);
      const next = corners[(cornerIndex + 1) % corners.length];
      const upper = 1 - 0.65 * (level + 0.9) / (top + 0.7);
      strut([x * shrink, level, z * shrink], [next[0] * upper, level + 0.9, next[1] * upper], 0.021, steel);
    }
  }
  // Horizontal radome reflects the benchmark's horizontal linear array.
  mesh(roundedBox(2.0, 0.95, 0.31, 0.13), 0xf6f4eb, [0, top, 0]);
  mesh(roundedBox(1.82, 0.78, 0.025, 0.09), 0xe7e9df, [0, top, 0.18]);
  for (const x of [-0.67, 0.67]) {
    strut([x, top - 0.28, -0.17], [x * 0.25, top - 0.28, -0.4], 0.07, steel);
    for (const y of [-0.28, 0.28]) mesh(new THREE.SphereGeometry(0.035, 8, 6), steel, [x, top + y, 0.21]);
  }
  for (let index = 0; index < 4; index++) {
    const x = (index - 1.5) * 0.39;
    mesh(new THREE.BoxGeometry(0.22, 0.018, 0.008), 0xb3c6bf, [x, top - 0.29, 0.205]);
    const cable = new THREE.CatmullRomCurve3([new THREE.Vector3(x, top - 0.45, -0.1),
      new THREE.Vector3(x, top - 0.8, -0.3), new THREE.Vector3(0.12 + index * 0.04, top - 1.0, -0.5),
      new THREE.Vector3(0.12 + index * 0.04, 1.0, -0.55)]);
    mesh(new THREE.TubeGeometry(cable, 24, 0.018, 6, false), 0x303b3a, [0, 0, 0]);
  }
  mesh(roundedBox(0.85, 1.10, 0.5, 0.05), 0xd9ddd6, [0.9, 0.7, -0.5]);
  for (let index = 0; index < 5; index++) mesh(new THREE.BoxGeometry(0.5, 0.018, 0.015), 0x88938c, [0.9, 0.85 + index * 0.08, -0.235]);
}

function makePhone(phone) {
  const group = new THREE.Group();
  group.position.set(phone.local[0] * scale, phone.local[1] * heightScale, phone.local[2] * scale);
  // Enlarged handset icon centered on the dataset receiver coordinate.
  group.rotation.y = 0.5;
  scene.add(group);
  const body = mesh(roundedBox(0.76, 1.40, 0.10, 0.11), 0x222e34, [0, 0.57, 0], group);
  body.material.metalness = 0.75;
  body.material.roughness = 0.25;
  const screen = mesh(roundedBox(0.65, 1.25, 0.008, 0.085), 0x133f50, [0, 0.57, 0.075], group);
  screen.material.emissive.set(0x165369);
  screen.material.emissiveIntensity = 0.5;
  screen.material.roughness = 0.12;
  mesh(roundedBox(0.18, 0.04, 0.01, 0.018), 0x111d24, [0, 1.13, 0.11], group);
  mesh(new THREE.BoxGeometry(0.22, 0.015, 0.01), 0xc4e7e5, [0, -0.005, 0.115], group);
  for (let index = 0; index < 3; index++) mesh(roundedBox(0.09, 0.09, 0.008, 0.02),
    [0x8bd6c6, 0xa9cbe2, 0xe9cca2][index], [(index - 1) * 0.16, 0.18, 0.115], group);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.40, 64), new THREE.MeshBasicMaterial({ color: colors.beam, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(group.position.x, 0.016, group.position.z);
  scene.add(ring);
  // A forgiving invisible grab area makes the small handset easy to drag.
  const grabArea = new THREE.Mesh(new THREE.SphereGeometry(0.58, 12, 8),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
  grabArea.position.y = 0.55;
  group.add(grabArea);
  group.traverse((object) => { if (object.isMesh) { object.userData.phoneId = phone.id; selectable.push(object); } });
  const label = document.createElement('button');
  label.className = 'phone-label';
  label.innerHTML = `<span class="connection-dot" aria-hidden="true"></span>${phone.name}`;
  label.setAttribute('aria-label', `Select ${phone.name}`);
  label.addEventListener('click', () => selectPhone(phone.id));
  label.addEventListener('keydown', (event) => {
    if (state.mode !== 'live') return;
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!delta) return;
    event.preventDefault();
    state.phone = phone.id;
    const step = event.shiftKey ? 25 : 5;
    stopCrossing();
    moveLivePhone(phone, phone.local[0] + delta[0] * step, phone.local[2] + delta[1] * step);
    update();
  });
  $('phone-labels').append(label);
  phoneModels.set(phone.id, { group, ring, body, label });
}

function initializeScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(colors.ground);
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.65;
  renderer.domElement.setAttribute('aria-label', '3D antenna, three phones, and transmit beam at known geometric elevation');
  $('scene').prepend(renderer.domElement);
  camera = new THREE.PerspectiveCamera(39, 1, 0.1, 200);
  camera.position.set(26, 23, 34);
  camera.lookAt(0, 2, 11);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x819078, 2.5));
  const sunlight = new THREE.DirectionalLight(0xffffff, 3);
  sunlight.position.set(-10, 25, 10);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunlight.shadow.camera, { left: -30, right: 30, top: 35, bottom: -30, far: 90 });
  sunlight.shadow.bias = -0.001;
  scene.add(sunlight);
  const floor = mesh(new THREE.PlaneGeometry(1000, 1000), colors.ground, [0, -0.02, 10]);
  floor.rotation.x = -Math.PI / 2;
  const grid = new THREE.GridHelper(50, 25, 0xcdd6c8, 0xd9e0d4);
  grid.position.set(0, 0, 10);
  grid.material.transparent = true;
  grid.material.opacity = 0.45;
  scene.add(grid);
  makeAntenna(data.geometry.tx[2] * heightScale);
  data.phones.forEach(makePhone);
  beamGroup = new THREE.Group();
  scene.add(beamGroup);
  makeCoverage();
  installDragging();
  new ResizeObserver(resize).observe($('scene'));
}

function resize() {
  if (!renderer) return;
  const width = $('scene').clientWidth, height = $('scene').clientHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  const target = new THREE.Vector3(0, 2, state.mode === 'live' ? 12 : 11);
  const distanceFactor = Math.max(1, 1.1 / camera.aspect);
  const offset = state.mode === 'live' ? new THREE.Vector3(0, 39, 29) : new THREE.Vector3(26, 21, 23);
  camera.position.copy(target).add(offset.multiplyScalar(distanceFactor));
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  renderScene();
  drawCharts();
}

function renderScene() {
  if (!renderer) return;
  renderer.render(scene, camera);
  const occupied = [];
  for (const { group, label } of phoneModels.values()) {
    const projected = group.position.clone().project(camera);
    const halfLabel = label.offsetWidth / 2 + 8;
    const screenX = (projected.x + 1) / 2 * $('scene').clientWidth;
    label.style.left = `${Math.max(halfLabel, Math.min($('scene').clientWidth - halfLabel, screenX))}px`;
    const x = parseFloat(label.style.left);
    const height = label.offsetHeight + 3;
    const bottom = $('scene').clientHeight - height;
    let top = Math.max(4, Math.min(bottom, (1 - projected.y) / 2 * $('scene').clientHeight + 9));
    if (state.mode === 'live') {
      const fits = y => y >= 0 && y <= bottom && occupied.every(box =>
        Math.abs(x - box.x) > halfLabel + box.halfLabel || y >= box.end || y + height <= box.top);
      for (let i = 1; !fits(top) && i <= occupied.length; i++) {
        if (fits(top + i * height)) { top += i * height; break; }
        if (fits(top - i * height)) { top -= i * height; break; }
      }
      occupied.push({ x, halfLabel, top, end: top + height });
    }
    label.style.top = top + 'px';
  }
}

function updateBeam(phone, result) {
  if (!beamGroup) return;
  for (const object of [...beamGroup.children]) {
    object.geometry.dispose();
    object.material.dispose();
    beamGroup.remove(object);
  }
  const source = new THREE.Vector3(0, data.geometry.tx[2] * heightScale, 0);
  const target = phoneModels.get(phone.id).group.position.clone();
  line([source, target], 0x6a7262, true, beamGroup);
  const horizontal = Math.hypot(phone.local[0], phone.local[2]) * scale;
  const endpoint = (azimuth) => new THREE.Vector3(horizontal * Math.sin(radians(azimuth)),
    target.y, horizontal * Math.cos(radians(azimuth)));
  // Draw the main-lobe half-power sector at the known elevation. All endpoints
  // share receiver height, so the illustrated beam points down toward the phones.
  const elevation = radians(phone.elevation_deg);
  const center = result.azimuth_deg;
  let left = center, right = center;
  const slicePower = (azimuth) => arrayPower(Math.asin(Math.cos(elevation) * Math.sin(radians(azimuth))) * 180 / Math.PI,
    result.estimate_deg);
  while (left > -89 && slicePower(left) >= 0.5) left -= 0.25;
  while (right < 89 && slicePower(right) >= 0.5) right += 0.25;
  // Soft closed envelope: horizontal aperture follows the calculated half-power
  // sector. Vertical thickness is illustrative and tapers to receiver height.
  const segments = 48, rings = 24, vertices = [], indices = [], uvs = [];
  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings;
    for (let segment = 0; segment <= segments; segment++) {
      const phase = segment / segments * 2 * Math.PI;
      const azimuth = center + Math.cos(phase) * (Math.cos(phase) < 0 ? center - left : right - center);
      const point = source.clone().lerp(endpoint(azimuth), t);
      point.y += Math.sin(phase) * Math.sin(Math.PI * t) * 0.50;
      vertices.push(...point.toArray());
      uvs.push(t, segment / segments);
      if (ring < rings && segment < segments) {
        const a = ring * (segments + 1) + segment, b = a + segments + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { beamColor: { value: new THREE.Color(colors.beam) } },
    vertexShader: 'varying vec2 beamUV; void main(){beamUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'uniform vec3 beamColor; varying vec2 beamUV; void main(){float fade=sin(3.14159265*beamUV.x);float edge=0.5+0.5*abs(sin(6.2831853*beamUV.y));gl_FragColor=vec4(beamColor,0.18*pow(max(fade,0.0),0.45)*edge);}' });
  beamGroup.add(new THREE.Mesh(geometry, material));
  const axis = new THREE.LineCurve3(source, endpoint(center));
  const core = new THREE.Mesh(new THREE.TubeGeometry(axis, 1, 0.035, 8, false),
    new THREE.MeshBasicMaterial({ color: 0x087963, transparent: true, opacity: 0.95, depthWrite: false }));
  beamGroup.add(core);
  for (const [id, model] of phoneModels) {
    model.label.setAttribute('aria-pressed', String(id === phone.id));
    model.ring.material.opacity = id === phone.id ? 1 : 0.25;
    model.ring.material.transparent = true;
    model.body.material.color.set(id === phone.id ? 0x304e4b : 0x222e34);
  }
  renderScene();
}

function plot(canvas, points, target, estimate, limits, label) {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height) return;
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const margin = { left: 33, top: 13, right: 12, bottom: 27 };
  const x = (value) => margin.left + (value - limits[0]) / (limits[1] - limits[0]) * (width - margin.left - margin.right);
  const y = (value) => margin.top + (0 - Math.max(-50, value)) / 50 * (height - margin.top - margin.bottom);
  ctx.fillStyle = '#edf1e6';
  ctx.fillRect(x(target - 2.5), margin.top, x(target + 2.5) - x(target - 2.5), height - margin.top - margin.bottom);
  ctx.font = '10px Segoe UI, sans-serif'; ctx.lineWidth = 1;
  for (const value of [0, -20, -40]) {
    ctx.strokeStyle = '#e3e8df'; ctx.beginPath(); ctx.moveTo(margin.left, y(value)); ctx.lineTo(width - margin.right, y(value)); ctx.stroke();
    ctx.fillStyle = '#647262'; ctx.textAlign = 'right'; ctx.fillText(value, margin.left - 6, y(value) + 3);
  }
  for (const value of limits[1] === 55 ? [-50, -25, 0, 25, 50] : [-90, -45, 0, 45, 90]) {
    ctx.textAlign = 'center'; ctx.fillText(`${value}°`, x(value), height - 9);
  }
  ctx.strokeStyle = '#176c60'; ctx.lineWidth = 2; ctx.beginPath();
  points.forEach(([angleValue, power], index) => {
    if (index === 0) ctx.moveTo(x(angleValue), y(power)); else ctx.lineTo(x(angleValue), y(power));
  });
  ctx.stroke();
  for (const [value, color, dash] of [[target, '#59654e', [3, 3]], [estimate, '#b46a2e', [5, 3]]]) {
    ctx.strokeStyle = color; ctx.lineWidth = 1.4; ctx.setLineDash(dash); ctx.beginPath();
    ctx.moveTo(x(value), margin.top); ctx.lineTo(x(value), height - margin.bottom); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.textAlign = 'left'; ctx.fillStyle = '#b46a2e'; ctx.fillText(label, margin.left + 5, margin.top + 11);
  canvas.setAttribute('aria-label', `${label}. Reference ${angle(target)}, estimate ${angle(estimate)}. Angle in degrees, normalized power in dB.`);
}

function current() {
  const phone = data.phones.find((item) => item.id === state.phone);
  const channel = phone.channels[state.channel];
  return { phone, channel, result: channel.methods[state.method] };
}

function drawCharts() {
  if (!data || state.mode === 'live') return;
  const { channel, result } = current();
  plot($('spectrum'), channel.spectrum, channel.reference_deg, result.estimate_deg, [-55, 55],
    `${methodNames[state.method]} estimate`);
  plot($('pattern'), result.pattern, channel.reference_deg, result.estimate_deg, [-90, 90], 'Transmit array factor');
}

function update() {
  if (state.mode === 'live') { updateLive(); return; }
  const { phone, channel, result } = current();
  document.querySelectorAll('[data-method]').forEach(button => {
    const method = button.dataset.method;
    button.setAttribute('aria-pressed', String(method === state.method));
    button.querySelector('strong').textContent = angle(channel.methods[method].estimate_deg);
  });
  document.querySelectorAll('[data-channel]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.channel === state.channel)));
  document.querySelectorAll('[data-phone]').forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.phone) === state.phone)));
  $('receiver-id').textContent = `${phone.name.toUpperCase()} / RECEIVER ${phone.id}`;
  $('result-title').textContent = `${methodNames[state.method]} · ${state.channel === 'multipath' ? 'Multipath' : 'Direct only'}`;
  const estimates = ['direct only', 'multipath'].map(key => angle(phone.channels[key].methods[state.method].estimate_deg));
  $('comparison').textContent = `Reference ${angle(channel.reference_deg)}   ·   Direct ${estimates[0]}   →   With reflections ${estimates[1]}`;
  const selectedLabel = phoneModels.get(phone.id)?.label;
  if (selectedLabel) {
    phoneModels.forEach(({ label }) => label.querySelector('small')?.remove());
    const reading = document.createElement('small');
    reading.textContent = `${number(result.error_deg)}° error · ${number(result.loss_db)} dB gain loss`;
    selectedLabel.append(reading);
  }
  $('estimate').textContent = angle(result.estimate_deg);
  $('error').textContent = `${number(result.error_deg)}°`;
  $('loss').textContent = `${number(result.loss_db)} dB`;
  $('retained').textContent = `${number(result.retained_percent, 1)}%`;
  $('gain-fill').style.width = `${result.retained_percent}%`;
  $('gain-fill').style.backgroundColor = result.loss_db > 3 ? '#b46a2e' : '#176c60';
  $('interpretation').textContent = `${result.error_deg <= 2.5 ? 'Within' : 'Outside'} the 2.5° angle criterion. ${number(result.retained_percent, 1)}% of ideal directional gain reaches the reference bearing.`;
  $('reference-label').textContent = `Reference ${angle(channel.reference_deg)}`;
  $('distance').textContent = `${number(phone.distance_m, 1)} m link`;
  updateBeam(phone, result);
  drawCharts();
  $('status').textContent = 'Local data verified · offline ready';
}

function selectPhone(id) { state.phone = id; update(); }

function disposeGroup(group) {
  for (const object of [...group.children]) {
    object.traverse(child => { child.geometry?.dispose(); child.material?.dispose(); });
    group.remove(object);
  }
}

function rebuildPhones() {
  selectable.length = 0;
  for (const model of phoneModels.values()) {
    disposeGroup(model.group);
    scene.remove(model.group, model.ring);
    model.ring.geometry.dispose(); model.ring.material.dispose();
    model.label.remove();
  }
  phoneModels.clear();
  disposeGroup(beamGroup);
  liveBeams.clear();
  const phones = state.mode === 'live' ? livePhones : data.phones;
  phones.forEach(makePhone);
  rebuildPhoneButtons(phones);
}

function rebuildPhoneButtons(phones) {
  $('phone-controls').replaceChildren();
  for (const phone of phones) {
    const button = document.createElement('button');
    button.dataset.phone = phone.id;
    button.textContent = phone.name;
    button.addEventListener('click', () => selectPhone(phone.id));
    $('phone-controls').append(button);
  }
}

function makeCoverage() {
  coverageGroup = new THREE.Group();
  const points = sectorPoints(data.geometry).map(([x, z]) => new THREE.Vector3(x * scale, 0.025, z * scale));
  line(points, 0x6c9a8d, true, coverageGroup);
  const vertices = [];
  for (let i = 1; i < points.length - 1; i++) vertices.push(0, 0.01, 0, ...points[i].toArray(), ...points[i + 1].toArray());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  coverageGroup.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x6cb99a,
    opacity: 0.09, transparent: true, side: THREE.DoubleSide, depthWrite: false })));
  coverageGroup.visible = false;
  scene.add(coverageGroup);
}

function setMode(mode) {
  stopCrossing();
  endDrag();
  if (state.mode === 'experiment') savedExperimentPhone = state.phone;
  else savedLivePhone = state.phone;
  state.mode = mode;
  state.phone = mode === 'live' ? savedLivePhone : savedExperimentPhone;
  document.body.dataset.mode = mode;
  const live = mode === 'live';
  renderer?.domElement.setAttribute('aria-label', live
    ? 'Interactive coverage sector with draggable phones and a beam for every connected phone'
    : '3D antenna, three campus phones, and transmit beam at known geometric elevation');
  document.querySelectorAll('[data-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
  document.querySelectorAll('.chart-heading,#spectrum,.chart-note,details').forEach(element => { element.hidden = live; });
  document.querySelector('footer span').textContent = live ? 'Simulated pilots · local estimates' : 'Saved campus experiment + calculated transmit steering';
  $('comparison').hidden = live;
  $('run-tools').hidden = !live;
  $('live-tools').hidden = !live;
  $('live-explanation').hidden = !live;
  $('live-distance').hidden = !live;
  $('link-budget').hidden = !live;
  $('angle-label').textContent = live ? 'Steering angle' : 'Estimated angle';
  $('mode-description').textContent = live ? 'Simulated signals · local inference' : 'Saved campus predictions';
  $('scene-hint').textContent = live ? 'Drag two phones toward the same bearing · 1 MUSIC · 2 DeepAoANet · 3 Hybrid' : 'Switch estimators to compare beam directions for the same phone.';
  $('scene-note').textContent = live ? 'Service sector ±65° · scan ±50° · known elevation · heights ×4' : 'Actual receiver coordinates · heights ×4 and phones enlarged · elevation supplied by geometry';
  document.querySelector('.experiment').textContent = live ? '3.5 GHz / simulated array response' : '3.5 GHz / 4-element array / 0 dB SNR';
  document.querySelector('.scene-legend span:first-child').innerHTML = `<i class="beam-key"></i>${live ? 'Orange = link down' : 'Steered beam slice'}`;
  document.querySelector('.scene-legend span:nth-child(2)').innerHTML = `<i class="reference-key"></i>${live ? 'Ideal direct-path limit' : 'Reference direction'}`;
  document.querySelector('.result-heading').classList.remove('disconnected');
  if (scene && beamGroup) {
    coverageGroup.visible = live;
    rebuildPhones();
    resize();
  } else rebuildPhoneButtons(live ? livePhones : data.phones);
  update();
}

function moveLivePhone(phone, x, z) {
  phone.local[0] = Math.max(-420, Math.min(420, x));
  phone.local[2] = Math.max(-100, Math.min(450, z));
  const model = phoneModels.get(phone.id);
  if (model) {
    model.group.position.set(phone.local[0] * scale, phone.local[1] * heightScale, phone.local[2] * scale);
    model.ring.position.set(model.group.position.x, 0.016, model.group.position.z);
  }
}

let policy = 'MRT', trial = null, frame = null, timer = null;
function stopCrossing() {
  clearInterval(timer);
  timer = null;
  trial = frame = null;
  $('trial').hidden = $('pause').hidden = true;
  $('cross').textContent = 'Run crossing';
  $('clock').textContent = '2 phones / 20 s';
}

function displayFrame() {
  const pair = frame.frames[policy];
  pair.forEach((p,i) => {
    const phone = livePhones[i];
    moveLivePhone(phone,p.local[0],p.local[2]);
    phone.metrics = p.metrics;
    phone.predictions = p.predictions;
    phone.estimateKey = null;
    phone.wasConnected = p.wasConnected;
    phone.reacquired = false;
  });
  $('progress').value = frame.index;
  $('clock').textContent = (frame.index/hz).toFixed(1) + ' / 20 s';
  $('scores').innerHTML = frame.results.map(r =>
    `<tr class="${r.strategy===policy?'current':''}"><td>${r.strategy}</td><td>${r.mae.toFixed(2)}°</td><td>${r.sinr.toFixed(1)} dB</td><td>${r.outage.toFixed(1)}%</td><td>${r.recovery===null?'—':r.recovery.toFixed(2)+' s'}</td></tr>`
  ).join('');
  const zf = frame.results.find(r=>r.strategy==='ZF');
  $('trial-note').textContent = 'Mean angle error and SINR across both phones. Recovery averages completed outages. Open outages (MRT / ZF / RZF): ' +
    frame.results.map(r=>r.open).join(' / ') + '. ZF used RZF for ' + zf.fallback + ' of ' + frame.index*2 + ' phone samples.';
  updateLive();
}

function tick() {
  frame = trial.next();
  if (frame.index === steps) {
    clearInterval(timer);
    timer = null;
    $('pause').hidden = true;
    $('cross').textContent = 'Replay crossing';
  }
  displayFrame();
}

function bindCrossing() {
  for (const button of document.querySelectorAll('[data-policy]')) {
    button.onclick = () => {
      policy = button.dataset.policy;
      if (frame) displayFrame();
      else updateLive();
    };
  }
  $('cross').onclick = () => {
    endDrag();
    stopCrossing();
    livePhones = [newLivePhone([])];
    livePhones.push(newLivePhone(livePhones));
    state.phone = 1;
    if (scene && beamGroup) rebuildPhones(); else rebuildPhoneButtons(livePhones);
    trial = crossing(state.method,state.channel==='multipath',data.geometry,estimateLive);
    $('trial-title').textContent = methodNames[state.method] + ' · ' + state.channel;
    $('trial').hidden = $('pause').hidden = false;
    $('pause').textContent = 'Pause';
    $('cross').textContent = 'Restart';
    timer = setInterval(tick,1000/hz);
    tick();
  };
  $('pause').onclick = () => {
    if (timer) { clearInterval(timer); timer = null; }
    else timer = setInterval(tick,1000/hz);
    $('pause').textContent = timer ? 'Pause' : 'Resume';
  };
  $('download').onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([trial.csv.join('\n')],{type:'text/csv'}));
    link.download = 'crossing-' + state.method + '-' + state.channel + '.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  };
}

function updateLive() {
  const phone = livePhones.find(item => item.id === state.phone);
  document.querySelectorAll('[data-phone]').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.phone) === state.phone)));
  $('add-phone').disabled = livePhones.length >= COVERAGE.maxPhones;
  $('remove-phone').disabled = !phone;
  let connectedCount = 0;
  if (!frame) {
  for (const item of livePhones) {
    const metrics = liveMetrics(item, data.geometry.tx[2]);
    const key = [state.channel, ...item.local].join('/');
    if (key !== item.estimateKey) {
      item.predictions = estimateLive(metrics, state.channel === 'multipath');
      item.estimateKey = key;
    }
    item.metrics = metrics;
  }
  evaluateDownlinks(livePhones, state.method, state.channel === 'multipath', data.geometry, policy);
  }
  document.querySelectorAll('[data-policy]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.policy===policy)));
  const descriptions = { MRT:'Matched steering', ZF:'Zero forcing', RZF:'Regularized zero forcing (MMSE style)' };
  $('policy-info').textContent = (livePhones.some(p=>p.metrics.fallback) ? 'ZF singular - using RZF' : descriptions[policy]) +
    ' / Lines show target directions. Gain and SINR use the beam weights.';
  for (const item of livePhones) {
    const metrics = item.metrics;
    if (item.wasConnected === false && metrics.connected) item.reacquired = true;
    item.wasConnected = metrics.connected;
    connectedCount += Number(metrics.connected);
    const color = phoneColors[item.id - 1];
    const model = phoneModels.get(item.id);
    if (!model) continue;
    model.label.classList.toggle('disconnected', !metrics.connected);
    let reading = model.label.querySelector('small');
    if (!reading) {
      reading = document.createElement('small');
      model.label.append(reading);
    }
    const quality = metrics.inSector ? number(metrics.sinr, 1) + ' dB SINR' : 'Outside sector';
    reading.textContent = metrics.connected ? quality : 'Down · ' + quality;
    model.label.classList.toggle('interfered', metrics.blocked);
    model.label.style.setProperty('--phone-color', `#${color.toString(16).padStart(6, '0')}`);
    model.label.setAttribute('aria-pressed', String(item.id === state.phone));
    model.label.setAttribute('aria-label', `Select ${item.name}, ${metrics.connected ? 'connected' : 'disconnected'}`);
    model.ring.material.color.set(color);
    model.ring.scale.setScalar(item.id === state.phone ? 1.65 : 1);
    model.ring.material.transparent = true;
    model.ring.material.opacity = item.id === state.phone ? 1 : 0.45;
    let beam = liveBeams.get(item.id);
    if (!beam) {
      beam = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.38, 1, 24, 1, true),
        new THREE.MeshBasicMaterial({ color, opacity: 0.23, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      beamGroup.add(beam);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }));
      beamGroup.add(core);
      beam.userData.core = core;
      beam.userData.reference = line([new THREE.Vector3(), new THREE.Vector3()], 0x253e38, true, beamGroup);
      liveBeams.set(item.id, beam);
    }
    beam.visible = metrics.transmitting;
    beam.material.color.set(!metrics.connected ? 0xcf552b : color);
    beam.material.opacity = !metrics.connected ? 0.45 : 0.23;
    beam.userData.core.visible = metrics.connected;
    const source = new THREE.Vector3(0, data.geometry.tx[2] * heightScale, 0);
    const target = model.group.position.clone().add(new THREE.Vector3(0, 0.55, 0));
    const referenceLine = beam.userData.reference;
    referenceLine.visible = metrics.transmitting && item.id === state.phone;
    if (!metrics.transmitting) continue;
    if (referenceLine.visible) {
      referenceLine.geometry.setFromPoints([source, target]);
      referenceLine.geometry.computeBoundingSphere();
      referenceLine.computeLineDistances();
    }
    // Project the estimated direction cosine onto the known receiver-height plane.
    const lateral = metrics.distance * Math.sin(radians(item.predictions[state.method]));
    const x = THREE.MathUtils.clamp(lateral, -metrics.horizontal, metrics.horizontal);
    target.x = x * scale;
    target.z = Math.sqrt(Math.max(0, metrics.horizontal ** 2 - x ** 2)) * scale;
    const direction = source.clone().sub(target);
    beam.position.copy(source).add(target).multiplyScalar(0.5);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
    beam.scale.set(1, direction.length(), 1);
    beam.userData.core.position.copy(beam.position);
    beam.userData.core.quaternion.copy(beam.quaternion);
    beam.userData.core.scale.copy(beam.scale);
  }
  $('distance').textContent = `${connectedCount} / ${livePhones.length} phones connected`;
  const selected = phone?.metrics;
  $('receiver-id').textContent = phone ? `${phone.name.toUpperCase()} · SELECTED` : 'NO PHONE SELECTED';
  $('result-title').textContent = phone ? `${phone.name} · ${selected.connected ? (phone.reacquired ? 'Reconnected' : 'Connected') : 'Link down'}` : 'Add a phone to begin';
  document.querySelector('.result-heading').classList.toggle('disconnected', Boolean(phone && !selected.connected));
  const estimates = selected?.inSector ? phone.predictions : null;
  $('rx-power').textContent = selected?.inSector ? number(selected.powerDbm, 1) + ' dBm' : '—';
  $('snr').textContent = selected?.inSector ? number(selected.snr, 1) + ' dB' : '—';
  $('sinr').textContent = estimates ? number(selected.sinr, 1) + ' dB' : '—';
  $('interference').textContent = estimates && selected.strongest
    ? number(selected.interference, 1) + ' dBm' : 'None';
  const penalty = estimates ? selected.snr - selected.sinr : 0;
  $('interference-note').textContent = !estimates ? '' : selected.strongest
    ? 'Strongest interferer: ' + selected.strongest.name + ' · Total penalty ' + number(penalty, 1) + ' dB'
    : 'No other active beam. SINR equals SNR.';
  $('link-budget').classList.toggle('weak', Boolean(selected && !selected.connected));
  document.querySelectorAll('[data-method]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.method === state.method));
    button.querySelector('strong').textContent = estimates ? angle(estimates[button.dataset.method]) : '—';
  });
  document.querySelectorAll('[data-channel]').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.channel === state.channel)));
  const estimate = estimates?.[state.method];
  const gain = estimates ? selected.retained : 0;
  const loss = -10 * Math.log10(Math.max(gain, 1e-12));
  $('estimate').textContent = estimates ? angle(estimate) : '—';
  $('error').textContent = estimates ? number(Math.abs(estimate - selected.steering)) + '°' : '—';
  $('loss').textContent = estimates ? number(loss, 3) + ' dB' : '—';
  $('retained').textContent = estimates ? number(gain * 100, 1) + '%' : '—';
  $('gain-fill').style.width = gain * 100 + '%';
  $('gain-fill').style.backgroundColor = loss > 3 ? '#b46a2e' : '#176c60';
  $('live-distance').textContent = selected ? 'Reference ' + angle(selected.steering) + ' · Ground range ' + number(selected.horizontal, 1) + ' m' : '';
  let message = 'Separate the phones in angle to reduce beam overlap.';
  if (!phone) message = 'Add a phone to begin.';
  else if (!selected.inSector) message = 'Outside the ±65° service sector.';
  else if (selected.blocked) message = 'Interference dropped the link. Separate the beams to reach 6 dB SINR.';
  else if (!selected.connected) message = 'Weak signal. Move closer or change estimator to reach 6 dB SINR.';
  else if (Math.abs(selected.steering) > 50) message = 'Outside the ±50° scan and training range.';
  $('interpretation').textContent = message;
  $('status').textContent = 'Shared downlink · independent user data';
  $('scene').dataset.activeBeams = connectedCount;
  renderScene();
}

function endDrag(event) {
  if (!drag || (event && event.pointerId !== drag.pointerId)) return;
  const pointerId = drag.pointerId;
  drag = null;
  if ($('scene').hasPointerCapture(pointerId)) $('scene').releasePointerCapture(pointerId);
  document.body.classList.remove('dragging');
  if (dragFrame) { cancelAnimationFrame(dragFrame); dragFrame = 0; }
  if (state.mode === 'live') updateLive();
}

function installDragging() {
  const raycaster = new THREE.Raycaster();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.5 * heightScale);
  const pointerPoint = event => {
    const rect = renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1,
      -(event.clientY - rect.top) / rect.height * 2 + 1), camera);
    return raycaster.ray.intersectPlane(dragPlane, new THREE.Vector3());
  };
  $('scene').addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    const point = pointerPoint(event);
    const label = event.target.closest?.('.phone-label');
    const labeled = [...phoneModels].find(([, model]) => model.label === label);
    const hit = raycaster.intersectObjects(selectable)[0];
    const id = labeled?.[0] ?? hit?.object.userData.phoneId;
    if (id === undefined) return;
    selectPhone(id);
    if (state.mode !== 'live' || !point) return;
    event.preventDefault();
    const phone = livePhones.find(item => item.id === id);
    stopCrossing();
    drag = { pointerId: event.pointerId, phone, offsetX: phone.local[0] - point.x / scale,
      offsetZ: phone.local[2] - point.z / scale };
    $('scene').setPointerCapture(event.pointerId);
    document.body.classList.add('dragging');
  });
  $('scene').addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const point = pointerPoint(event);
    if (!point) return;
    moveLivePhone(drag.phone, point.x / scale + drag.offsetX, point.z / scale + drag.offsetZ);
    if (!dragFrame) dragFrame = requestAnimationFrame(() => { dragFrame = 0; updateLive(); });
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) $('scene').addEventListener(name, endDrag);
}

async function start() {
  try {
    const response = await fetch('/api/demo');
    if (!response.ok) throw new Error(`Data request failed (${response.status})`);
    data = await response.json();
    const liveButton = document.querySelector('[data-mode="live"]');
    liveButton.disabled = true;
    Promise.all([fetch('/models/deepmimo/model.json').then(r => r.json()), fetch('/models/deepmimo/weights.bin').then(r => r.arrayBuffer())])
      .then(([model, weights]) => {
        estimateLive = createEstimator(model, new Float32Array(weights), data.geometry.spacing_wavelengths);
        liveButton.disabled = false;
      }).catch(() => {
        liveButton.textContent = 'Live model unavailable';
        liveButton.title = 'Check model.json and weights.bin, then reload.';
      });
    livePhones = [newLivePhone([])];
    livePhones.push(newLivePhone(livePhones));
    rebuildPhoneButtons(data.phones);
    bindCrossing();
    document.querySelectorAll('[data-method]').forEach((button) => button.addEventListener('click', () => { stopCrossing(); state.method = button.dataset.method; update(); }));
    document.querySelectorAll('[data-channel]').forEach((button) => button.addEventListener('click', () => { stopCrossing(); state.channel = button.dataset.channel; update(); }));
    document.querySelector('details').addEventListener('toggle', drawCharts);
    document.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => setMode(button.dataset.mode)));
    document.addEventListener('keydown', event => {
      if (state.mode !== 'live' || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
      const method = { '1': 'music', '2': 'fc', '3': 'hybrid' }[event.key];
      if (method) {
        stopCrossing();
        state.method = method;
        updateLive();
      }
    });
    $('add-phone').addEventListener('click', () => {
      stopCrossing();
      const phone = newLivePhone(livePhones);
      if (!phone) return;
      livePhones.push(phone); state.phone = phone.id;
      if (scene && beamGroup) rebuildPhones(); else rebuildPhoneButtons(livePhones);
      update();
    });
    $('remove-phone').addEventListener('click', () => {
      stopCrossing();
      endDrag();
      livePhones = livePhones.filter(phone => phone.id !== state.phone);
      state.phone = livePhones[0]?.id ?? null;
      if (scene && beamGroup) rebuildPhones(); else rebuildPhoneButtons(livePhones);
      update();
    });
    $('reset-live').addEventListener('click', () => {
      stopCrossing();
      endDrag();
      livePhones = [newLivePhone([])]; livePhones.push(newLivePhone(livePhones)); state.phone = 1;
      if (scene && beamGroup) rebuildPhones(); else rebuildPhoneButtons(livePhones);
      update();
    });
    try { initializeScene(); } catch (error) {
      $('scene-error').hidden = false;
      $('scene-error').textContent = `3D rendering is unavailable in this browser. The verified results remain available below. ${error.message}`;
    }
    update();
    new ResizeObserver(drawCharts).observe($('spectrum'));
  } catch (error) {
    $('status').textContent = `Unable to load experiment: ${error.message}`;
    $('result-title').textContent = 'Check the Python server output';
  }
}
start();
