// The opening dive: Gannet falls from the sky through a waterline that rises with scroll.
// One wave function drives both the water's edge (CSS clip-path) and the tint on the
// submerged part of the model (GLSL), so the two always line up.
import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const root = document.querySelector<HTMLElement>('.dive')!;
const stage = root.querySelector<HTMLElement>('.stage')!;
const water = root.querySelector<HTMLElement>('.water')!;
const sunk = water.querySelector<HTMLElement>('.name')!;
const canvas = root.querySelector('canvas')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const { clamp, mapRange, interpolate } = gsap.utils;
const span = (a: number, b: number, v: number) => clamp(0, 1, mapRange(a, b, 0, 1, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

const state = { p: 0 };
let W = 0, H = 0, p = 0, visible = true;
const START = 0.7; // waterline at rest, as a fraction of the stage height

// ── Water ────────────────────────────────────────────────────
const wave = { level: 0, amp: 0, t: 0 };
const edge = (x: number) =>
  wave.level
  + wave.amp * Math.sin((x / W) * 7 + wave.t * 1.1)
  + wave.amp * 0.45 * Math.sin((x / W) * 17 - wave.t * 1.7);

function drawWater() {
  const pts: string[] = [];
  for (let i = 0; i <= 60; i++) {
    const x = (i / 60) * W;
    pts.push(`${x.toFixed(1)}px ${edge(x).toFixed(1)}px`);
  }
  water.style.clipPath = `polygon(${pts.join(',')},100% 100%,0 100%)`;
  // Refraction: what is under the surface sits slightly to one side of what is above it.
  const bend = W * 0.007 + Math.sin(wave.t * 0.9) * W * 0.0016;
  sunk.style.transform = `translate3d(${bend.toFixed(2)}px,0,0)`;
}

// ── Gannet ───────────────────────────────────────────────────
const renderer = (() => {
  try { return new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return null; }
})();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
camera.position.z = 8;
scene.add(new THREE.HemisphereLight(0xfff3cf, 0x6b5a2a, 0.95));
const sun = new THREE.DirectionalLight(0xffffff, 2.3);
sun.position.set(-6, 4, 1.6);
scene.add(sun);

const uniforms = {
  uLevel: { value: 0 }, uAmp: { value: 0 }, uT: { value: 0 },
  uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 }, uSpin: { value: 0 },
};
const paint = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, vertexColors: true, side: THREE.DoubleSide });
paint.onBeforeCompile = shader => {
  Object.assign(shader.uniforms, uniforms);
  // Propellers turn about their own hubs; vertices carry which one they belong to.
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      attribute float aProp, aKind; uniform float uSpin; varying float vKind; varying vec3 vAt, vUp;
      vec2 hub(float i) { return vec2(mod(i, 2.) < .5 ? .551 : -.551, .0115); }
      mat2 turn(float i) { float a = (uSpin + i * .9) * (mod(i, 2.) < .5 ? 1. : -1.), c = cos(a), s = sin(a); return mat2(c, s, -s, c); }`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      if (aProp > .5) objectNormal.xy = turn(aProp) * objectNormal.xy;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      if (aProp > .5) transformed.xy = hub(aProp) + turn(aProp) * (transformed.xy - hub(aProp));
      vKind = aKind; vAt = position; vUp = normal;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform float uLevel, uAmp, uT, uDpr; uniform vec2 uRes; varying float vKind; varying vec3 vAt, vUp;`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      // Hull paint: white above, grey below, black camera dome. Fins have an orange trailing edge.
      float hull = step(.5, vKind) * step(vKind, 1.5), fin = step(1.5, vKind);
      float w = fwidth(vAt.z) + .001, dome = hull * smoothstep(-w, w, vAt.z - .555 + vAt.y * .35);
      float belly = hull * smoothstep(-.30, -.36, normalize(vUp).y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .14, .155), belly);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .016, .02), dome);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.96, .16, .035), fin * smoothstep(w, -w, vAt.z + .325 + vAt.y * .55));`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, .16, dome);`)
    .replace('#include <dithering_fragment>', `#include <dithering_fragment>
      vec2 px = vec2(gl_FragCoord.x / uDpr, uRes.y - gl_FragCoord.y / uDpr);
      float k = px.x / uRes.x;
      float e = uLevel + uAmp * sin(k * 7. + uT * 1.1) + uAmp * .45 * sin(k * 17. - uT * 1.7);
      float under = smoothstep(-1., 1., px.y - e);
      vec3 wet = gl_FragColor.rgb * vec3(.42, .66, .66);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, wet, under);`);
};
const gannet = new THREE.Group();
scene.add(gannet);

// Poses as (nose direction, up direction); the model's nose is +z and its top is +y.
function pose(nose: [number, number, number], up: [number, number, number]) {
  const z = new THREE.Vector3(...nose).normalize();
  const x = new THREE.Vector3(...up).cross(z).normalize();
  const y = z.clone().cross(x);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
const cruise = pose([-0.72, -0.16, 0.5], [0.12, 0.72, 0.68]);
const plunge = pose([-0.42, -0.9, 0.12], [-0.2, 0.22, 0.95]);
const glide = pose([-0.86, -0.12, 0.42], [-0.12, 0.55, 0.82]);
const nudge = new THREE.Quaternion();
let spun = 0;
const euler = new THREE.Euler();
const pointer = { x: 0, y: 0 };

function drawGannet() {
  if (!renderer) return;
  const viewH = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
  const viewW = viewH * (W / H);
  const wide = W > H;
  const dive = smooth(span(0.02, 0.45, p));
  const level = smooth(span(0.5, 1, p));

  gannet.quaternion.copy(cruise).slerp(plunge, dive).slerp(glide, level);
  const sway = calm ? 0 : Math.sin(wave.t * 0.7) * 0.035;
  nudge.setFromEuler(euler.set(pointer.y * 0.1, 0, sway + pointer.x * -0.12));
  gannet.quaternion.premultiply(nudge);

  // Positions are fractions of the view, from its centre.
  const x0 = wide ? 0.29 : 0.08, y0 = wide ? 0.13 : 0.03;
  const x = interpolate(interpolate(x0, wide ? 0.23 : 0.12, dive), wide ? 0.25 : 0.14, level);
  const y = interpolate(interpolate(y0, -0.02, dive), wide ? -0.02 : -0.08, level);
  gannet.position.set(x * viewW, y * viewH + sway * 0.6, 0);
  // Starts small enough to clear the menu, then comes closer as it dives.
  gannet.scale.setScalar(viewW * (wide ? interpolate(0.18, 0.225, dive) : interpolate(0.37, 0.41, dive)));

  uniforms.uLevel.value = wave.level;
  uniforms.uAmp.value = wave.amp;
  uniforms.uT.value = wave.t;
  // Propellers slow right down under water.
  const dt = Math.min(0.05, Math.max(0, wave.t - spun)); spun = wave.t;
  uniforms.uSpin.value += dt * interpolate(16, 1.4, smooth(span(0.2, 0.42, p)));
  renderer.render(scene, camera);
}

// ── Frame ────────────────────────────────────────────────────
function frame(time = 0) {
  wave.t = calm ? 0.6 : time;
  wave.level = H * interpolate(START, -0.08, smooth(span(0.04, 0.62, p)));
  // The surface kicks up as the aircraft goes through it.
  const splash = Math.exp(-(((p - 0.3) / 0.12) ** 2));
  wave.amp = H * (0.008 + 0.02 * splash);
  // Pressure: the name narrows as it goes down.
  stage.style.setProperty('--wd', `${interpolate(118, 62, smooth(span(0.1, 0.95, p))).toFixed(1)}%`);
  stage.style.setProperty('--ls', `${interpolate(-0.05, -0.025, smooth(span(0.1, 0.95, p))).toFixed(4)}em`);
  stage.style.setProperty('--dark', span(0.35, 1, p).toFixed(3));
  drawWater();
  drawGannet();
}

function resize() {
  W = stage.clientWidth;
  H = stage.clientHeight;
  if (renderer) {
    const dpr = Math.min(devicePixelRatio, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    uniforms.uDpr.value = dpr;
    uniforms.uRes.value.set(W, H);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }
  frame(wave.t);
}
new ResizeObserver(resize).observe(stage);
resize();

if (!calm) {
  ScrollTrigger.create({
    trigger: root, start: 'top top', end: 'bottom bottom',
    onUpdate: self => gsap.to(state, { p: self.progress, duration: 0.5, ease: 'power2.out', overwrite: true }),
  });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(root);
  gsap.ticker.add(time => {
    if (!visible) return;
    p = state.p;
    frame(time);
  });
  if (matchMedia('(hover: hover)').matches) {
    addEventListener('pointermove', e => gsap.to(pointer, {
      x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5, duration: 1.2, ease: 'power2.out', overwrite: true,
    }), { passive: true });
  }
}

// Packed model, painted and trimmed from the CAD by scripts/bake-gannet.mjs
// Without it the opening still works, just with no aircraft.
const buf = renderer && await fetch('/models/gannet.bin').then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
if (buf) {
  const [nv, ni] = new Uint32Array(buf, 0, 2), geo = new THREE.BufferGeometry();
  const at = (o: number) => 8 + nv * o;
  geo.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int16Array(buf, at(0), nv * 4), 4), 3, 0, true));
  const nor = new THREE.InterleavedBuffer(new Int8Array(buf, at(8), nv * 4), 4), col = new THREE.InterleavedBuffer(new Uint8Array(buf, at(12), nv * 4), 4);
  geo.setAttribute('normal', new THREE.InterleavedBufferAttribute(nor, 3, 0, true));
  geo.setAttribute('aProp', new THREE.InterleavedBufferAttribute(nor, 1, 3, false));
  geo.setAttribute('color', new THREE.InterleavedBufferAttribute(col, 3, 0, true));
  geo.setAttribute('aKind', new THREE.InterleavedBufferAttribute(col, 1, 3, false));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at(16), ni), 1));
  const mesh = new THREE.Mesh(geo, paint);
  mesh.frustumCulled = false;
  gannet.add(mesh);
  frame(wave.t);
  canvas.classList.add('is-ready');
}
