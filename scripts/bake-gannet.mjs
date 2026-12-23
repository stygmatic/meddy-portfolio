// Turns the Gannet STL into a small painted model for the homepage. The STL itself is not published.
// Run: node scripts/bake-gannet.mjs <path to Gannet_v05_full_cruise_mm.stl>
// STL axes (mm): +X nose, +Y left, +Z up. Output axes: +z nose, +y up, half-span = 1.
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const b = readFileSync(process.argv[2]), n = b.readUInt32LE(80), ids = new Map(), verts = [], tris = [];
for (let t = 0; t < n; t++) tris.push([0, 1, 2].map(k => {
  const o = 84 + 50 * t + 12 + 12 * k, v = [0, 4, 8].map(a => b.readFloatLE(o + a)), s = v.map(x => x.toFixed(2)).join();
  if (!ids.has(s)) { ids.set(s, verts.length); verts.push(v); }
  return ids.get(s);
}));
const p = verts.map((_, i) => i), find = a => { while (p[a] !== a) { p[a] = p[p[a]]; a = p[a]; } return a; };
for (const [a, c, d] of tris) { p[find(a)] = find(c); p[find(c)] = find(d); }
const parts = new Map();
for (const f of tris) { const r = find(f[0]); if (!parts.has(r)) parts.set(r, []); parts.get(r).push(f); }

const SPAN = 762.2, MID = -540, HUBS = [[-126, -420], [-126, 420], [-1041, -420], [-1041, 420]];
const paint = { hull: [250, 250, 246], orange: [250, 112, 52], dark: [58, 64, 68], blade: [42, 47, 51] };
const pos = [], nor = [], col = [], idx = [], seen = new Map(), log = {};
for (const f of parts.values()) {
  const pts = f.flat().map(i => verts[i]), lo = [0, 1, 2].map(a => Math.min(...pts.map(v => v[a]))), hi = [0, 1, 2].map(a => Math.max(...pts.map(v => v[a])));
  const mid = lo.map((x, a) => (x + hi[a]) / 2), outboard = Math.abs(mid[1]) > 300, wide = hi[1] - lo[1];
  let kind, hub = 0;
  if (f.length > 20000) kind = 'hull';
  else if (outboard && wide > 300) { kind = 'blade'; hub = 1 + HUBS.reduce((m, h, i) => (Math.hypot(h[0] - mid[0], h[1] - mid[1]) < Math.hypot(HUBS[m][0] - mid[0], HUBS[m][1] - mid[1]) ? i : m), 0); }
  else if (outboard) kind = hi[0] - lo[0] < 60 ? 'orange' : 'dark';
  else if (lo[0] < -870 && hi[0] < -740 || lo[0] < -940) kind = 'dark';       // rear thruster
  else if (lo[2] > 20 && hi[2] > 140) kind = 'fin';
  else { log.internal = (log.internal ?? 0) + 1; continue; }                    // electronics inside the hull: left out
  log[kind] = (log[kind] ?? 0) + 1;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap(i => [verts[i][1] / SPAN, verts[i][2] / SPAN, (verts[i][0] - MID) / SPAN]), 3));
  const c = toCreasedNormals(g, 0.75), P = c.attributes.position.array, N = c.attributes.normal.array;
  for (let i = 0; i < f.length * 3; i += 3) {
    const tri = [0, 1, 2].map(k => {
      const j = (i + k) * 3, a = [0, 1, 2].map(m => Math.round(P[j + m] * 32767)), m = [0, 1, 2].map(q => Math.round(N[j + q] * 126));
      const rgb = paint[kind === 'fin' ? 'hull' : kind], flag = kind === 'hull' ? 1 : kind === 'fin' ? 2 : 0, id = [...a, ...m, hub, ...rgb, flag].join();
      if (!seen.has(id)) { seen.set(id, pos.length / 4); pos.push(...a, 0); nor.push(...m, hub); col.push(...rgb, flag); }
      return seen.get(id);
    });
    if (new Set(tri).size === 3) idx.push(...tri);
  }
}
// Layout: vertex count, index count, positions (int16 x4), normals + propeller number (int8 x4), colour + surface type (uint8 x4), indices (uint16)
const nv = pos.length / 4; if (nv > 65535) throw new Error('too many vertices');
const out = Buffer.concat([Uint32Array.of(nv, idx.length), Int16Array.from(pos), Int8Array.from(nor), Uint8Array.from(col), Uint16Array.from(idx)].map(a => Buffer.from(a.buffer)));
writeFileSync('public/models/gannet.bin', out); console.log(log, { nv, tris: idx.length / 3, kb: Math.round(out.length / 1024) });
