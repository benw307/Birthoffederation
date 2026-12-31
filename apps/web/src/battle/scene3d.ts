// The 3D view (docs/mocks/battle3d): the ships as BotF2's renders on a disc with the three range bands, a planet
// behind, and a radar. It draws only while something is moving. It reads the picture it is given and decides nothing.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RINGS, leftSide } from './layout.ts';
import type { Layout, Marks, Placed } from './layout.ts';
import type { BattleFx } from '../../../../packages/worker/src/protocol.ts';

export type CameraView = 'reset' | 'top' | 'chase' | 'reverse' | 'from' | 'towards';
export type SceneOptions = { canvas: HTMLCanvasElement; radar: HTMLCanvasElement; labels: HTMLElement; reduced: () => boolean; onPick: (ref: number) => void };

const SIDE_COLOR = ['#4ade80', '#ff6b57'];
const MAX_SHOTS = 48;
type Unit = { sprite: any; line: any; mark: any; ring: any; placed: Placed };
type Tween = { start: number; dur: number; step: (p: number) => void; done?: () => void };
const ease = (t: number) => t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;

export class Scene3D {
  private o: SceneOptions;
  private renderer: any;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 1, 0.5, 3000);
  private controls: any;
  private units = new Map<number, Unit>();
  private dead = new Set<number>();
  private textures = new Map<string, any>();
  private effects = new Set<any>();
  private tweens: Tween[] = [];
  private raf = 0;
  private view: CameraView = 'reset';
  private at: Layout = { ships: new Map(), groups: [], reach: 40 };
  private marks: Marks = { own: new Set(), target: new Set() };
  private viewer = 0;
  private planet: any = null;
  private planetUrl = '';
  private width = 1;
  private height = 1;
  private cleanup: (() => void)[] = [];
  private labelEls: HTMLElement[] = [];
  private v = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private lineGeo: any;
  private ringGeo: any;
  private squareGeo: any;
  private selectGeo: any;
  private beamGeo = new THREE.CylinderGeometry(0.16, 0.16, 1, 6, 1, true);
  private shieldGeo = new THREE.SphereGeometry(1, 16, 12);
  private glow: any;
  private disposed = false;
  /** Frames drawn, for the browser checks. */
  frames = 0;

  /** Throws where there is no WebGL; the caller then draws the 2D view. */
  constructor(o: SceneOptions) {
    this.o = o;
    this.renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.controls = new OrbitControls(this.camera, o.canvas);
    this.controls.enableDamping = false;
    this.controls.enablePan = false;
    this.controls.minDistance = 18;
    this.controls.maxDistance = 600;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.addEventListener('change', () => this.kick());
    // a drag of the camera is no longer one of the named views
    this.controls.addEventListener('start', () => { this.tweens = this.tweens.filter(t => t.dur !== CAMERA_MS); });
    this.build();
    this.listen();
  }

  private build() {
    // stars from a small fixed generator, so no clock or chance is involved
    let s = 99;
    const r = () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9E3779B9 | 0) >>> 0) / 4294967296;
    const n = 1200, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1, th = r() * Math.PI * 2, rad = 900 + r() * 400, q = Math.sqrt(1 - u * u);
      pos.set([rad * q * Math.cos(th), rad * u, rad * q * Math.sin(th)], i * 3);
    }
    const stars = new THREE.BufferGeometry();
    stars.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.scene.add(new THREE.Points(stars, new THREE.PointsMaterial({ size: 1.5, color: '#cfdcff', sizeAttenuation: false })));
    this.scene.add(new THREE.AmbientLight('#8090b0', 1.2));
    const sun = new THREE.DirectionalLight('#ffd7b0', 2.2);
    sun.position.set(-200, 120, 160);
    this.scene.add(sun);
    const grid = new THREE.PolarGridHelper(72, 16, 6, 72, '#1b2b52', '#13203d');
    grid.material.transparent = true;
    grid.material.opacity = 0.5;
    this.scene.add(grid);
    RINGS.forEach((radius, i) => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.25, radius + 0.25, 128),
        new THREE.MeshBasicMaterial({ color: ['#3f6fc0', '#6f9be0', '#b9d4ff'][i], transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      this.scene.add(ring);
    });
    this.lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -1, 0)]);
    // a circle for one side and a square for the other, so the sides differ by shape as well as color
    this.ringGeo = new THREE.RingGeometry(1.2, 1.7, 24);
    this.squareGeo = new THREE.RingGeometry(1.3, 2, 4);
    this.selectGeo = new THREE.RingGeometry(2.6, 3.3, 24);
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!, grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,170,80,.7)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    this.glow = new THREE.CanvasTexture(c);
    this.glow.colorSpace = THREE.SRGBColorSpace;
  }

  private listen() {
    const el = this.o.canvas;
    let x = 0, y = 0;
    const down = (e: PointerEvent) => { x = e.clientX; y = e.clientY; };
    // a tap, not the end of a drag
    const up = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - x, e.clientY - y) > 8) return;
      const box = el.getBoundingClientRect(), px = e.clientX - box.x, py = e.clientY - box.y;
      let best = 0, near = 30, found = false;
      for (const [ref, u] of this.units) {
        this.v.copy(u.sprite.position).project(this.camera);
        const d = Math.hypot((this.v.x + 1) / 2 * box.width - px, (1 - this.v.y) / 2 * box.height - py);
        if (this.v.z < 1 && d < near) { near = d; best = ref; found = true; }
      }
      if (found) this.o.onPick(best);
    };
    const lost = (e: Event) => e.preventDefault(), back = () => this.kick();
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('webglcontextlost', lost);
    el.addEventListener('webglcontextrestored', back);
    const resize = new ResizeObserver(() => this.resize());
    resize.observe(el.parentElement!);
    this.cleanup.push(() => {
      resize.disconnect();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('webglcontextlost', lost);
      el.removeEventListener('webglcontextrestored', back);
    });
    this.resize();
  }

  private resize() {
    const box = this.o.canvas.parentElement!;
    const w = Math.max(1, box.clientWidth), h = Math.max(1, box.clientHeight);
    if (w === this.width && h === this.height) return;
    const turned = (w < h) !== (this.width < this.height);
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // on a phone held upright the picture runs under the header, so the middle of the field sits lower
    if (this.o.canvas.closest('.battle.phone.tall')) this.camera.setViewOffset(w, h, 0, -34, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    if (turned || this.view !== 'free' as CameraView) this.setView(this.view, false);
    this.kick();
  }

  private texture(url: string, mirrored: boolean) {
    const key = `${mirrored ? '-' : ''}${url}`;
    let t = this.textures.get(key);
    if (!t) {
      t = new THREE.TextureLoader().load(url, () => this.kick());
      t.colorSpace = THREE.SRGBColorSpace;
      if (mirrored) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; }
      this.textures.set(key, t);
    }
    return t;
  }

  private make(p: Placed): Unit {
    const mine = p.side === leftSide(this.viewer), color = SIDE_COLOR[mine ? 0 : 1];
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ ...p.url ? { map: this.texture(p.url, !mine) } : { color }, transparent: true, depthWrite: false }));
    // on a phone the ships are drawn larger, or they are only specks
    const size = p.size * (Math.min(this.width, this.height) < 500 ? 1.45 : 1.15);
    sprite.scale.set(size, size * 167 / 200, 1);
    const line = new THREE.Line(this.lineGeo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.3 }));
    const flat = (geo: any, c: string, opacity: number) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      return m;
    };
    const mark = flat(mine ? this.ringGeo : this.squareGeo, color, 0.75);
    if (!mine) mark.rotation.z = Math.PI / 4;
    const ring = flat(this.selectGeo, '#ffe27a', 0.95);
    ring.visible = false;
    this.scene.add(sprite, line, mark, ring);
    return { sprite, line, mark, ring, placed: p };
  }

  private put(u: Unit, x: number, y: number, z: number) {
    u.sprite.position.set(x, y, z);
    u.line.position.set(x, y, z);
    u.line.scale.y = y;
    u.mark.position.set(x, 0.05, z);
    u.ring.position.set(x, 0.1, z);
  }

  private drop(u: Unit) {
    this.scene.remove(u.sprite, u.line, u.mark, u.ring);
    for (const o of [u.sprite, u.line, u.mark, u.ring]) o.material.dispose();
  }

  private planetAt(url: string) {
    if (url === this.planetUrl) return;
    this.planetUrl = url;
    if (this.planet) { this.scene.remove(this.planet); this.planet.geometry.dispose(); this.planet.material.map?.dispose(); this.planet.material.dispose(); this.planet = null; }
    if (!url) return;
    const map = new THREE.TextureLoader().load(url, () => this.kick());
    map.colorSpace = THREE.SRGBColorSpace;
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(80, 48, 32), new THREE.MeshStandardMaterial({ map, roughness: 1 }));
    this.planet.position.set(60, -90, -260);
    this.scene.add(this.planet);
  }

  /** Shows a new picture. With `fx`, the round that led to it is played: ships move, then fire. */
  show(at: Layout, viewer: number, planet: string, fx: BattleFx[] | null) {
    const reduced = this.o.reduced(), moving = !!fx && !reduced, before = this.at.reach;
    if (viewer !== this.viewer) { for (const u of this.units.values()) this.drop(u); this.units.clear(); }
    this.viewer = viewer;
    this.at = at;
    this.planetAt(planet);
    this.clearEffects();
    this.tweens = this.tweens.filter(t => t.dur === CAMERA_MS);
    this.dead.clear();
    for (const e of fx ?? []) if (e.k === 'kill') this.dead.add(e.from);
    // ships that are gone: kept until they are seen to explode, else taken away at once
    for (const [ref, u] of this.units) if (!at.ships.has(ref) && !(moving && this.dead.has(ref))) { this.drop(u); this.units.delete(ref); }
    for (const [ref, p] of at.ships) {
      let u = this.units.get(ref);
      if (!u) { u = this.make(p); this.units.set(ref, u); this.put(u, p.x, p.y, p.z); }
      u.placed = p;
      u.sprite.material.opacity = p.cloaked ? 0.35 : 1;
      const from = u.sprite.position.clone(), unit = u;
      if (moving && from.distanceToSquared(this.v.set(p.x, p.y, p.z)) > 0.01) {
        this.tween(700, t => { const k = ease(t); this.put(unit, from.x + (p.x - from.x) * k, from.y + (p.y - from.y) * k, from.z + (p.z - from.z) * k); });
      } else this.put(u, p.x, p.y, p.z);
    }
    if (fx) this.fire(fx, reduced);
    this.labels();
    this.select(this.marks);
    // the named view is kept as the lines move; a camera the player turned stays where they left it
    if (this.view !== 'free' as CameraView && (at.reach !== before || this.view !== 'reset')) this.setView(this.view, true);
    this.kick();
  }

  private labels() {
    const box = this.o.labels;
    while (this.labelEls.length < this.at.groups.length) {
      const el = document.createElement('span');
      box.appendChild(el);
      this.labelEls.push(el);
    }
    this.labelEls.forEach((el, i) => {
      const g = this.at.groups[i];
      el.style.display = g ? '' : 'none';
      if (!g) return;
      el.textContent = g.text;
      el.className = g.side === leftSide(this.viewer) ? 'mine' : 'theirs';
    });
  }

  private placeLabels() {
    const taken: number[][] = [];
    this.at.groups.forEach((g, i) => {
      const el = this.labelEls[i];
      this.v.set(g.x, g.y, g.z).project(this.camera);
      const w = el.textContent!.length * 6.5 + 10, x = (this.v.x + 1) / 2 * this.width, y = (1 - this.v.y) / 2 * this.height;
      // a name that would not fit whole, or would sit on another, is left out: the group cards carry it too
      const fits = this.v.z < 1 && x - w / 2 > 2 && x + w / 2 < this.width - 2 && y > 18 && y < this.height - 4
        && !taken.some(([tx, ty, tw]) => Math.abs(tx - x) < (tw + w) / 2 && Math.abs(ty - y) < 18);
      el.style.visibility = fits ? 'visible' : 'hidden';
      if (!fits) return;
      taken.push([x, y, w]);
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    });
  }

  select(marks: Marks) {
    this.marks = marks;
    for (const [ref, u] of this.units) {
      const own = marks.own.has(ref), target = marks.target.has(ref);
      u.ring.visible = own || target;
      if (own || target) u.ring.material.color.set(own ? '#ffe27a' : '#ff5fd0');
    }
    this.kick();
  }

  private effect(o: any) { this.scene.add(o); this.effects.add(o); return o; }
  private remove(o: any) {
    this.scene.remove(o);
    this.effects.delete(o);
    if (o.geometry && o.geometry !== this.beamGeo && o.geometry !== this.shieldGeo && !o.isSprite) o.geometry.dispose();
    o.material.dispose();
  }
  private clearEffects() { for (const o of [...this.effects]) this.remove(o); }

  private fire(fx: BattleFx[], reduced: boolean) {
    let k = 0;
    const where = (ref: number) => this.units.get(ref)?.sprite.position;
    for (const e of fx) {
      if (e.k === 'kill') continue;
      const a = this.at.ships.get(e.from) ?? this.units.get(e.from)?.placed, b = this.at.ships.get(e.to) ?? this.units.get(e.to)?.placed;
      if (!a || !b || k >= MAX_SHOTS) continue;
      const from = new THREE.Vector3(a.x, a.y, a.z), to = new THREE.Vector3(b.x, b.y, b.z);
      const color = a.side === leftSide(this.viewer) ? '#a9d6ff' : '#ff9a6a';
      const delay = 750 + (k++ % 16) * 50;
      const glow = () => new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      if (e.k === 'torp' && !reduced) {
        const s = this.effect(new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
        s.scale.setScalar(2.6);
        s.visible = false;
        this.tween(500, p => { s.visible = true; s.position.lerpVectors(from, to, p); s.position.y += Math.sin(p * Math.PI) * 4; }, () => this.remove(s), delay);
      } else {
        const m = this.effect(new THREE.Mesh(this.beamGeo, glow()));
        const d = this.v.copy(to).sub(from), length = d.length();
        m.position.copy(from).addScaledVector(d, 0.5);
        m.scale.set(1, length, 1);
        m.quaternion.setFromUnitVectors(this.v2.set(0, 1, 0), d.normalize());
        // with reduced motion the shots are simply there until the next turn
        if (!reduced) { m.visible = false; this.tween(380, p => { m.visible = true; m.material.opacity = 1 - p; }, () => this.remove(m), delay); }
      }
      if (!reduced && e.shield) {
        const s = this.effect(new THREE.Mesh(this.shieldGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
        s.position.copy(to);
        s.scale.setScalar(b.size * 0.55);
        this.tween(400, p => { s.material.opacity = 0.35 * Math.sin(p * Math.PI); }, () => this.remove(s), delay + (e.k === 'torp' ? 450 : 0));
      }
    }
    let d = 0;
    for (const ref of this.dead) {
      const u = this.units.get(ref), at = where(ref);
      if (!u || !at) continue;
      if (reduced) { this.drop(u); this.units.delete(ref); continue; }
      const s = this.effect(new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })));
      s.position.copy(at);
      this.tween(700, p => { s.scale.setScalar(2 + p * 14); s.material.opacity = 1 - p; u.sprite.material.opacity = 1 - p; },
        () => { this.remove(s); this.drop(u); this.units.delete(ref); }, 1400 + Math.min(d++, 8) * 90);
    }
  }

  private tween(dur: number, step: (p: number) => void, done?: () => void, delay = 0) {
    this.tweens.push({ start: performance.now() + delay, dur, step, done });
    this.kick();
  }

  private centre(refs: Set<number>, fallback: number): any {
    const out = new THREE.Vector3();
    let n = 0;
    for (const [ref, p] of this.at.ships) if (refs.has(ref)) { out.x += p.x; out.y += p.y; out.z += p.z; n++; }
    if (!n) for (const p of this.at.ships.values()) if (p.side === fallback) { out.x += p.x; out.y += p.y; out.z += p.z; n++; }
    return n ? out.divideScalar(n) : out;
  }

  setView(view: CameraView, fly = true) {
    this.view = view;
    const mine = leftSide(this.viewer);
    const a = this.centre(this.marks.own, mine), t = this.centre(this.marks.target, 1 - mine);
    const dir = a.clone().sub(t).setY(0);
    if (dir.lengthSq() < 1) dir.set(-1, 0, 0);
    dir.normalize();
    const tall = this.camera.aspect < 1, k = tall ? 1.5 : 1;
    // far enough that both lines fit: they run across a wide screen and from bottom to top on a tall one
    const th = Math.tan(this.camera.fov * Math.PI / 360), across = this.camera.aspect * th, r = this.at.reach * 1.22 + 6;
    // closer on a phone, where the whole field at once leaves the ships as specks
    const near = tall && this.width < 500 ? 0.84 : 1;
    const far = near * (tall ? Math.max(r * 0.8 / th, (r * 0.7) / across) : Math.max(r / across, r * 0.6 / th));
    const up = (y: number) => new THREE.Vector3(0, y, 0);
    let eye: any, look: any = new THREE.Vector3(0, 2, 0);
    if (view === 'top') eye = new THREE.Vector3(tall ? -0.01 : 0, far, tall ? 0 : 0.01);
    else if (view === 'chase') { eye = a.clone().addScaledVector(dir, 34 * k).add(up(18 * k)); look = a.clone().lerp(t, 0.4); }
    else if (view === 'reverse') { eye = a.clone().addScaledVector(dir, -30 * k).add(up(12 * k)); look = a; }
    else if (view === 'from') { eye = t.clone().addScaledVector(dir, -30 * k).add(up(18 * k)); look = a; }
    else if (view === 'towards') { eye = t.clone().addScaledVector(dir, 28 * k).add(up(12 * k)); look = t; }
    // on a tall screen the two sides face each other from bottom to top
    else eye = (tall ? new THREE.Vector3(-0.8, 0.6, 0.06) : new THREE.Vector3(-0.2, 0.5, 0.84)).normalize().multiplyScalar(far);
    this.fly(eye, look, fly && !this.o.reduced());
  }

  private fly(eye: any, look: any, moving: boolean) {
    this.tweens = this.tweens.filter(t => t.dur !== CAMERA_MS);
    if (!moving) { this.camera.position.copy(eye); this.controls.target.copy(look); this.controls.update(); this.kick(); return; }
    const from = this.camera.position.clone(), aim = this.controls.target.clone();
    this.tween(CAMERA_MS, p => { const k = ease(p); this.camera.position.lerpVectors(from, eye, k); this.controls.target.lerpVectors(aim, look, k); this.controls.update(); });
  }

  /** The keys: turn about the battle, or move in and out. */
  orbit(dTheta: number, dPhi: number, zoom = 1) {
    this.view = 'free' as CameraView;
    this.tweens = this.tweens.filter(t => t.dur !== CAMERA_MS);
    const s = new THREE.Spherical().setFromVector3(this.v.copy(this.camera.position).sub(this.controls.target));
    s.theta += dTheta;
    s.phi = Math.max(0.05, Math.min(this.controls.maxPolarAngle, s.phi + dPhi));
    s.radius = Math.max(this.controls.minDistance, Math.min(this.controls.maxDistance, s.radius * zoom));
    this.camera.position.setFromSpherical(s).add(this.controls.target);
    this.controls.update();
    this.kick();
  }

  /** Looks at one ship, keeping the camera's own angle. */
  focus(ref: number) {
    const p = this.at.ships.get(ref);
    if (!p) return;
    const look = new THREE.Vector3(p.x, p.y, p.z);
    const eye = this.camera.position.clone().sub(this.controls.target).setLength(32).add(look);
    this.view = 'free' as CameraView;
    this.fly(eye, look, !this.o.reduced());
  }

  private kick() {
    if (!this.raf && !this.disposed) this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const t = this.tweens[i];
      // a step may have cleared the list
      if (!t || now < t.start) continue;
      const p = Math.min(1, (now - t.start) / t.dur);
      t.step(p);
      if (p >= 1) { const k = this.tweens.indexOf(t); if (k >= 0) this.tweens.splice(k, 1); t.done?.(); }
    }
    this.renderer.render(this.scene, this.camera);
    this.frames++;
    this.placeLabels();
    this.radar();
    if (this.tweens.length) this.kick();
  };

  /** A small map from above, with what the camera looks at. */
  private radar() {
    const c = this.o.radar, g = c.getContext('2d')!, w = c.width, scale = w / 2 / (this.at.reach + 8);
    g.clearRect(0, 0, w, w);
    const x = (v: number) => w / 2 + v * scale;
    const eye = this.camera.position, look = this.controls.target;
    const angle = Math.atan2(look.z - eye.z, look.x - eye.x), span = this.camera.fov * Math.PI / 360 * Math.max(1, this.camera.aspect);
    g.fillStyle = 'rgba(160,190,255,.18)';
    g.beginPath();
    g.moveTo(x(eye.x), x(eye.z));
    g.arc(x(eye.x), x(eye.z), w, angle - span, angle + span);
    g.fill();
    const mine = leftSide(this.viewer), r = Math.max(2, w / 60);
    for (const u of this.units.values()) {
      const p = u.sprite.position, own = u.placed.side === mine;
      g.fillStyle = SIDE_COLOR[own ? 0 : 1];
      if (own) { g.beginPath(); g.arc(x(p.x), x(p.z), r, 0, Math.PI * 2); g.fill(); } else g.fillRect(x(p.x) - r, x(p.z) - r, 2 * r, 2 * r);
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    for (const f of this.cleanup) f();
    this.tweens = [];
    this.clearEffects();
    for (const u of this.units.values()) this.drop(u);
    this.units.clear();
    this.planetAt('');
    for (const t of this.textures.values()) t.dispose();
    this.glow.dispose();
    for (const g of [this.lineGeo, this.ringGeo, this.squareGeo, this.selectGeo, this.beamGeo, this.shieldGeo]) g.dispose();
    this.scene.traverse((o: any) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.controls.dispose();
    this.renderer.dispose();
    for (const el of this.labelEls) el.remove();
  }
}
const CAMERA_MS = 601;
