// "Cartoon" style: the 3D world drawn like a hand-painted picture book.
//  1. Materials switch to flat toon shading (a few painted bands of light instead of smooth realism).
//  2. A post pass draws wobbly ink outlines from the depth buffer and colour edges,
//     and lays the picture on a sheet of paper (grain + soft fibres).
// Everything can be switched back to the realistic look at any time.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// three painted bands: shadow, mid, light
function bandTexture() {
  const data = new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(data, 3, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}
const BANDS = bandTexture();

const CONVERT = new Set(['MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial']);
const KEEP = ['map', 'color', 'emissive', 'emissiveMap', 'emissiveIntensity', 'transparent', 'opacity', 'alphaTest', 'alphaMap',
  'side', 'vertexColors', 'fog', 'depthWrite', 'depthTest',
  'name', 'visible', 'toneMapped', 'blending', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'flatShading'];

const toonCache = new WeakMap(); // original material -> toon material

function toToon(m) {
  if (!m || !CONVERT.has(m.type)) return m;
  let t = toonCache.get(m);
  if (t) return t;
  t = new THREE.MeshToonMaterial({ gradientMap: BANDS });
  for (const k of KEEP) {
    if (m[k] === undefined) continue;
    if (m[k] && m[k].isColor) t[k].copy(m[k]);
    else if (m[k] && m[k].isVector2) t[k].copy(m[k]);
    else t[k] = m[k];
  }
  // painted colours are a touch brighter and richer than real ones
  if (t.color) t.color.offsetHSL(0, 0.06, 0.02);
  if (m.userData.toonLift) t.color.multiplyScalar(m.userData.toonLift);
  if (m.userData.toonTint) t.color.multiply(new THREE.Color(m.userData.toonTint));
  if (m.onBeforeCompile) { t.onBeforeCompile = m.onBeforeCompile; t.customProgramCacheKey = m.customProgramCacheKey; }
  t.userData.toonOf = m;
  toonCache.set(m, t);
  return t;
}

function swap(obj, on) {
  if (!obj.isMesh || obj.userData.noToon) return;
  const conv = (m) => (on ? toToon(m) : (m && m.userData.toonOf) || m);
  obj.material = Array.isArray(obj.material) ? obj.material.map(conv) : conv(obj.material);
}

// ---------- ink + paper post pass ----------
const inkShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    resolution: { value: new THREE.Vector2(1, 1) },
    cameraNear: { value: 0.1 },
    cameraFar: { value: 1000 },
    ortho: { value: 0 },
    time: { value: 0 },
    px: { value: 1 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    #include <packing>
    uniform sampler2D tDiffuse, tDepth;
    uniform vec2 resolution;
    uniform float cameraNear, cameraFar, ortho, time, px;
    varying vec2 vUv;

    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float viewZ(vec2 uv){
      float d = texture2D(tDepth, uv).x;
      float z = ortho > 0.5 ? orthographicDepthToViewZ(d, cameraNear, cameraFar) : perspectiveDepthToViewZ(d, cameraNear, cameraFar);
      return -z;
    }
    float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }

    void main(){
      // the pen wobbles a little, and re-draws a few times a second like a flip-book
      float frame = floor(time * 4.0);
      vec2 wob = (vec2(noise(vUv * 90.0 + frame * 7.1), noise(vUv * 90.0 + 31.0 + frame * 3.7)) - 0.5) * 2.2 / resolution;
      vec2 uv = vUv + wob;
      vec2 o = px * 2.3 / resolution;

      float zc = viewZ(uv);
      float zl = viewZ(uv - vec2(o.x, 0.0)), zr = viewZ(uv + vec2(o.x, 0.0));
      float zd = viewZ(uv - vec2(0.0, o.y)), zu = viewZ(uv + vec2(0.0, o.y));
      // a big jump in depth means an object's silhouette
      float dz = (abs(zl - zc) + abs(zr - zc) + abs(zd - zc) + abs(zu - zc)) / max(zc, 0.5);
      float edgeDepth = smoothstep(0.025, 0.08, dz);
      // second-derivative edges catch creases (tile rims, folds)
      float crease = abs(zl + zr - 2.0 * zc) + abs(zd + zu - 2.0 * zc);
      edgeDepth = max(edgeDepth, smoothstep(0.018, 0.05, crease / max(zc, 0.5)) * 0.6);

      vec3 c = texture2D(tDiffuse, vUv).rgb;
      // flatten busy textures into painted patches: average a small cross, then posterize the brightness
      vec3 avg = (c + texture2D(tDiffuse, vUv + vec2(o.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(o.x, 0.0)).rgb
        + texture2D(tDiffuse, vUv + vec2(0.0, o.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, o.y)).rgb) / 5.0;
      float L = max(lum(avg), 1e-3);
      float Lq = (floor(L * 7.0) + smoothstep(0.35, 0.65, fract(L * 7.0))) / 7.0;
      Lq = max(Lq, L * 0.8); // never crush dark colours to black
      // keep every pixel's own detail sharp; only its brightness is snapped to paint bands
      c = c * mix(1.0, Lq / L, 0.7);
      // a touch more saturated, like poster paint
      c = mix(vec3(lum(c)), c, 1.18);
      float ll = lum(texture2D(tDiffuse, uv - vec2(o.x, 0.0)).rgb), lr = lum(texture2D(tDiffuse, uv + vec2(o.x, 0.0)).rgb);
      float ld = lum(texture2D(tDiffuse, uv - vec2(0.0, o.y)).rgb), lu = lum(texture2D(tDiffuse, uv + vec2(0.0, o.y)).rgb);
      float edgeCol = smoothstep(0.16, 0.34, abs(ll - lr) + abs(ld - lu)) * 0.55;

      // far away lines fade, like a lighter pencil in the distance
      float fade = 1.0 - smoothstep(60.0, 160.0, zc);
      // pen pressure varies along the stroke
      float pressure = 0.75 + 0.25 * noise(vUv * resolution / 18.0);
      float ink = clamp(max(edgeDepth, edgeCol) * fade * pressure, 0.0, 1.0);

      // ink takes a deep shade of the colour under it, not flat black
      vec3 inkCol = c * 0.12 + vec3(0.06, 0.035, 0.05);
      c = mix(c, inkCol, ink * 0.95);
      // painted night grade: shadows lean blue-grey, lit places lean warm
      float lg = lum(c);
      c *= mix(vec3(0.78, 0.84, 1.08), vec3(1.08, 0.98, 0.86), smoothstep(0.15, 0.7, lg));
      c = mix(vec3(lum(c)), c, 0.9);

      // paper: fine grain plus soft fibres, and slightly warm
      vec2 pp = vUv * resolution / px;
      float grain = hash(floor(pp)) - 0.5;
      float fibre = noise(pp * vec2(0.03, 0.25)) * noise(pp * vec2(0.22, 0.02)) - 0.25;
      c *= 1.0 + grain * 0.05 + fibre * 0.08;
      c = mix(c, c * vec3(1.03, 1.0, 0.94), 0.6);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

class InkPass extends Pass {
  constructor(camera) {
    super();
    this.camera = camera;
    this.needsSwap = true;
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(inkShader.uniforms),
      vertexShader: inkShader.vertexShader,
      fragmentShader: inkShader.fragmentShader,
    });
    this.quad = new FullScreenQuad(this.material);
  }
  setSize(w, h) { this.material.uniforms.resolution.value.set(w, h); }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.material.uniforms;
    u.tDiffuse.value = readBuffer.texture;
    u.tDepth.value = readBuffer.depthTexture;
    u.cameraNear.value = this.camera.near;
    u.cameraFar.value = this.camera.far;
    u.ortho.value = this.camera.isOrthographicCamera ? 1 : 0;
    u.time.value = performance.now() / 1000;
    u.px.value = renderer.getPixelRatio();
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() { this.material.dispose(); this.quad.dispose(); }
}

export class Toon {
  constructor(scene) {
    this.scene = scene;
    this.enabled = false;
    this.pass = null;
    this.tick = 0;
    // toon materials ignore the sky's reflected light, so add soft fill light to keep shadows colourful
    this.fill = new THREE.HemisphereLight('#c8d0ff', '#4a5a5a', 1.4);
    this.fill.visible = false;
    scene.add(this.fill);
  }
  // the pass must be added right after the RenderPass (it needs that pass's depth)
  makePass(camera) {
    this.pass = new InkPass(camera);
    this.pass.enabled = this.enabled;
    return this.pass;
  }
  setEnabled(on) {
    this.enabled = on;
    if (this.pass) this.pass.enabled = on;
    this.fill.visible = on;
    // painted shadows are soft washes, not black holes
    this.scene.traverse((o) => {
      if (o.isLight && o.castShadow && o.shadow) {
        if (o.userData.shadowI === undefined) o.userData.shadowI = o.shadow.intensity ?? 1;
        o.shadow.intensity = on ? 0.45 : o.userData.shadowI;
      }
      swap(o, on);
    });
  }
  // new things (pieces, effects) appear during play: convert them now and then
  update(camera) {
    if (this.pass) this.pass.camera = camera;
    if (!this.enabled || ++this.tick % 20) return;
    this.scene.traverse((o) => swap(o, true));
  }
}
