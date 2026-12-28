// Realistic light and camera effects for the 3D island:
// soft shadows, drifting ground mist (height fog), light that glows through skin and leaves,
// shading in corners (ambient occlusion), focus blur (depth of field) and motion blur.
// The heavy screen effects can be switched off with the ✨ button (phones start with them off).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

// ---------- soft shadows: 12 rotated samples instead of 5, so shadow edges fade smoothly ----------
{
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  const start = chunk.indexOf('shadow = (\n\t\t\t\t\ttexture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi )');
  const end = chunk.indexOf(') * 0.2;', start);
  if (start >= 0 && end > start) {
    THREE.ShaderChunk.shadowmap_pars_fragment = chunk.slice(0, start)
      + 'shadow = 0.0;\n\t\t\t\t\tfor ( int i = 0; i < 12; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 12, phi ) * radius, shadowCoord.z ) );\n\t\t\t\t\tshadow *= 1.0 / 12.0;'
      + chunk.slice(end + ') * 0.2;'.length);
  } else console.warn('fx: soft shadow patch skipped (three.js changed)');
}

// ---------- volumetric ground mist: fog that is thicker low down and drifts in patches ----------
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogWorld;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  // world position from the view-space one (works in every shader that has fog, sprites included)
  vFogWorld = transpose( mat3( viewMatrix ) ) * ( mvPosition.xyz - viewMatrix[ 3 ].xyz );
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogWorld;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
  float fogHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float fogNoise( vec2 p ) {
    vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( fogHash( i ), fogHash( i + vec2( 1, 0 ) ), f.x ), mix( fogHash( i + vec2( 0, 1 ) ), fogHash( i + vec2( 1, 1 ) ), f.x ), f.y );
  }
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  // mist pools near the ground and water, in soft patches
  float mistH = exp( - max( vFogWorld.y + 0.4, 0.0 ) * 0.55 );
  float mistN = fogNoise( vFogWorld.xz * 0.06 ) * 0.65 + fogNoise( vFogWorld.xz * 0.17 + 3.1 ) * 0.35;
  float mist = 1.0 - exp( - vFogDepth * 0.0075 * mistH * ( 0.35 + 1.3 * mistN ) );
  fogFactor = clamp( max( fogFactor, mist ), 0.0, 1.0 );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`;

// ---------- light through skin, leaves and petals (subsurface scattering, the cheap way) ----------
// Wraps the sunlight around the shape and lets it glow through when the light is behind it.
export function translucent(material, color = '#ff6a4a', strength = 0.6) {
  if (!material || material.userData.sss) return material;
  material.userData.sss = true;
  const c = new THREE.Color(color);
  const col = `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, r) => {
    prev?.call(material, shader, r);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {
        vec3 sssL = directionalLights[ 0 ].direction;
        vec3 sssH = normalize( sssL + normal * 0.35 );
        float sssBack = pow( clamp( dot( geometryViewDir, - sssH ), 0.0, 1.0 ), 3.0 );
        float sssNL = dot( normal, sssL );
        float sssWrap = clamp( ( sssNL + 0.5 ) / 1.5, 0.0, 1.0 ) - clamp( sssNL, 0.0, 1.0 );
        reflectedLight.directDiffuse += diffuseColor.rgb * ${col} * ( sssBack + sssWrap * 0.5 ) * ${strength.toFixed(3)} * directionalLights[ 0 ].color;
      }
      #endif`);
  };
  const prevKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}sss${color}${strength}`;
  material.needsUpdate = true;
  return material;
}

// ---------- screen effects ----------
const quadVS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const depthFns = `
  #include <packing>
  uniform sampler2D tDepth;
  uniform float cameraNear, cameraFar, ortho;
  float sceneDepth(vec2 uv){ return texture2D(tDepth, uv).x; }
  float viewDist(vec2 uv){
    float d = sceneDepth(uv);
    return ortho > 0.5 ? -orthographicDepthToViewZ(d, cameraNear, cameraFar) : -perspectiveDepthToViewZ(d, cameraNear, cameraFar);
  }`;

class QuadPass extends Pass {
  constructor(fragmentShader, uniforms) {
    super();
    this.needsSwap = true;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null }, cameraNear: { value: 0.1 }, cameraFar: { value: 1000 }, ortho: { value: 0 },
        resolution: { value: new THREE.Vector2(1, 1) }, ...uniforms,
      },
      vertexShader: quadVS, fragmentShader, depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }
  setSize(w, h) { this.material.uniforms.resolution.value.set(w, h); }
  draw(renderer, writeBuffer, readBuffer, camera, depth) {
    const u = this.material.uniforms;
    u.tDiffuse.value = readBuffer.texture;
    u.tDepth.value = depth;
    u.cameraNear.value = camera.near; u.cameraFar.value = camera.far;
    u.ortho.value = camera.isOrthographicCamera ? 1 : 0;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() { this.material.dispose(); this.quad.dispose(); }
}

// focus blur: sharp at the magician the camera follows, softer in front and far behind
class FocusBlurPass extends QuadPass {
  constructor(fx) {
    super(`${depthFns}
      uniform sampler2D tDiffuse; uniform vec2 resolution; uniform float focus, range, strength;
      varying vec2 vUv;
      float coc(float z){ return clamp((abs(z - focus) - range) / max(z, 1.0) * 1.2, 0.0, 1.0); }
      void main(){
        float zc = viewDist(vUv);
        float c0 = coc(zc);
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        if (c0 < 0.01) { gl_FragColor = vec4(col, 1.0); return; }
        float maxR = strength * c0 * resolution.y / 1080.0;
        vec3 acc = col; float wsum = 1.0;
        for (int i = 0; i < 24; i++) {
          float fi = float(i) + 0.5;
          float r = sqrt(fi / 24.0) * maxR;
          float a = fi * 2.39996;
          vec2 uv = vUv + vec2(cos(a), sin(a)) * r / resolution;
          float w = coc(viewDist(uv)) + 0.15; // sharp things in front don't smear into the blur
          acc += texture2D(tDiffuse, uv).rgb * w; wsum += w;
        }
        gl_FragColor = vec4(acc / wsum, 1.0);
      }`, { focus: { value: 20 }, range: { value: 6 }, strength: { value: 5 } });
    this.fx = fx;
  }
  render(renderer, writeBuffer, readBuffer) {
    const cam = this.fx.camera;
    const u = this.material.uniforms;
    const want = this.fx.focusPoint ? cam.position.distanceTo(this.fx.focusPoint) : 25;
    u.focus.value += (want - u.focus.value) * 0.15;
    u.range.value = Math.max(4, u.focus.value * 0.5);
    this.draw(renderer, writeBuffer, readBuffer, cam, this.fx.depth());
  }
}

// motion blur: when the camera swings or slides, things smear along the way they move on screen
class MotionBlurPass extends QuadPass {
  constructor(fx) {
    super(`${depthFns}
      uniform sampler2D tDiffuse; uniform vec2 resolution; uniform mat4 invViewProj, prevViewProj; uniform float amount;
      varying vec2 vUv;
      void main(){
        float d = sceneDepth(vUv);
        vec4 ndc = vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
        vec4 wp = invViewProj * ndc; wp /= wp.w;
        vec4 prev = prevViewProj * wp; prev /= prev.w;
        vec2 vel = (vUv - (prev.xy * 0.5 + 0.5)) * amount;
        float len = length(vel * resolution);
        if (len < 1.0) { gl_FragColor = texture2D(tDiffuse, vUv); return; }
        vel *= min(1.0, 40.0 / len); // cap the smear
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 10; i++) {
          float t = float(i) / 9.0 - 0.5;
          acc += texture2D(tDiffuse, vUv - vel * t).rgb;
        }
        gl_FragColor = vec4(acc / 10.0, 1.0);
      }`, { invViewProj: { value: new THREE.Matrix4() }, prevViewProj: { value: new THREE.Matrix4() }, amount: { value: 0.5 } });
    this.fx = fx;
    this.prev = null;
    this.vp = new THREE.Matrix4();
  }
  render(renderer, writeBuffer, readBuffer, dt) {
    const cam = this.fx.camera;
    const u = this.material.uniforms;
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (!this.prev || this.prevCam !== cam) { this.prev = this.vp.clone(); this.prevCam = cam; }
    u.invViewProj.value.copy(this.vp).invert();
    u.prevViewProj.value.copy(this.prev);
    // same look whatever the frame rate: as if the shutter were open for half of a 1/60 s frame
    u.amount.value = 0.5 * Math.min(2, (1 / 60) / Math.max(dt || 1 / 60, 1 / 240));
    this.draw(renderer, writeBuffer, readBuffer, cam, this.fx.depth());
    this.prev.copy(this.vp);
  }
}

export class Effects {
  constructor(scene, camera, w, h) {
    this.scene = scene;
    this.camera = camera;
    this.focusPoint = null;
    this.enabled = true;
    this.view = 'board';
    // shading where things meet (ambient occlusion); it also gives a clean depth picture for the blurs
    this.ao = new GTAOPass(scene, camera, w, h);
    this.ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.6, thickness: 2, scale: 1.2, samples: 12 });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    this.ao.blendIntensity = 0.85;
    // painted cut-outs and see-through things don't shade the ground around them
    const hide = this.ao._overrideVisibility.bind(this.ao);
    this.ao._overrideVisibility = () => {
      hide();
      const cache = this.ao._visibilityCache;
      scene.traverse((o) => {
        if (!o.visible) return;
        if (o.isSprite) { o.visible = false; cache.push(o); return; }
        if (o.isMesh) {
          const m = Array.isArray(o.material) ? o.material[0] : o.material;
          if (m && (m.transparent || m.alphaTest > 0)) { o.visible = false; cache.push(o); }
        }
      });
    };
    this.focus = new FocusBlurPass(this);
    this.motion = new MotionBlurPass(this);
  }
  depth() { return this.ao.depthTexture; }
  passes() { return [this.ao, this.focus, this.motion]; }
  setCamera(cam) {
    if (cam === this.camera) return;
    this.camera = cam;
    this.ao.camera = cam;
  }
  setView(view) { this.view = view; this.apply(); }
  setEnabled(on) { this.enabled = on; this.apply(); }
  apply() {
    const on = this.enabled;
    this.ao.enabled = on;
    // the big overview and eye-level views keep everything sharp
    this.focus.enabled = on && this.view !== 'map' && this.view !== 'pov';
    this.motion.enabled = on;
  }
}
