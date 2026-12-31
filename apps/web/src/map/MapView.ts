// The galaxy map in PixiJS. It draws only what the worker sent: the tilted plane underneath (geometry.ts) and,
// on top, one upright node per system, task force, station and mark, placed by the same projection and culled.
import { Application, Container, Sprite, Text } from 'pixi.js';
import { Builder, Layer, rgba } from './geometry.ts';
// PixiJS without eval, which strict content security policies forbid
import 'pixi.js/unsafe-eval';
import { Textures } from './textures.ts';
import { heart, regions } from './territory.ts';
import type { Region } from './territory.ts';
import { anchor, project, unproject } from './projection.ts';
import type { Camera } from './projection.ts';
import type { Game } from '../client.ts';
import type { PowerView } from '../../../../packages/worker/src/protocol.ts';

export type LayerName = 'territory' | 'names' | 'routes' | 'paths' | 'range' | 'sensors' | 'build' | 'defence' | 'population' | 'bonus';
export type Show = {
  layers: Set<LayerName>; selected: number | null;
  /** Numbered changes of this turn, in order. */
  marks: { cell: number; n: number }[]; current: number;
  unclaimed: string;
  /** The range bit of the open task force: its area is filled and the others fade. */
  reach?: number;
};
type Node = {
  u: number; v: number; key: object | null; extra: string; node: Container; label?: Container; badge?: Container; ship?: Container;
  /** A label's size, and which names give way to which. */
  lw?: number; lh?: number; rank?: number;
};

const RANGE_STYLE = [{ bit: 1, color: '#7fe8ae', dash: [] as number[] }, { bit: 2, color: '#ffd45e', dash: [10, 6] }, { bit: 4, color: '#ff8a80', dash: [2, 6] }];
const MIN_SIZE = 7, MAX_SIZE = 140;

export class MapView {
  private app = new Application();
  private host: HTMLElement;
  private onSelect: (cell: number) => void;
  private ground = new Layer();
  /** The glow along borders and the light running round them: left out while the map is dragged, to keep it smooth. */
  private shine = new Layer();
  private lines = new Layer();
  private atlas = new Container();
  private empires: { u: number; v: number; text: Text }[] = [];
  private traced = '';
  private areas: Region[] = [];
  /** Labels placed so far in a pass of decluttering: left, top, right, bottom. */
  private boxes: number[] = [];
  private ranked: Node[] = [];
  private declutteredAt = 0;
  private stars = new Container();
  private stationsLayer = new Container();
  private fleetsLayer = new Container();
  private marksLayer = new Container();
  private systems = new Map<number, Node>();
  private fleets = new Map<number, Node>();
  private stations = new Map<number, Node>();
  private marks: Node[] = [];
  private textures = new Textures(() => this.invalidate());
  private game: Game | null = null;
  private show: Show | null = null;
  private cam: Camera = { u: 0, v: 0, size: 60, cx: 0, cy: 0, h: 1 };
  private width = 1;
  private height = 1;
  private dirty = true;
  /** The next frame draws everything, also what is off screen, so no picture is first made in the middle of a pan. */
  private warm = false;
  private raf = 0;
  private lastDraw = 0;
  private movedAt = -1e9;
  /** How many animation frames at rest came out late; past a few, the picture is left still. */
  private late = 0;
  private drewAtRest = false;
  private lastFrame = 0;
  private sharp = Math.min(devicePixelRatio || 1, 2);
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private cleanup: (() => void)[] = [];
  private ready = false;
  private destroyed = false;
  /** Frames drawn so far, for the frame-rate check. */
  frames = 0;
  /** Set while something covers the whole map, which then is not redrawn. */
  covered = false;

  constructor(host: HTMLElement, onSelect: (cell: number) => void) {
    this.host = host;
    this.onSelect = onSelect;
  }

  async init() {
    await this.app.init({
      preference: 'webgl', backgroundAlpha: 0, antialias: false, autoDensity: true, autoStart: false,
      resolution: this.sharp, width: this.host.clientWidth || 1, height: this.host.clientHeight || 1
    });
    if (this.destroyed) { this.app.destroy(true); return; }
    this.app.ticker.stop();
    // the canvas has no parts of its own to announce, and Pixi's hidden screen-reader button is too small to tap
    (this.app.renderer as { accessibility?: { destroy(): void } }).accessibility?.destroy();
    this.host.appendChild(this.app.canvas);
    this.app.stage.addChild(this.ground.mesh, this.shine.mesh, this.lines.mesh, this.atlas, this.stars, this.stationsLayer, this.fleetsLayer, this.marksLayer);
    this.ready = true;
    const resize = new ResizeObserver(() => this.resize());
    resize.observe(this.host);
    this.cleanup.push(() => resize.disconnect());
    this.listen();
    this.resize();
    if (this.game) this.rebuild();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      // A device that cannot redraw the full-sharpness map in time (25 ms, under 40 a second) gets a still picture
      // at rest: the flowing borders and routes are only decoration, and a backlog of them delays the next drag.
      if (this.drewAtRest) this.late = now - this.lastFrame > 25 ? this.late + 1 : Math.max(0, this.late - 1);
      this.drewAtRest = false;
      this.lastFrame = now;
      if (this.covered) return;
      // While the map is being moved it is drawn at one canvas pixel per point, which is a quarter of the pixels on a
      // phone or tablet, and sharp again as soon as it rests. Without this the largest map cannot keep 60 frames.
      const resolution = now - this.movedAt < 150 ? 1 : this.sharp;
      if (this.app.renderer.resolution !== resolution) {
        this.app.renderer.resolution = resolution;
        this.app.renderer.resize(this.width, this.height);
        this.dirty = true;
      }
      // moving borders and routes are drawn at half rate, and not at all with reduced motion
      const still = this.reduced.matches || this.late >= 6;
      if (!this.dirty && (still || document.hidden || now - this.lastDraw < 32)) return;
      this.drewAtRest = !this.dirty && resolution === this.sharp;
      this.lastDraw = now;
      this.draw(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    for (const f of this.cleanup) f();
    if (this.ready) this.app.destroy(true, { children: true });
  }

  invalidate() { this.dirty = true; }

  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.width = w; this.height = h;
    this.app.renderer.resize(w, h);
    this.cam.cx = (w - this.covering) / 2; this.cam.cy = this.middle(h); this.cam.h = h;
    this.invalidate();
  }

  /** How much of the right edge a panel floats over, so what is centred is centred in what can be seen. */
  private covering = 0;
  private headed = 0;
  private middle(h: number) { return this.headed + Math.max(0, h - this.headed) * 0.44; }
  inset(right: number, top = 0) {
    if (right === this.covering && top === this.headed) return;
    const [u, v] = this.ready ? [this.cam.u, this.cam.v] : [0, 0];
    this.covering = right;
    this.headed = top;
    this.cam.cx = (this.width - right) / 2;
    this.cam.cy = this.middle(this.cam.h);
    if (this.ready) { this.cam.u = u; this.cam.v = v; }
    this.invalidate();
  }

  setData(game: Game, show: Show) {
    const first = !this.game || this.game.systems !== game.systems;
    this.game = game;
    this.show = show;
    if (first) this.home();
    if (this.ready) this.rebuild();
  }

  /** Looks at the player's capital. */
  home() {
    const g = this.game;
    if (!g) return;
    let at = -1;
    for (const s of g.systems.values()) if (s.mine && (at < 0 || s.mine.capital)) at = s.cell;
    this.cam.size = 60;
    if (at >= 0) this.center(at); else { this.cam.u = g.w / 2; this.cam.v = g.h / 2; }
    this.invalidate();
  }
  center(cell: number) {
    const g = this.game;
    if (!g) return;
    this.cam.u = cell % g.w + 0.5; this.cam.v = Math.floor(cell / g.w) + 0.5;
    this.invalidate();
  }
  zoomBy(factor: number, x = this.cam.cx, y = this.cam.cy) {
    const [u, v] = unproject(this.cam, x, y);
    this.cam.size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, this.cam.size * factor));
    anchor(this.cam, u, v, x, y);
    this.clamp();
  }
  panBy(dx: number, dy: number) {
    const [u, v] = unproject(this.cam, this.cam.cx, this.cam.cy);
    anchor(this.cam, u, v, this.cam.cx + dx, this.cam.cy + dy);
    this.clamp();
  }
  /** Where a sector's middle is on screen, for the tests. */
  screenOf(cell: number): [number, number] {
    const g = this.game!, [x, y] = project(this.cam, cell % g.w + 0.5, Math.floor(cell / g.w) + 0.5);
    return [x, y];
  }
  counts() { return { systems: this.systems.size, fleets: this.fleets.size, shown: [...this.fleets.values()].filter(n => n.node.visible).length }; }

  private clamp() {
    const g = this.game;
    if (g) { this.cam.u = Math.max(0, Math.min(g.w, this.cam.u)); this.cam.v = Math.max(0, Math.min(g.h, this.cam.v)); }
    this.movedAt = performance.now();
    this.invalidate();
  }

  private listen() {
    const el = this.host, points = new Map<number, [number, number]>();
    let grab: [number, number] = [0, 0], start: [number, number] = [0, 0], span = 0, size = 0, moved = false;
    const local = (e: PointerEvent | WheelEvent): [number, number] => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const middle = (): [number, number] => { const p = [...points.values()]; return p.length > 1 ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : p[0]; };
    const spread = () => { const p = [...points.values()]; return p.length > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0; };
    const take = () => { grab = unproject(this.cam, ...middle()); span = spread(); size = this.cam.size; };
    const on = <K extends keyof HTMLElementEventMap>(type: K, f: (e: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
      el.addEventListener(type, f, options);
      this.cleanup.push(() => el.removeEventListener(type, f, options));
    };
    on('pointerdown', e => {
      if (e.button > 0) return;
      try { el.setPointerCapture(e.pointerId); } catch { /* a test's synthetic pointer cannot be captured */ }
      points.set(e.pointerId, local(e));
      if (points.size === 1) { start = local(e); moved = false; }
      take();
    });
    on('pointermove', e => {
      if (!points.has(e.pointerId)) return;
      points.set(e.pointerId, local(e));
      const at = middle();
      if (Math.hypot(at[0] - start[0], at[1] - start[1]) > 8 || points.size > 1) moved = true;
      if (!moved) return;
      if (span > 0 && points.size > 1) this.cam.size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, size * spread() / span));
      anchor(this.cam, grab[0], grab[1], at[0], at[1]);
      this.clamp();
    });
    const up = (e: PointerEvent) => {
      if (!points.delete(e.pointerId)) return;
      if (points.size) { take(); return; }
      if (moved || e.type !== 'pointerup' || !this.game) return;
      const [u, v] = unproject(this.cam, ...local(e)), x = Math.floor(u), y = Math.floor(v);
      if (x >= 0 && y >= 0 && x < this.game.w && y < this.game.h) this.onSelect(y * this.game.w + x);
    };
    on('pointerup', up);
    on('pointercancel', up);
    on('wheel', e => { e.preventDefault(); this.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), ...local(e)); }, { passive: false });
    // Safari's own page zoom must not take the pinch
    for (const type of ['gesturestart', 'gesturechange']) on(type as 'wheel', e => e.preventDefault(), { passive: false });
  }

  // ---- building the scene, when the game or what is shown changes

  private rebuild() {
    const g = this.game!, show = this.show!;
    this.buildGround(g, show);
    this.buildLines(g, show);
    this.buildSystems(g, show);
    this.buildAtlas(g, show);
    this.buildFleets(g);
    this.buildStations(g);
    this.buildMarks(g, show);
    this.warm = true;
    this.invalidate();
  }

  /** Territory is for show only: the sectors around a known system or station, the nearest owner's. */
  private territory(g: Game): { owner: Int16Array; other: Int16Array } {
    const owner = new Int16Array(g.w * g.h).fill(-1), other = new Int16Array(g.w * g.h).fill(-1), dist = new Uint8Array(g.w * g.h).fill(9);
    const claim = (cell: number, p: number) => {
      const x = cell % g.w, y = Math.floor(cell / g.w);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const i = x + dx, j = y + dy;
        if (i < 0 || j < 0 || i >= g.w || j >= g.h) continue;
        const at = j * g.w + i, d = Math.max(Math.abs(dx), Math.abs(dy));
        if (d < dist[at]) { dist[at] = d; owner[at] = p; other[at] = -1; }
        else if (d === dist[at] && owner[at] !== p) other[at] = p;
      }
    };
    for (const s of g.systems.values()) if (s.owner >= 0) claim(s.cell, s.owner);
    for (const o of g.outposts.values()) claim(o.cell, o.owner);
    return { owner, other };
  }

  private buildGround(g: Game, show: Show) {
    const b = new Builder(), shine = new Builder();
    const dim: [number, number, number, number][] = [[0, 0.004, 0.02, 0.55], [0, 0.004, 0.02, 0.22]];
    for (let y = 0; y < g.h; y++) {
      // runs of equally dim sectors become one quad
      for (let x = 0; x < g.w;) {
        const vis = g.cells[y * g.w + x];
        let end = x + 1;
        while (end < g.w && g.cells[y * g.w + end] === vis) end++;
        if (vis < 2) b.rect(x, y, end - x, 1, dim[vis]);
        x = end;
      }
    }
    if (show.layers.has('sensors')) for (let c = 0; c < g.cells.length; c++) if (g.cells[c] === 2) b.rect(c % g.w, Math.floor(c / g.w), 1, 1, [0.5, 0.75, 1, 0.07]);
    // a small cross where sectors meet keeps the grid readable without ruling lines over everything
    const tick = rgba('#a9c4ff', 0.34), arm = 0.06;
    for (let y = 0; y <= g.h; y++) for (let x = 0; x <= g.w; x++) { b.line(x - arm, y, x + arm, y, 1.2, tick); b.line(x, y - arm, x, y + arm, 1.2, tick); }

    if (show.layers.has('territory')) {
      const { owner, other } = this.territory(g);
      const power = (p: number) => g.powers.get(p)!;
      const traced = `${g.w}:${owner.join()}`;
      if (traced !== this.traced) { this.traced = traced; this.areas = regions(g.w, g.h, owner); }
      // minor races first and quietly, so the empires stand over them
      for (const region of [...this.areas].sort((x, y) => Number(power(x.owner).empire) - Number(power(y.owner).empire))) {
        const who = power(region.owner), major = who.empire;
        const fill = rgba(who.color, major ? 0.17 : 0.06);
        for (let i = 0; i < region.rects.length; i += 4) b.rect(region.rects[i], region.rects[i + 1], region.rects[i + 2], region.rects[i + 3], fill);
        for (const poly of region.polys) b.fan(poly, fill);
        for (const loop of region.loops) {
          let from = 0;
          for (let i = 0; i + 1 < loop.length; i++) {
            const [u1, v1] = loop[i], [u2, v2] = loop[i + 1];
            if (major) shine.line(u1, v1, u2, v2, 14, rgba(who.color, 0.34), { soft: true });
            b.line(u1, v1, u2, v2, major ? 2.8 : 1.2, rgba(who.color, major ? 1 : 0.38), { dash: who.dash, from });
            if (major && !this.reduced.matches) shine.line(u1, v1, u2, v2, 2, [1, 1, 1, 0.7], { dash: [18, 130], speed: 36, from });
            from += Math.hypot(u2 - u1, v2 - v1);
          }
        }
      }
      // sectors an empire shares a claim to are striped with the other's colour
      for (let c = 0; c < owner.length; c++) if (other[c] >= 0 && owner[c] >= 0 && power(owner[c]).empire && power(other[c]).empire) {
        const x = c % g.w, y = Math.floor(c / g.w), stripe = rgba(power(other[c]).color, 0.17);
        for (const t of [0.4, 1, 1.6]) b.line(x + Math.min(1, t), y + Math.max(0, t - 1), x + Math.max(0, t - 1), y + Math.min(1, t), 3, stripe);
      }
    }
    this.ground.fill(b);
    this.shine.fill(shine);
  }

  private buildLines(g: Game, show: Show) {
    const b = new Builder();
    const mid = (cell: number): [number, number] => [cell % g.w + 0.5, Math.floor(cell / g.w) + 0.5];
    if (show.layers.has('range')) for (const style of RANGE_STYLE) {
      const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h && (g.range[y * g.w + x] & style.bit) > 0;
      const mine = show.reach === style.bit, color = rgba(style.color, !show.reach || mine ? 0.95 : 0.35), thick = mine ? 5 : 2.5;
      for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (inside(x, y)) {
        if (mine) b.rect(x, y, 1, 1, rgba(style.color, 0.07));
        if (!inside(x - 1, y)) b.line(x + 0.05, y, x + 0.05, y + 1, thick, color, { dash: style.dash });
        if (!inside(x + 1, y)) b.line(x + 0.95, y, x + 0.95, y + 1, thick, color, { dash: style.dash });
        if (!inside(x, y - 1)) b.line(x, y + 0.05, x + 1, y + 0.05, thick, color, { dash: style.dash });
        if (!inside(x, y + 1)) b.line(x, y + 0.95, x + 1, y + 0.95, thick, color, { dash: style.dash });
      }
    }
    // a route that starts in your territory is green, another's is yellow and dashed
    if (show.layers.has('routes')) for (const route of g.routes) {
      const [ax, ay] = mid(route.from), [bx, by] = mid(route.to);
      const qx = (ax + bx) / 2 - (by - ay) * 0.3, qy = (ay + by) / 2 + (bx - ax) * 0.3;
      const at = (t: number): [number, number] => [(1 - t) * (1 - t) * ax + 2 * (1 - t) * t * qx + t * t * bx, (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * qy + t * t * by];
      const color = route.own ? '#7fe8ae' : '#ffd98a';
      for (let i = 0; i < 10; i++) {
        const [x1, y1] = at(i / 10), [x2, y2] = at((i + 1) / 10);
        b.line(x1, y1, x2, y2, 9, rgba(color, 0.35), { soft: true });
        b.line(x1, y1, x2, y2, 1.6, rgba(color, 0.85), { dash: route.own ? [] : [6, 4] });
        b.line(x1, y1, x2, y2, 4, rgba('#fff3cf'), { dash: [3, 17], speed: this.reduced.matches ? 0 : 16 });
      }
    }
    // fading trails from where each task force was
    for (const [id, from] of g.trails) {
      const f = g.fleets.get(id);
      if (!f) continue;
      const color = g.powers.get(f.owner)!.color, [ax, ay] = mid(from), [bx, by] = mid(f.cell);
      for (let i = 0; i < 10; i++) {
        const t = i / 10, u = (i + 1) / 10;
        b.line(ax + (bx - ax) * t, ay + (by - ay) * t, ax + (bx - ax) * u, ay + (by - ay) * u, 1.5 + i * 0.7, rgba(color, 0.12 + t * 0.8));
      }
    }
    if (show.layers.has('paths')) for (const f of g.fleets.values()) if (f.mine?.dest != null) {
      const [ax, ay] = mid(f.cell), [bx, by] = mid(f.mine.dest);
      b.line(ax, ay, bx, by, 2.5, [1, 1, 1, 0.85], { dash: [7, 8], speed: this.reduced.matches ? 0 : 12 });
    }
    if (show.selected !== null) {
      const [u, v] = mid(show.selected);
      for (const [r, alpha, dash] of [[0.4, 1, [14, 7]], [0.5, 0.35, []]] as [number, number, number[]][])
        for (let i = 0; i < 24; i++) {
          const a = i / 24 * Math.PI * 2, c = (i + 1) / 24 * Math.PI * 2;
          b.line(u + Math.cos(a) * r, v + Math.sin(a) * r, u + Math.cos(c) * r, v + Math.sin(c) * r, 2.5, [1, 1, 1, alpha], { dash });
        }
    }
    this.lines.fill(b);
  }

  private node(map: Map<number, Node>, layer: Container, id: number, g: Game, cell: number, key: object, extra: string, build: (n: Node) => void) {
    let n = map.get(id);
    if (n && n.key === key && n.extra === extra) return;
    if (!n) { n = { u: 0, v: 0, key, extra, node: new Container() }; map.set(id, n); layer.addChild(n.node); }
    else for (const child of n.node.removeChildren()) child.destroy({ children: true });
    n.key = key; n.extra = extra; n.label = n.badge = n.ship = undefined;
    n.u = cell % g.w + 0.5; n.v = Math.floor(cell / g.w) + 0.5;
    build(n);
  }
  private drop(map: Map<number, Node>, keep: { has(id: number): boolean }) {
    for (const [id, n] of map) if (!keep.has(id)) { n.node.destroy({ children: true }); map.delete(id); }
  }

  private sprite(n: Node, texture: ReturnType<Textures['star']>, x: number, y: number, w: number, h: number): Sprite {
    const s = new Sprite(texture);
    s.anchor.set(0.5); s.position.set(x, y); s.width = w; s.height = h;
    n.node.addChild(s);
    return s;
  }
  private text(parent: Container, text: string, size: number, color: string, x: number, y: number): number {
    // one picture a label: in software drawing this costs much less than a quad for every letter
    const t = new Text({ text, resolution: this.sharp, style: { fontFamily: 'system-ui, sans-serif', fontSize: size, fontWeight: '700', fill: color, stroke: { color: '#02050d', width: 4 } } });
    t.anchor.set(0.5, 0); t.position.set(x, y);
    parent.addChild(t);
    return t.width;
  }

  private buildSystems(g: Game, show: Show) {
    // text follows the system's text size
    const scale = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
    const flags = [...show.layers].sort().join() + scale;
    for (const s of g.systems.values()) {
      const power: PowerView | undefined = s.owner >= 0 ? g.powers.get(s.owner) : undefined;
      this.node(this.systems, this.stars, s.cell, g, s.cell, s, `${flags}${power?.color}`, n => {
        const unknown = s.vis === 0;
        const star = this.sprite(n, this.textures.star(unknown ? 'White' : s.star!), 0, 0, 56, 56);
        star.alpha = unknown ? 0.4 : s.vis === 1 ? 0.75 : 1;
        if (power) n.badge = this.sprite(n, this.textures.badge(power.insignia), -20, -18, 22, 22);
        const label = n.label = new Container();
        n.node.addChild(label);
        if (unknown) { this.text(label, '?', 14 * scale, '#8a96ac', 0, 12); return; }
        const lines: [string, string][] = [];
        if (show.layers.has('names')) lines.push([s.name!, power ? power.color : show.unclaimed]);
        if (show.layers.has('population') && s.pop) lines.push([`Pop ${s.pop}`, '#eef4ff']);
        if (show.layers.has('build') && s.mine) lines.push([s.mine.building, '#f4c96b']);
        if (show.layers.has('defence') && s.mine && (s.mine.batteries || s.mine.shields)) lines.push([[s.mine.batteries ? `OB ${s.mine.batteries}` : '', s.mine.shields ? 'SH' : ''].filter(Boolean).join(' '), '#eef4ff']);
        if (show.layers.has('bonus') && s.bonuses?.length) lines.push([s.bonuses.map(x => x.replace(/([a-z])([A-Z])/g, '$1 $2')).join(', '), '#8fe8ff']);
        let wide = 0;
        lines.forEach(([text, color], i) => { wide = Math.max(wide, this.text(label, text, (i ? 11 : s.mine ? 14 : 12.5) * scale, color, 0, 12 + i * 15 * scale)); });
        n.lw = wide; n.lh = lines.length * 15 * scale;
        n.rank = s.mine?.capital ? 4 : s.mine ? 3 : power?.empire ? 2 : power ? 1 : 0;
      });
    }
    this.drop(this.systems, g.systems);
    this.ranked = [...this.systems.values()].sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0));
    this.declutteredAt = 0;
  }

  /** Each empire's name written across its space. */
  private buildAtlas(g: Game, show: Show) {
    for (const e of this.empires) e.text.destroy();
    this.empires = [];
    if (!show.layers.has('territory') || !show.layers.has('names')) return;
    const { owner } = this.territory(g);
    for (const p of g.powers.values()) {
      const at = p.empire ? heart(g.w, owner, p.id) : null;
      if (!at) continue;
      const text = new Text({ text: p.short.toUpperCase(), resolution: this.sharp, style: { fontFamily: 'system-ui, sans-serif', fontSize: 17, fontWeight: '800', letterSpacing: 8, fill: p.color } });
      text.anchor.set(0.5); text.alpha = 0.42;
      this.atlas.addChild(text);
      this.empires.push({ u: at[0], v: at[1], text });
    }
  }

  /**
   * Keeps names from lying over each other: the more important are placed first, under their star, else over it,
   * else left out. Only needed when the zoom changes, as a pan moves them all alike.
   */
  private declutter() {
    const c = this.cam, boxes = this.boxes;
    boxes.length = 0;
    for (const n of this.ranked) {
      if (!n.label || !n.lw) continue;
      const [x, y, p] = project(c, n.u, n.v), k = Math.max(0.34, Math.min(1.5, c.size * p / 60));
      const w = n.lw * k, h = n.lh! * k, left = x - w / 2;
      let top = -1, placed = false;
      for (const offset of [12, -12 - n.lh!]) {
        top = y + offset * k;
        let free = true;
        for (let i = 0; i < boxes.length; i += 4) if (left < boxes[i + 2] && left + w > boxes[i] && top < boxes[i + 3] && top + h > boxes[i + 1]) { free = false; break; }
        if (!free) continue;
        boxes.push(left, top, left + w, top + h);
        n.label.y = offset - 12;
        placed = true;
        break;
      }
      n.label.alpha = placed || (n.rank ?? 0) >= 3 ? 1 : 0;
    }
  }

  private buildFleets(g: Game) {
    // one pill for each owner in a sector, with all its ships; the costliest ship's picture above
    const groups = new Map<number, { cell: number; owner: number; count: number; cloak: boolean; art: string }>();
    for (const f of g.fleets.values()) {
      const id = f.cell * 16 + f.owner, at = groups.get(id);
      if (at) { at.count += f.count; at.cloak &&= f.cloak; }
      else groups.set(id, { cell: f.cell, owner: f.owner, count: f.count, cloak: f.cloak, art: f.art });
    }
    const stack = new Map<number, number>();
    for (const [id, f] of groups) {
      const k = stack.get(f.cell) ?? 0;
      stack.set(f.cell, k + 1);
      const p = g.powers.get(f.owner)!;
      this.node(this.fleets, this.fleetsLayer, id, g, f.cell, p, `${k}:${f.count}:${f.cloak}:${f.art}`, n => {
        if (k === 0) n.ship = this.sprite(n, this.textures.ship(f.art), 34, -34, 54, 44);
        this.sprite(n, this.textures.pill(p.insignia, p.color, f.count, f.cloak), 42, -10 + k * 23, 44, 24);
      });
    }
    this.drop(this.fleets, groups);
  }
  private buildStations(g: Game) {
    for (const o of g.outposts.values()) {
      const p = g.powers.get(o.owner)!;
      this.node(this.stations, this.stationsLayer, o.id, g, o.cell, o, '', n => {
        this.sprite(n, this.textures.station(p.color, o.type === 'Starbase'), -22, 12, 20, 20);
        n.badge = this.sprite(n, this.textures.badge(p.insignia), -22, 31, 16, 16);
      });
    }
    this.drop(this.stations, g.outposts);
  }
  private buildMarks(g: Game, show: Show) {
    for (const n of this.marks) n.node.destroy({ children: true });
    const stack = new Map<number, number>();
    this.marks = show.marks.map((m, i) => {
      const k = stack.get(m.cell) ?? 0;
      stack.set(m.cell, k + 1);
      const n: Node = { u: m.cell % g.w + 0.5, v: Math.floor(m.cell / g.w) + 0.5, key: null, extra: '', node: new Container() };
      this.sprite(n, this.textures.mark(m.n, i === show.current), -34, 14 + k * 26, 56, 56);
      this.marksLayer.addChild(n.node);
      return n;
    });
  }

  // ---- each frame

  private draw(now: number) {
    this.dirty = false;
    const c = this.cam;
    const time = this.reduced.matches ? 0 : now / 1000;
    this.ground.aim(c, time);
    this.shine.aim(c, time);
    this.shine.mesh.visible = this.shine.has && now - this.movedAt >= 150;
    this.lines.aim(c, time);
    const margin = 90, w = this.width + margin, h = this.height + margin;
    const names = c.size >= 30, badges = c.size >= 16, ships = c.size >= 34;
    const place = (n: Node) => {
      const [x, y, p] = project(c, n.u, n.v);
      const seen = this.warm || x > -margin && x < w && y > -margin && y < h;
      n.node.visible = seen;
      if (!seen) return;
      n.node.position.set(x, y);
      n.node.scale.set(Math.max(0.34, Math.min(1.5, c.size * p / 60)));
      if (n.label) n.label.visible = this.warm || names;
      if (n.badge) n.badge.visible = this.warm || badges;
      if (n.ship) n.ship.visible = this.warm || ships;
    };
    if (names && Math.abs(c.size - this.declutteredAt) > this.declutteredAt * 0.04) { this.declutteredAt = c.size; this.declutter(); }
    for (const e of this.empires) {
      const [x, y, p] = project(c, e.u, e.v);
      e.text.visible = c.size >= 26;
      e.text.position.set(x, y);
      e.text.scale.set(Math.max(0.6, Math.min(1.6, c.size * p / 60)));
    }
    for (const n of this.systems.values()) place(n);
    for (const n of this.fleets.values()) place(n);
    for (const n of this.stations.values()) place(n);
    for (const n of this.marks) place(n);
    this.app.renderer.render(this.app.stage);
    this.frames++;
    // then cull as usual
    if (this.warm) { this.warm = false; this.invalidate(); }
  }
}
