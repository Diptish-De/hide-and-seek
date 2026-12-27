// The cartoon look: soft two-step shading, a bright rim and an ink outline.
import * as THREE from 'three';

/** Extra shader work for characters, passed to probeLit. */
export function people(s) {
  s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
  { vec3 base = diffuseColor.rgb; vec3 L = outgoingLight / max(base, vec3(0.02)); float l = dot(L, vec3(0.2126, 0.7152, 0.0722)); float lit = smoothstep(0.10, 0.62, l); // keep faces readable in the dark
    vec3 tint = clamp(L / max(l, 1e-3), 0.0, 1.8); float n = dot(normalize(vNormal), normalize(vec3(0.25, 0.75, 0.6))); float band = smoothstep(-0.45, 0.35, n);
    float level = mix(0.17, 1.02, pow(lit, 0.8)) * mix(0.62, 1.0, band); outgoingLight = base * mix(vec3(1.0), tint, 0.5) * level;
    float rim = pow(1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition))), 3.2); outgoingLight += (base * 0.6 + 0.25) * rim * (0.12 + 0.4 * lit); }
  #include <opaque_fragment>`);
}
people.key = 'people';
/** Ears, tails, hats and hems trail behind the body and swing back. aFlop says how loose each point is. */
const LOOSE = '#include <skinning_vertex>\n transformed += uFlop * aFlop; transformed.y -= dot(uFlop, uFlop) * aFlop * 0.6;';
export function floppy(flop) { const f = (s) => { people(s); s.uniforms.uFlop = flop; s.vertexShader = 'attribute float aFlop; uniform vec3 uFlop;\n' + s.vertexShader.replace('#include <skinning_vertex>', LOOSE); }; f.key = 'floppy'; return f; }

const ink = new THREE.ShaderMaterial({
  side: THREE.BackSide, uniforms: { uW: { value: 0.0042 }, uFlop: { value: new THREE.Vector3() } }, fog: false,
  vertexShader: `#include <common>
#include <skinning_pars_vertex>
uniform float uW; attribute float aFlop; uniform vec3 uFlop; void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  ${LOOSE}
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0); vec3 n = normalize(normalMatrix * objectNormal); float d = clamp(-mv.z, 0.6, 14.0); mv.xyz += n * uW * (0.6 + d * 0.2); mv.z -= 0.03; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: 'void main() { gl_FragColor = vec4(0.055, 0.032, 0.06, 1.0); }',
});
/** An ink line around a skinned character. */
export function outline(mesh, flop) { const m = ink.clone(); m.uniforms.uFlop = flop; const o = new THREE.SkinnedMesh(mesh.geometry, m); o.bind(mesh.skeleton, mesh.bindMatrix); o.frustumCulled = false; o.name = 'ink'; mesh.parent.add(o); o.position.copy(mesh.position); o.quaternion.copy(mesh.quaternion); o.scale.copy(mesh.scale); return o; }
