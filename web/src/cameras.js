// Camera views: 3D (chase), Follow (over the shoulder), Board (whole table), Map (3D map from above), POV (eye level).
// Plus a short 'cinema' shot when an item hits someone.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const VIEWS = ['3d', 'follow', 'board', 'map', 'pov'];

export class CameraRig {
  constructor(world, dom) {
    this.world = world;
    this.dom = dom;
    const aspect = dom.clientWidth / dom.clientHeight || 1;
    this.persp = new THREE.PerspectiveCamera(50, aspect, 0.1, 1000);
    this.controls = new OrbitControls(this.persp, dom);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.focus = world.center.clone();
    this.focusDir = new THREE.Vector3(1, 0, 0);
    this.lookAhead = world.center.clone();
    this.view = null;
    this.transition = null;
    this.povYaw = 0;
    this.povPitch = 0;
    this.setupPovDrag();
    this.setView('3d', true);
  }

  get camera() { return this.persp; }

  setupPovDrag() {
    let down = null;
    this.dom.addEventListener('pointerdown', (e) => { if (this.view === 'pov' || this.view === 'follow') down = { x: e.clientX, y: e.clientY, yaw: this.povYaw, pitch: this.povPitch }; });
    window.addEventListener('pointermove', (e) => {
      if (!down || (this.view !== 'pov' && this.view !== 'follow')) return;
      this.povYaw = down.yaw - (e.clientX - down.x) * 0.006;
      this.povPitch = THREE.MathUtils.clamp(down.pitch - (e.clientY - down.y) * 0.004, -0.6, 0.5);
    });
    window.addEventListener('pointerup', () => { down = null; });
    // follow view: mouse wheel moves the camera closer or further
    this.dom.addEventListener('wheel', (e) => {
      if (this.view !== 'follow') return;
      this.followDist = THREE.MathUtils.clamp((this.followDist || 7.5) * (e.deltaY > 0 ? 1.12 : 0.89), 3.5, 18);
    }, { passive: true });
  }

  setView(view, instant = false) {
    if (view === this.view) {
      if (view === '3d' || view === 'board') this.recenter();
      return;
    }
    const prev = this.view;
    this.view = view;
    this.world.setMapMode(view === 'map');
    this.controls.enabled = view === '3d' || view === 'board' || view === 'map';
    this.povYaw = 0;
    this.povPitch = 0;

    const c = this.controls;
    // map: drag to slide the map, right-drag / two fingers to tilt and turn
    c.mouseButtons = view === 'map'
      ? { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
      : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    c.touches = view === 'map' ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE } : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    c.screenSpacePanning = view !== 'map';
    if (view === 'map') {
      c.minDistance = 18; c.maxDistance = 170;
      c.minPolarAngle = 0.05; c.maxPolarAngle = 0.95;
      c.enablePan = true;
    } else if (view === '3d') {
      c.minDistance = 6; c.maxDistance = 70;
      c.minPolarAngle = 0.15; c.maxPolarAngle = 1.32;
      c.enablePan = false;
    } else if (view === 'board') {
      c.minDistance = 30; c.maxDistance = 220;
      c.minPolarAngle = 0.05; c.maxPolarAngle = 1.15;
      c.enablePan = true;
    }
    const from = { pos: this.persp.position.clone(), target: c.target.clone() };
    const to = this.goal(view);
    if (instant || prev === null) {
      this.persp.position.copy(to.pos);
      c.target.copy(to.target);
    } else {
      this.transition = { from, to, t: 0, dur: 0.9, fixed: view === 'map' };
    }
  }

  recenter() {
    const to = this.goal(this.view);
    this.transition = { from: { pos: this.persp.position.clone(), target: this.controls.target.clone() }, to, t: 0, dur: 0.6 };
  }

  goal(view) {
    const w = this.world;
    // portrait phones see less sideways, so pull back
    const aspect = this.persp.aspect || 1;
    const far = aspect < 1 ? Math.min(2.2, 0.75 / aspect) : 1;
    if (view === 'map') {
      const d = w.radius * 1.25 * far;
      return { pos: new THREE.Vector3(w.center.x, d * 1.35, w.center.z + d * 0.45), target: w.center.clone() };
    }
    if (view === 'board') {
      const d = w.radius * 1.55 * far;
      return { pos: new THREE.Vector3(w.center.x, d * 0.95, w.center.z + d * 0.75), target: w.center.clone() };
    }
    if (view === '3d') {
      const k = aspect < 1 ? 1.45 : 1;
      const back = this.focusDir.clone().multiplyScalar(-9 * k);
      return { pos: this.focus.clone().add(back).add(new THREE.Vector3(0, 13 * k, 0)), target: this.focus.clone() };
    }
    if (view === 'pov') {
      return { pos: this.povPos(), target: this.lookAhead.clone() };
    }
    if (view === 'follow') {
      return { pos: this.followPos(), target: this.followTarget() };
    }
    return { pos: this.persp.position.clone(), target: this.controls.target.clone() };
  }

  // close behind the wizard's shoulder, like a third-person adventure game
  followPos() {
    // a bit further back and higher so you see the road ahead; the mouse wheel changes the distance
    const d = this.followDist || 7.5;
    const back = this.focusDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.povYaw).multiplyScalar(-d);
    const side = new THREE.Vector3(-this.focusDir.z, 0, this.focusDir.x).multiplyScalar(d * 0.12);
    return this.focus.clone().add(back).add(side).add(new THREE.Vector3(0, d * 0.55 + this.povPitch * d * 0.6, 0));
  }

  followTarget() {
    return this.focus.clone().addScaledVector(this.focusDir, 2.5).add(new THREE.Vector3(0, 1.3, 0));
  }

  povPos() {
    return this.focus.clone().addScaledVector(this.focusDir, 0.15).add(new THREE.Vector3(0, 1.55, 0)); // wizard's eyes
  }

  // Where the action is: called by the game whenever the current wizard moves.
  setFocus(pos, dir, lookAhead) {
    const delta = pos.clone().sub(this.focus);
    this.focus.copy(pos);
    if (dir && dir.lengthSq() > 0) this.focusDir.copy(dir).setY(0).normalize();
    if (lookAhead) this.lookAhead.copy(lookAhead);
    if (this.view === '3d' && !this.transition) {
      // move camera with the wizard, keeping the angle the player chose
      this.followDelta = (this.followDelta || new THREE.Vector3()).add(delta);
    }
  }

  resize(w, h) {
    this.persp.aspect = w / h;
    this.persp.updateProjectionMatrix();
  }

  // Short shot of an item hitting a wizard: camera swings in beside the target.
  startCinema(targetPos, fromPos) {
    if (!this.cinema) this.saved = { pos: this.persp.position.clone(), target: this.controls.target.clone() };
    const t = targetPos.clone();
    const away = fromPos && fromPos.distanceToSquared(t) > 0.5 ? fromPos.clone().sub(t).setY(0).normalize() : this.focusDir.clone().negate();
    const side = new THREE.Vector3(-away.z, 0, away.x);
    const pos = t.clone().addScaledVector(away, 4.2).addScaledVector(side, 2.6).add(new THREE.Vector3(0, 2.8, 0));
    this.cinema = { pos, target: t.clone().add(new THREE.Vector3(0, 1.1, 0)) };
    this.transition = null;
    this.controls.enabled = false;
  }

  endCinema() {
    if (!this.cinema) return;
    this.cinema = null;
    this.controls.enabled = this.view === '3d' || this.view === 'board' || this.view === 'map';
    const from = { pos: this.persp.position.clone(), target: this.controls.target.clone() };
    if (this.view === 'follow' || this.view === 'pov') return; // update() glides back by itself
    const to = this.view === '3d' ? this.goal('3d') : this.saved;
    this.transition = { from, to, t: 0, dur: 0.9, fixed: true };
  }

  update(dt) {
    const c = this.controls;
    if (this.cinema) {
      const k = Math.min(1, dt * 3.2);
      this.persp.position.lerp(this.cinema.pos, k);
      c.target.lerp(this.cinema.target, k);
      this.persp.lookAt(c.target);
      return;
    }
    if (this.transition) {
      const tr = this.transition;
      tr.t += dt;
      // keep the goal live so it tracks a moving wizard
      if (!tr.fixed) tr.to = this.goal(this.view);
      const k = Math.min(1, tr.t / tr.dur);
      const e = 1 - (1 - k) ** 3;
      this.persp.position.lerpVectors(tr.from.pos, tr.to.pos, e);
      c.target.lerpVectors(tr.from.target, tr.to.target, e);
      if (k >= 1) { this.transition = null; this.followDelta = null; }
    } else if (this.view === '3d' && this.followDelta) {
      // glide toward the wizard
      const step = this.followDelta.clone().multiplyScalar(Math.min(1, dt * 5));
      this.persp.position.add(step);
      c.target.add(step);
      this.followDelta.sub(step);
      if (this.followDelta.lengthSq() < 1e-5) this.followDelta = null;
    } else if (this.view === 'follow') {
      this.persp.position.lerp(this.followPos(), Math.min(1, dt * 2.4));
      c.target.lerp(this.followTarget(), Math.min(1, dt * 3));
    } else if (this.view === 'pov') {
      const pos = this.povPos();
      this.persp.position.lerp(pos, Math.min(1, dt * 6));
      const dir = this.lookAhead.clone().sub(this.persp.position);
      dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.povYaw);
      const target = this.persp.position.clone().add(dir);
      target.y += this.povPitch * dir.length();
      c.target.lerp(target, Math.min(1, dt * 6));
    }
    if (this.view === 'pov' || this.view === 'follow') {
      this.persp.lookAt(c.target);
    } else {
      c.update();
    }
  }
}
