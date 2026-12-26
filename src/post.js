// Final image: ambient occlusion and a light grade on desktop, straight to screen on phones.
import * as THREE from 'three';
import { N8AOPass } from 'n8ao';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// AgX with some life put back: a little more contrast and saturation.
export const TONE = THREE.CustomToneMapping;
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { vec3 c = AgXToneMapping( color ); float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); c = max( mix( vec3( l ), c, 1.34 ), 0.0 ); return pow( c, vec3( 1.16 ) ) * 1.1; }');

const Grade = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uV: { value: 0.22 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT, uV;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uT) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 d = vUv - .5; c.rgb *= 1. - uV * smoothstep(.18, .75, dot(d,d)*1.7); c.rgb += (h(gl_FragCoord.xy) - .5) * .022; gl_FragColor = c; }`,
};

export class Post {
  constructor(renderer, quality) { this.r = renderer; this.q = quality; }
  set(scene, camera) {
    this.scene = scene; this.camera = camera; this.composer?.dispose(); this.composer = null;
    if (!this.q.ao) return;
    const s = this.r.getDrawingBufferSize(new THREE.Vector2());
    const c = (this.composer = new EffectComposer(this.r, new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType })));
    c.setPixelRatio(1); c.setSize(s.x, s.y);
    const ao = new N8AOPass(scene, camera, s.x, s.y); Object.assign(ao.configuration, { aoRadius: 0.7, distanceFalloff: 0.6, intensity: 2.6, halfRes: true, gammaCorrection: false }); ao.setQualityMode('Medium'); ao.configuration.color = new THREE.Color('#0b0907');
    c.addPass(ao); c.addPass(new OutputPass()); c.addPass(new SMAAPass()); this.grade = new ShaderPass(Grade); c.addPass(this.grade);
  }
  resize() { if (this.scene) this.set(this.scene, this.camera); }
  render(t) { if (this.composer) { this.grade.uniforms.uT.value = t % 10; this.composer.render(); } else this.r.render(this.scene, this.camera); }
}
