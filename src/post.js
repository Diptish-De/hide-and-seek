// Final image: ink lines around everything, lively colour, and soft contact shadows on desktop.
import * as THREE from 'three';
import { N8AOPass } from 'n8ao';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Picture-book colour: bright middle tones, strong hues, and highlights that go pale instead of clipping.
export const TONE = THREE.CustomToneMapping;
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { vec3 c = NeutralToneMapping( color * 0.92 ); float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); return clamp( mix( vec3( l ), c, 1.16 ), 0.0, 1.0 ); }');

// On any flat surface 1/distance changes evenly across the screen, so its second difference is zero except at edges and corners.
// Leaves and grass write less than 1 in alpha to ask for thinner ink.
const INK = `uniform sampler2D tDepth, tMask; uniform vec2 uPx; uniform vec2 uNF; uniform float uW;
  float iz(vec2 p){ float d = texture2D(tDepth, p).x; return (1. / uNF.x) + d * (1. / uNF.y - 1. / uNF.x); }
  float ink(vec2 uv){ float c = iz(uv); vec2 o = uPx * uW; float e = max(abs(iz(uv + vec2(o.x, 0.)) + iz(uv - vec2(o.x, 0.)) - 2. * c), abs(iz(uv + vec2(0., o.y)) + iz(uv - vec2(0., o.y)) - 2. * c));
    float z = 1. / c, px = uW * uPx.y; return smoothstep(2.2, 6.5, e / c / px) * mix(1., .25, smoothstep(6., 24., z)) * (1. - smoothstep(30., 60., z)) * texture2D(tMask, uv).a; }
  vec3 inked(vec3 c, float k){ return mix(c, c * vec3(.20, .13, .20), k * .88); }`;
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }';
const uniforms = () => ({ tDiffuse: { value: null }, tDepth: { value: null }, tMask: { value: null }, uPx: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2(0.05, 200) }, uW: { value: 1.2 }, uV: { value: 0.1 } });

export class Post {
  constructor(renderer, quality) { this.r = renderer; this.q = quality; }
  set(scene, camera) {
    this.scene = scene; this.camera = camera; this.composer?.dispose(); this.composer = null; this.target?.dispose(); this.target = null;
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()), W = Math.max(1, s.y / 800);
    if (this.q.ao) {
      const c = (this.composer = new EffectComposer(this.r, new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType })));
      c.setPixelRatio(1); c.setSize(s.x, s.y);
      const ao = new N8AOPass(scene, camera, s.x, s.y); Object.assign(ao.configuration, { aoRadius: 0.6, distanceFalloff: 0.6, intensity: 1.9, halfRes: true, gammaCorrection: false }); ao.setQualityMode('Medium'); ao.configuration.color = new THREE.Color('#2a1430');
      const line = (this.line = new ShaderPass({ uniforms: uniforms(), vertexShader: VERT, fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uV; ${INK} void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 d = vUv - .5; c.rgb = inked(c.rgb, ink(vUv)) * (1. - uV * smoothstep(.2, .8, dot(d,d)*1.7)); gl_FragColor = c; }` }));
      line.uniforms.uPx.value.set(1 / s.x, 1 / s.y); line.uniforms.uW.value = W; line.beauty = () => ao.beautyRenderTarget;
      c.addPass(ao); c.addPass(line); c.addPass(new OutputPass()); c.addPass(new SMAAPass());
    } else if (this.q.ink) {
      this.target = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType) });
      this.quad ??= new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: uniforms(), vertexShader: VERT, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; ${INK} void main(){ gl_FragColor = vec4(inked(texture2D(tDiffuse, vUv).rgb, ink(vUv)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
      const u = this.quad.material.uniforms; u.tDiffuse.value = this.target.texture; u.tDepth.value = this.target.depthTexture; u.tMask.value = this.target.texture; u.uPx.value.set(1 / s.x, 1 / s.y); u.uW.value = W;
    }
  }
  resize() { if (this.scene) this.set(this.scene, this.camera); }
  render() {
    const c = this.camera;
    if (this.composer) { const u = this.line.uniforms; const b = this.line.beauty(); u.tDepth.value = b.depthTexture; u.tMask.value = b.texture; u.uNF.value.set(c.near, c.far); this.composer.render(); }
    else if (this.target) { this.quad.material.uniforms.uNF.value.set(c.near, c.far); this.r.setRenderTarget(this.target); this.r.render(this.scene, c); this.r.setRenderTarget(null); this.quad.render(this.r); }
    else this.r.render(this.scene, c);
  }
}
