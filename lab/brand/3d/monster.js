// PRmonster 3D: procedural build of the brand mascot
// (source of truth: lab/brand/icon/prmonster-monster-512.png): a round red
// fur ball, one big eye (white sclera, dark grey iris, black pupil), a small
// tuft on top. Nothing else: no arms, legs or mouth.
//
// Open monster.html in any browser (serve the folder over http; ES modules).
// URL params
//   bg=light (default) | transparent
//   capture=1     no animation loop; frames are driven with window.renderAt(t)
//   size=512      fixed square canvas in px (capture mode)
//   view=front | threequarter
//   shells=96     fur shell count
// Interaction: the eye follows the cursor; double-click for a happy squint.
// prefers-reduced-motion: no bob, breath, sway or idle blink; the eye still
// follows the cursor, without easing.
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const P = new URLSearchParams(location.search);
const CAPTURE = P.get('capture') === '1';
const TRANSPARENT = P.get('bg') === 'transparent';
const SIZE = parseInt(P.get('size') || '0', 10);
const VIEW = P.get('view') || 'front';
const SHELLS = parseInt(P.get('shells') || '96', 10);
const REDUCED = !CAPTURE && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- brand values (median fur of the 512 master is #AD281C..#BD3529) -----
const FUR_ROOT = '#6A1D16';   // shade deep in the fur
const FUR_MID  = '#BE3D2E';   // body fur
const FUR_TIP  = '#E5705C';   // lit tips
const LID      = '#B3302A';
const BG       = '#F5F3EF';   // brand Cream
const LOOP     = 4.0;         // seconds; every idle motion is periodic in LOOP

// ---- proportions (body radius 1) ------------------------------------------
const R = 1.0;
const FUR = 0.27;             // normal strand length
const TUFT = 2.6;             // shell reach, in FUR units
const EYE_R = 0.46;
const EYE_DIR = new THREE.Vector3(0, 0.12, 1).normalize();   // eye sits a bit above centre
const EYE_C = EYE_DIR.clone().multiplyScalar(0.76);

// ---- renderer / scene -----------------------------------------------------
const canvas = document.getElementById('stage');
if (TRANSPARENT) document.body.classList.add('transparent');
if (SIZE) { document.body.classList.add('fixed'); canvas.style.width = SIZE + 'px'; canvas.style.height = SIZE + 'px'; }
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: CAPTURE, premultipliedAlpha: false });
renderer.setPixelRatio(SIZE ? 1 : Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.setClearColor(BG, TRANSPARENT ? 0 : 1);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
const yaw = VIEW === 'threequarter' ? -0.55 : 0;
camera.position.set(Math.sin(yaw) * 7.3, 0.35, Math.cos(yaw) * 7.3);
camera.lookAt(0, 0.08, 0);

const KEY_DIR = new THREE.Vector3(-0.55, 0.75, 0.6).normalize();
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.copy(KEY_DIR).multiplyScalar(10); scene.add(key);
const fill = new THREE.DirectionalLight(0xfff1ea, 0.6); fill.position.set(4, 1, 5); scene.add(fill);
scene.add(new THREE.HemisphereLight(0xffffff, 0xd9cfc6, 0.6));

const monster = new THREE.Group();   // bobs + breathes
monster.name = 'PRmonster';
scene.add(monster);
const col = (h) => new THREE.Color(h);  // sRGB hex -> linear working space

// ---- body fur: shell rendering -------------------------------------------
const furUniforms = {
  uTime: { value: 0 }, uWind: { value: 1 },
  uRoot: { value: col(FUR_ROOT) }, uMid: { value: col(FUR_MID) }, uTip: { value: col(FUR_TIP) },
  uKey: { value: KEY_DIR.clone() }, uEyeC: { value: EYE_C.clone() }, uEyeR: { value: EYE_R },
  uDensity: { value: 38.0 }, uFur: { value: FUR }, uTuft: { value: TUFT },
};
const furVert = /* glsl */`
  uniform float uH, uTime, uWind, uFur, uTuft;
  varying vec3 vDir; varying vec3 vObj; varying vec3 vN; varying vec3 vV;
  void main() {
    vec3 d = normalize(position);
    float reach = uH * uFur * uTuft;            // distance of this shell above the skin
    vec3 p = d * (1.0 + reach);
    float k = reach * reach;                     // droop and sway grow with height^2
    vec3 g = vec3(0.0, -1.0, 0.0); g -= d * dot(g, d);
    p += g * k * 1.1;
    float s = sin(6.2831853 * uTime / 4.0 + d.x * 2.5 + d.y * 1.7);
    p += vec3(1.0, 0.0, 0.4) * s * k * 0.55 * uWind;
    vDir = d; vObj = d * (1.0 + reach);
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vN = normalize(mat3(modelMatrix) * d);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const furFrag = /* glsl */`
  uniform float uH, uDensity, uFur, uTuft, uEyeR;
  uniform vec3 uRoot, uMid, uTip, uKey, uEyeC;
  varying vec3 vDir; varying vec3 vObj; varying vec3 vN; varying vec3 vV;
  float h13(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  vec3 h33(vec3 p) { return vec3(h13(p), h13(p + 19.19), h13(p + 47.11)); }
  void main() {
    vec3 d0 = normalize(vDir);
    float hh = uH * uTuft;                               // this shell's height in FUR units
    // clumps: strands lean towards their clump as they rise
    vec3 cc = floor(d0 * uDensity * 0.22);
    vec3 lean = h33(cc) - 0.5; lean -= d0 * dot(lean, d0);
    vec3 d = normalize(d0 - lean * 0.05 * hh);
    vec3 q = d * uDensity;
    vec3 cell = floor(q);
    vec3 r = h33(cell);
    vec3 off = q - (cell + 0.2 + 0.6 * r);
    off -= d * dot(off, d);                              // distance across the skin only
    float dist = length(off);
    float len = mix(0.6, 1.0, h13(cell + 3.7)) * mix(0.85, 1.15, h13(cc + 5.3));
    float ds = length(d0 - uEyeC) / uEyeR;               // 1.0 = socket edge on the skin
    len *= mix(0.25, 1.0, smoothstep(1.0, 1.55, ds));    // fur slopes down into the socket
    if (uH > 0.0) {
      if (hh > len) discard;
      float rad = 0.92 * pow(1.0 - hh / len, 0.5);
      if (dist > rad) discard;
      if (length(vObj - uEyeC) < uEyeR * 1.04) discard;   // the eyeball pushes through the fur
    }
    float t = clamp(hh / max(len, 0.001), 0.0, 1.0);
    vec3 alb = mix(uRoot, uMid, smoothstep(0.0, 0.55, hh));
    alb = mix(alb, uTip, smoothstep(0.55, 1.15, hh) * 0.6);
    alb *= mix(0.88, 1.1, h13(cell + 9.1));
    vec3 n = normalize(vN);
    float diff = clamp((dot(n, uKey) + 0.45) / 1.45, 0.0, 1.0);
    float ao = mix(mix(0.75, 0.5, smoothstep(1.0, 1.6, ds)), 1.0, smoothstep(0.0, 0.9, hh));
    float rimL = pow(1.0 - clamp(dot(n, normalize(vV)), 0.0, 1.0), 3.0);
    vec3 c = alb * (0.38 + 1.05 * diff) * ao + uTip * rimL * 0.35 * t;
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const sphereGeo = new THREE.SphereGeometry(R, 160, 100);
const furGroup = new THREE.Group(); furGroup.name = 'furShells';
monster.add(furGroup);
for (let i = 0; i <= SHELLS; i++) {
  const m = new THREE.ShaderMaterial({ uniforms: { ...furUniforms, uH: { value: i / SHELLS } }, vertexShader: furVert, fragmentShader: furFrag });
  const mesh = new THREE.Mesh(sphereGeo, m);
  mesh.renderOrder = i;
  furGroup.add(mesh);
}

// ---- strand geometry: crown tuft + guard hairs ---------------------------
// Shells can't draw fur that points across the view (the crown tuft, the
// outline), so those are real tapered strands.
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const cRoot = col(FUR_ROOT), cMid = col(FUR_MID), cTip = col(FUR_TIP);
function furColour(h, tone) {
  return cRoot.clone().lerp(cMid, Math.min(1, h / 0.55)).lerp(cTip, Math.max(0, Math.min(1, (h - 0.55) / 0.6)) * 0.6).multiplyScalar(tone);
}
function strandsGeometry(strands, segs = 6) {
  const pos = [], colr = [], idx = [];
  const tmp = new THREE.Vector3(), side = new THREE.Vector3(), side2 = new THREE.Vector3();
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  for (const st of strands) {
    const base = pos.length / 3;
    // quadratic bezier: p0 at the skin, p1 halfway along dir, p2 bent by `bend`
    const p0 = st.p, p1 = st.p.clone().addScaledVector(st.dir, st.len * 0.5);
    const p2 = p1.clone().addScaledVector(st.dir.clone().add(st.bend).normalize(), st.len * 0.5);
    side.crossVectors(st.dir, Math.abs(st.dir.y) > 0.9 ? X : Y).normalize();
    side2.crossVectors(st.dir, side).normalize();
    for (let i = 0; i <= segs; i++) {
      const u = i / segs, w = st.w * Math.pow(1 - u, 0.8) + 0.0006;
      tmp.set(0, 0, 0).addScaledVector(p0, (1 - u) * (1 - u)).addScaledVector(p1, 2 * u * (1 - u)).addScaledVector(p2, u * u);
      const c = furColour(st.h0 + u * st.hs, st.tone);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        const v = tmp.clone().addScaledVector(side, Math.cos(a) * w).addScaledVector(side2, Math.sin(a) * w);
        pos.push(v.x, v.y, v.z); colr.push(c.r, c.g, c.b);
      }
      if (i < segs) for (let k = 0; k < 3; k++) {
        const a0 = base + i * 3 + k, a1 = base + i * 3 + ((k + 1) % 3), b0 = a0 + 3, b1 = a1 + 3;
        idx.push(a0, b0, a1, a1, b0, b1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const strandMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0, name: 'furStrands' });
function buildTuft() {
  // a few small locks that rise from the crown and come to points, like the master
  const r = rng(7), list = [];
  const locks = [
    { az: 0.0, tilt: 0.05, h: 0.26 }, { az: 0.2, tilt: 0.3, h: 0.17 }, { az: 3.3, tilt: 0.28, h: 0.15 },
  ];
  for (const L of locks) {
    const ld = new THREE.Vector3(Math.sin(L.tilt) * Math.cos(L.az), Math.cos(L.tilt), Math.sin(L.tilt) * Math.sin(L.az));
    const root = new THREE.Vector3(Math.sin(L.tilt * 0.35) * Math.cos(L.az), Math.cos(L.tilt * 0.35), Math.sin(L.tilt * 0.35) * Math.sin(L.az)).multiplyScalar(R);
    const apex = root.clone().addScaledVector(ld, FUR + L.h);
    for (let i = 0; i < 160; i++) {
      const ang = Math.sqrt(r()) * 0.17, az = r() * Math.PI * 2;
      const t1 = new THREE.Vector3(1, 0, 0).cross(ld).normalize(), t2 = ld.clone().cross(t1);
      const p = root.clone().addScaledVector(t1, Math.cos(az) * ang).addScaledVector(t2, Math.sin(az) * ang).normalize().multiplyScalar(R * 0.985);
      const tip = apex.clone().add(new THREE.Vector3((r() - 0.5) * 0.1, (r() - 0.7) * 0.12, (r() - 0.5) * 0.1));
      const to = tip.clone().sub(p);
      const len = to.length() * (0.8 + 0.22 * r());
      const dir = p.clone().normalize().lerp(to.clone().normalize(), 0.6).normalize();
      const bend = to.clone().normalize().sub(dir).multiplyScalar(1.5).add(new THREE.Vector3(0.1, 0, 0.03));
      list.push({ p, dir, len, bend, w: 0.011 + 0.007 * r(), h0: 0.15, hs: 1.3, tone: 0.9 + 0.22 * r() });
    }
  }
  return new THREE.Mesh(strandsGeometry(list), strandMat);
}
function buildGuardHairs() {
  const r = rng(11), list = [];
  for (let i = 0; i < 3400; i++) {
    const z = r() * 2 - 1, az = r() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    const d = new THREE.Vector3(s * Math.cos(az), z, s * Math.sin(az));
    if (d.y > 0.95) continue;                                                    // crown belongs to the tuft
    if (d.clone().multiplyScalar(R).distanceTo(EYE_C) < EYE_R * 1.45) continue;  // keep the socket clean
    const p = d.clone().multiplyScalar(R * 0.99);
    const g = new THREE.Vector3(0, -1, 0); g.addScaledVector(d, -g.dot(d));
    const len = FUR * (0.85 + 0.35 * r());
    const dir = d.clone().addScaledVector(g, 0.45).normalize();
    const bend = g.clone().multiplyScalar(0.9).add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.6));
    list.push({ p, dir, len, bend, w: 0.005 + 0.004 * r(), h0: 0.25, hs: 0.85, tone: 0.88 + 0.24 * r() });
  }
  return new THREE.Mesh(strandsGeometry(list, 4), strandMat);
}
const tuft = buildTuft(); tuft.name = 'tuft';
const tuftPivot = new THREE.Group(); tuftPivot.position.y = R; tuft.position.y = -R; tuftPivot.add(tuft);
monster.add(tuftPivot);
const guard = buildGuardHairs(); guard.name = 'guardHairs';
monster.add(guard);

// ---- eye -----------------------------------------------------------------
function irisTexture() {
  // equirect texture; the top rows (the sphere's +Y pole, turned to face +Z) hold the iris
  const W = 1024, H = 512, c = document.createElement('canvas');
  c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#F7F7F5'; g.fillRect(0, 0, W, H);
  const row = (a) => (a / 180) * H;                 // angle from pole -> row
  const IRIS = 37, PUPIL = 17;
  for (let y = 0; y < row(IRIS + 2); y++) {
    const a = (y / H) * 180;
    let c0;
    if (a < PUPIL) c0 = [12, 12, 14];
    else if (a < IRIS) {
      const t = (a - PUPIL) / (IRIS - PUPIL);
      const v = 70 + 45 * Math.sin(t * Math.PI * 0.9) - 40 * Math.pow(t, 6);
      c0 = [v * 0.92, v * 0.94, v];
    } else { const t = (a - IRIS) / 2; c0 = [40 + 207 * t, 40 + 207 * t, 42 + 203 * t]; }
    g.fillStyle = `rgb(${c0.map(Math.round).join(',')})`; g.fillRect(0, y, W, 1);
  }
  g.globalAlpha = 0.18;                             // iris fibres
  for (let x = 0; x < W; x += 3) { g.fillStyle = (x / 3) % 2 ? '#2a2a2e' : '#9a9aa2'; g.fillRect(x, row(PUPIL), 2, row(IRIS - PUPIL)); }
  g.globalAlpha = 1;
  const grd = g.createLinearGradient(0, row(50), 0, H);   // sclera darkens into the socket
  grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(120,70,60,0.35)');
  g.fillStyle = grd; g.fillRect(0, row(50), W, H - row(50));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const eyeSocket = new THREE.Group(); eyeSocket.name = 'eyeSocket';   // fixed in the body; local +Z = EYE_DIR
eyeSocket.position.copy(EYE_C);
eyeSocket.lookAt(EYE_C.clone().add(EYE_DIR));
monster.add(eyeSocket);
const eyeBall = new THREE.Group(); eyeBall.name = 'eyeBall';       // rotates to look around
eyeSocket.add(eyeBall);
const eyeGeo = new THREE.SphereGeometry(EYE_R, 96, 64); eyeGeo.rotateX(Math.PI / 2);   // iris pole -> +Z
const eyeMat = new THREE.MeshPhysicalMaterial({ map: irisTexture(), roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04, name: 'eye' });
const eyeMesh = new THREE.Mesh(eyeGeo, eyeMat); eyeMesh.name = 'eye';
eyeBall.add(eyeMesh);
// lids: hemispheres just outside the eyeball, velvet red
const lidGeo = new THREE.SphereGeometry(EYE_R * 1.035, 96, 48, 0, Math.PI * 2, 0, Math.PI / 2);
const lidMat = new THREE.MeshStandardMaterial({ color: LID, roughness: 0.92, side: THREE.DoubleSide, name: 'lid' });
const upperLid = new THREE.Mesh(lidGeo, lidMat); upperLid.name = 'upperLid';
const lowerLid = new THREE.Mesh(lidGeo, lidMat); lowerLid.name = 'lowerLid';
eyeSocket.add(upperLid, lowerLid);
const rad = (d) => (d * Math.PI) / 180;
// upper lid covers elevations above `top`; lower lid covers elevations below `bottom` (degrees, 0 = eye axis)
function setLids(top, bottom) { upperLid.rotation.x = -rad(top); lowerLid.rotation.x = Math.PI - rad(bottom); }

// ---- contact shadow --------------------------------------------------------
function shadowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(60,30,25,0.42)'); grd.addColorStop(0.5, 'rgba(60,30,25,0.16)'); grd.addColorStop(1, 'rgba(60,30,25,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c);
}
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, toneMapped: false }));
shadow.rotation.x = -Math.PI / 2; shadow.position.y = -R - FUR * 0.7; shadow.renderOrder = -1;
scene.add(shadow);

// ---- motion ------------------------------------------------------------------
const pointer = { x: 0, y: 0, active: false };
addEventListener('pointermove', (e) => { pointer.x = (e.clientX / innerWidth) * 2 - 1; pointer.y = -((e.clientY / innerHeight) * 2 - 1); pointer.active = true; });
document.addEventListener('pointerleave', () => { pointer.active = false; });
let happy = 0;
addEventListener('dblclick', () => { happy = 1.6; });

const look = { x: 0, y: 0 };
const ss = (a, b, t) => { const k = Math.min(Math.max((t - a) / (b - a), 0), 1); return k * k * (3 - 2 * k); };
function blinkAmount(t) {          // one blink per loop at 2.7 s, 0.28 s long
  const u = ((t % LOOP) + LOOP) % LOOP, s = 2.7, c = 0.1, e = 0.28;
  if (u < s || u > s + e) return 0;
  return u < s + c ? ss(s, s + c, u) : 1 - ss(s + c, s + e, u);
}
function idleLook(t) {             // slow glance, periodic in LOOP
  const w = (2 * Math.PI * t) / LOOP;
  return { x: 0.32 * Math.sin(w), y: 0.12 * Math.sin(2 * w) + 0.04 };
}
let lastT = 0;
function pose(t, dt) {
  const w = (2 * Math.PI * t) / LOOP;
  const idle = !REDUCED;
  monster.position.y = idle ? 0.045 * Math.sin(2 * w) : 0;          // bob twice per loop
  const br = idle ? 0.012 * Math.sin(w + 0.6) : 0;                   // breathe once
  monster.scale.set(1 + br, 1 - br * 0.6, 1 + br);
  const sh = 1 - monster.position.y * 0.9;
  shadow.scale.set(sh, 0.55 * sh, 1);
  shadow.material.opacity = 1 - monster.position.y * 2.5;
  tuftPivot.rotation.z = idle ? 0.06 * Math.sin(w + 1.2) : 0;
  tuftPivot.rotation.x = idle ? 0.03 * Math.sin(2 * w) : 0;
  furUniforms.uTime.value = t; furUniforms.uWind.value = idle ? 1 : 0;
  const target = pointer.active ? { x: pointer.x * 0.55, y: pointer.y * 0.4 } : (idle ? idleLook(t) : { x: 0, y: 0 });
  if (CAPTURE || REDUCED) { look.x = target.x; look.y = target.y; }
  else { const k = 1 - Math.exp(-dt * 10); look.x += (target.x - look.x) * k; look.y += (target.y - look.y) * k; }
  eyeBall.rotation.set(-look.y, look.x, 0);
  // lids: open = top edge 64 deg, bottom edge -70 deg; the upper lid follows the gaze a touch
  const b = idle ? blinkAmount(t) : 0;
  let top = 64 + look.y * 20, bot = -70 + look.y * 8;
  if (happy > 0) { const hv = Math.min(1, happy * 3) * Math.min(1, happy); top += (16 - top) * hv; bot += (0 - bot) * hv; happy -= dt; }
  top += (-4 - top) * b; bot += (-6 - bot) * b;
  setLids(top, bot);
}

function resize() {
  const w = SIZE || canvas.clientWidth, h = SIZE || canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 26 * (h / w) * 0.9 : 26;    // keep the whole monster in frame on tall screens
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---- hooks for tools/capture.py ------------------------------------------
window.renderAt = (t) => { pose(t, 1 / 30); renderer.render(scene, camera); return true; };
window.renderOnly = () => { renderer.render(scene, camera); return true; };
window.monster3d = { scene, monster, eyeBall, setLids, LOOP };
window.exportGLB = async () => {
  // Fur shells are a custom shader and don't survive glTF; export a solid
  // body skin in the fur colour instead, plus tuft, guard hairs, eye and lids.
  const { GLTFExporter } = await import('./vendor/GLTFExporter.js');
  setLids(64, -70); eyeBall.rotation.set(0, 0, 0);
  const out = new THREE.Group(); out.name = 'PRmonster';
  const skin = new THREE.Mesh(new THREE.SphereGeometry(R + FUR * 0.55, 96, 64), new THREE.MeshStandardMaterial({ color: FUR_MID, roughness: 0.95, name: 'furSkin' }));
  skin.name = 'body';
  out.add(skin);
  for (const o of [tuftPivot, guard, eyeSocket]) out.add(o.clone(true));
  const bmp = eyeMat.map.image;                       // GLTFExporter wants a plain material + canvas image
  const eyeStd = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(bmp), roughness: 0.15, name: 'eye' });
  eyeStd.map.colorSpace = THREE.SRGBColorSpace;
  out.traverse((o) => { if (o.isMesh && o.material === eyeMat) o.material = eyeStd; });
  const buf = await new GLTFExporter().parseAsync(out, { binary: true });
  let s = ''; const u8 = new Uint8Array(buf);
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
};

if (!CAPTURE) {
  const t0 = performance.now();
  renderer.setAnimationLoop(() => {
    const t = (performance.now() - t0) / 1000;
    pose(t, Math.min(0.05, t - lastT)); lastT = t;
    renderer.render(scene, camera);
  });
} else {
  window.renderAt(0);
  window.monsterReady = true;
}
