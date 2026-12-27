// Baked light volume: every material samples two 3D textures instead of using ambient and environment diffuse light.
import * as THREE from 'three';
import { loadBin } from './assets.js';

const blank = () => { const t = new THREE.Data3DTexture(new Uint16Array(4).fill(THREE.DataUtils.toHalfFloat(0.4)), 1, 1, 1); t.type = THREE.HalfFloatType; t.needsUpdate = true; return t; };

export const probe = {
  uPA: { value: blank() }, uPB: { value: blank() }, uPO: { value: new THREE.Vector3() }, uPS: { value: new THREE.Vector3(1, 1, 1) },
  uPH: { value: new THREE.Vector2(0.4, 0.4) }, uPGain: { value: 1 }, uPOut: { value: new THREE.Vector3(1, 1, 1) }, uPEdge: { value: 1 }, uPSpec: { value: 1 }, uPMood: { value: new THREE.Vector2(1.3, 0.55) },
  uWN: { value: 0 }, uWA: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uWB: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uWE: { value: Array.from({ length: 10 }, () => new THREE.Vector2()) }, uWD: { value: new THREE.Vector3(0, -1, 0) }, uWC: { value: new THREE.Color() },
};

export async function loadVolume(id) {
  const buf = await loadBin(`light/${id}.bin`);
  const [nx, ny, nz, x0, y0, z0, cell, cy, cz] = new Float32Array(buf, 0, 10), n = nx * ny * nz * 4;
  const make = (off) => {
    const t = new THREE.Data3DTexture(new Uint16Array(buf, off, n), nx, ny, nz);
    t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
  };
  probe.uPA.value.dispose(); probe.uPB.value.dispose();
  probe.uPA.value = make(40); probe.uPB.value = make(40 + n * 2);
  probe.uPS.value.set(1 / (nx * cell), 1 / (ny * cy), 1 / (nz * cz));
  probe.uPO.value.set(x0 - cell / 2, y0 - cy / 2, z0 - cz / 2);
  probe.uPH.value.set(cell * 0.5, cy * 0.45);
  return { data: new Uint16Array(buf, 40, n), nx, ny, nz, x0, y0, z0, cell, cy, cz };
}

const VERT_HEAD = 'varying vec3 vPP;\n#ifdef PROBE_OBJECT\nuniform vec3 uPCenter;\n#endif\n';
const VERT = `
  { vec4 pw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    pw = instanceMatrix * pw;
  #endif
  vPP = (modelMatrix * pw).xyz; }
`;
const FRAG_HEAD = `
varying vec3 vPP;
uniform highp sampler3D uPA; uniform highp sampler3D uPB; uniform vec3 uPO; uniform vec3 uPS; uniform vec2 uPH; uniform float uPGain; uniform vec3 uPOut; uniform float uPEdge; uniform float uPSpec; uniform vec2 uPMood;
uniform int uWN; uniform vec4 uWA[10]; uniform vec4 uWB[10]; uniform vec2 uWE[10]; uniform vec3 uWD; uniform vec3 uWC;
// Sun or moon through the windows: follow the light back to the wall and see whether it came through a pane.
float sunbeam(vec3 p) {
  float s = 0.0;
  for (int i = 0; i < 10; i++) {
    if (i >= uWN) break; vec4 a = uWA[i], b = uWB[i]; vec3 r = p - a.xyz; if (p.y < b.z - 0.04 || r.y > b.y + 0.02 || (p.x - uWE[i].x) * uWD.x > 0.0 || (p.z - uWE[i].y) * uWD.z > 0.0) continue;
    float t = a.w < 0.5 ? r.z / uWD.z : a.w < 1.5 ? r.x / uWD.x : r.y / uWD.y; if (t < 0.0) continue; r -= uWD * t;
    vec2 q = a.w < 0.5 ? r.xy : a.w < 1.5 ? r.zy : r.xz, h = b.xy, e = h - abs(q); if (min(e.x, e.y) < 0.0) continue;
    float f = 0.015 + t * 0.012; vec2 n = max(vec2(1.0), a.w > 1.5 ? floor(h * 1.1 + 0.5) : vec2(floor(h.x * 2.6 + 0.5), 2.0)), c = (q / h * 0.5 + 0.5) * n, g = min(fract(c), 1.0 - fract(c)) * 2.0 * h / n;
    s = max(s, smoothstep(0.0, f * 2.0, min(e.x, e.y)) * smoothstep(0.025 - f * 0.5, 0.025 + f, min(g.x, g.y)));
  }
  return s;
}
`;
const FRAG = `
{
  vec3 gN = inverseTransformDirection(normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), viewMatrix);
  #ifdef FLAT_SHADED
    gN = inverseTransformDirection(normal, viewMatrix);
  #endif
  vec3 wN = inverseTransformDirection(normal, viewMatrix);
  vec3 pc = (vPP + gN * uPH.xyx - uPO) * uPS;
  vec3 pA = texture(uPA, pc).rgb * uPGain; vec3 pD = texture(uPB, pc).rgb * uPGain;
  { vec3 q = max(-pc, pc - 1.0) / uPS; float o = smoothstep(uPEdge * 0.6, uPEdge, max(q.x, max(q.y, q.z))); pA = mix(pA, uPOut, o); pD = mix(pD, vec3(0.0, 0.35, 0.0) * dot(uPOut, vec3(0.333)), o); }
  float pL = max(1e-4, dot(pA, vec3(0.2126, 0.7152, 0.0722)));
  { float k = uPMood.x * pow(pL, uPMood.y); pA = mix(vec3(1.0), pA / pL, 0.4) * k; pD *= k / pL; pL = k; } // picture-book light: gentler shadows, less coloured lamps
  vec3 pd = pD / pL;
  float wrap = dot(pd, wN);
  irradiance = pA * max(0.06, 1.0 + wrap);
  if (uWN > 0) { float f = smoothstep(0.03, 0.3, -dot(wN, uWD)); if (f > 0.0) irradiance += uWC * f * sunbeam(vPP); }
  #if defined(USE_ENVMAP) && defined(STANDARD)
    iblIrradiance = vec3(0.0);
    radiance *= clamp(pL * 1.6, 0.0, 1.5) * (pA / pL);
  #endif
  // Highlight from the dominant direction of the baked light.
  float pk = clamp(length(pd) * 0.5, 0.0, 1.0);
  if (uPSpec > 0.0 && pk > 0.05) {
    vec3 lv = normalize((viewMatrix * vec4(pd, 0.0)).xyz);
    float nl = saturate(dot(normal, lv));
    vec3 h = normalize(lv + geometryViewDir); float nh = saturate(dot(normal, h)), vh = saturate(dot(geometryViewDir, h)), nv = saturate(dot(normal, geometryViewDir));
    float a2 = pow(max(material.roughness, 0.16), 4.0); float dg = nh * nh * (a2 - 1.0) + 1.0;
    float D = a2 / (3.1416 * dg * dg); float V = 0.5 / max(0.05, mix(2.0 * nl * nv, nl + nv, sqrt(a2)));
    vec3 F = material.specularColor + (1.0 - material.specularColor) * pow(1.0 - vh, 5.0);
    reflectedLight.directSpecular += pA * 4.0 * pk * nl * min(D * V, 12.0) * F * uPSpec;
  }
}
`;

/** Makes a standard material use the baked volume. */
export function probeLit(mat, extra) {
  if (mat.userData.probe) return mat;
  mat.userData.probe = true;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, probe);
    s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n${VERT}`);
    s.fragmentShader = FRAG_HEAD + s.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${FRAG}`);
    extra?.(s);
  };
  mat.customProgramCacheKey = () => 'probe' + (extra ? extra.key ?? extra.toString().length : '');
  return mat;
}
