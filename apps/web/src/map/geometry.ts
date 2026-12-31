// The flat layer of the map (fog, territory, grid, borders, routes) as one triangle buffer in world units.
// A small shader tilts it, so panning and zooming only change a few numbers, never the buffer.
import { Geometry, GlProgram, Mesh, Shader, Texture } from 'pixi.js';
import { SQUASH, tilt } from './projection.ts';
import type { Camera } from './projection.ts';

const VERTEX = `#version 300 es
precision highp float;
in vec2 aA; in vec2 aB; in vec4 aShape; in vec4 aColor; in vec4 aDash; in float aSpeed; in float aFrom;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
uniform vec2 uFocus; uniform vec2 uCenter; uniform float uSize; uniform float uTilt; uniform float uSquash;
out vec4 vColor; out vec4 vDash; out float vDist; out float vSide; out float vSoft; out float vSpeed;
vec2 place(vec2 w) {
  float dv = w.y - uFocus.y;
  float p = 1.0 / max(0.35, 1.0 - uTilt * dv);
  return uCenter + vec2((w.x - uFocus.x) * uSize * p, dv * uSize * uSquash * p);
}
void main() {
  vec2 a = place(aA), b = place(aB), d = b - a;
  float len = length(d);
  vec2 dir = len > 0.001 ? d / len : vec2(0.0);
  float end = aShape.x, side = aShape.y, width = aShape.z;
  vec2 at = mix(a, b, end) + vec2(-dir.y, dir.x) * side * width * 0.5;
  vColor = aColor; vDash = aDash; vDist = aFrom * uSize + end * len; vSide = side; vSoft = aShape.w; vSpeed = aSpeed;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(at, 1.0)).xy, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec4 vColor; in vec4 vDash; in float vDist; in float vSide; in float vSoft; in float vSpeed;
uniform float uTime;
out vec4 fragColor;
void main() {
  float total = vDash.x + vDash.y + vDash.z + vDash.w;
  if (total > 0.0) {
    float t = mod(vDist - uTime * vSpeed, total);
    if (!(t < vDash.x || (t >= vDash.x + vDash.y && t < vDash.x + vDash.y + vDash.z))) discard;
  }
  float alpha = vColor.a;
  if (vSoft > 0.0) { float f = 1.0 - abs(vSide); alpha *= f * f; }
  fragColor = vec4(vColor.rgb * alpha, alpha);
}`;

export type Color = [number, number, number, number];
export function rgba(hex: string, alpha = 1): Color {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, alpha];
}
/** `from` is how far along its outline this piece starts, in sectors, so a dash pattern runs on unbroken. */
export type LineStyle = { dash?: number[]; soft?: boolean; speed?: number; from?: number };

export class Builder {
  private a: number[] = []; private b: number[] = []; private shape: number[] = []; private color: number[] = [];
  private dash: number[] = []; private speed: number[] = []; private from: number[] = []; private index: number[] = [];

  private vertex(ax: number, ay: number, bx: number, by: number, end: number, side: number, width: number, color: Color, soft: number, dash: number[], speed: number, from = 0) {
    this.from.push(from);
    this.a.push(ax, ay); this.b.push(bx, by); this.shape.push(end, side, width, soft);
    this.color.push(...color); this.dash.push(dash[0] ?? 0, dash[1] ?? 0, dash[2] ?? 0, dash[3] ?? 0); this.speed.push(speed);
  }
  private face() {
    const n = this.speed.length - 4;
    this.index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
  }
  /** A filled shape with four corners, given as top left, top right, bottom left, bottom right. */
  quad(corners: [number, number][], color: Color) {
    for (const [u, v] of corners) this.vertex(u, v, u, v, 0, 0, 0, color, 0, [], 0);
    this.face();
  }
  rect(u: number, v: number, w: number, h: number, color: Color) { this.quad([[u, v], [u + w, v], [u, v + h], [u + w, v + h]], color); }
  /** A line of a fixed width in pixels between two world points. */
  line(u1: number, v1: number, u2: number, v2: number, width: number, color: Color, style: LineStyle = {}) {
    const soft = style.soft ? 1 : 0, dash = style.dash ?? [], speed = style.speed ?? 0;
    for (const [end, side] of [[0, -1], [0, 1], [1, -1], [1, 1]]) this.vertex(u1, v1, u2, v2, end, side, width, color, soft, dash, speed, style.from);
    this.face();
  }
  /** A filled convex shape given as x, y pairs. */
  fan(points: number[], color: Color) {
    const base = this.speed.length;
    for (let i = 0; i < points.length; i += 2) this.vertex(points[i], points[i + 1], points[i], points[i + 1], 0, 0, 0, color, 0, [], 0);
    for (let i = 1; i + 1 < points.length / 2; i++) this.index.push(base, base + i, base + i + 1);
  }
  get empty() { return this.index.length === 0; }
  geometry(): Geometry {
    const f = (v: number[], format: 'float32' | 'float32x2' | 'float32x4') => ({ buffer: new Float32Array(v), format });
    return new Geometry({
      attributes: { aA: f(this.a, 'float32x2'), aB: f(this.b, 'float32x2'), aShape: f(this.shape, 'float32x4'), aColor: f(this.color, 'float32x4'), aDash: f(this.dash, 'float32x4'), aSpeed: f(this.speed, 'float32'), aFrom: f(this.from, 'float32') },
      indexBuffer: new Uint32Array(this.index)
    });
  }
}

const program = () => GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'tilted-plane' });

/** One layer of the plane. `fill` swaps in a new buffer; `aim` follows the camera. */
export class Layer {
  private shader = new Shader({
    glProgram: program(),
    resources: {
      camera: {
        uFocus: { value: new Float32Array(2), type: 'vec2<f32>' }, uCenter: { value: new Float32Array(2), type: 'vec2<f32>' },
        uSize: { value: 1, type: 'f32' }, uTilt: { value: 0, type: 'f32' }, uSquash: { value: SQUASH, type: 'f32' }, uTime: { value: 0, type: 'f32' }
      }
    }
  });
  mesh: Mesh<Geometry, Shader>;
  /** Whether there is anything to draw. */
  has = false;
  constructor() {
    const b = new Builder();
    b.rect(0, 0, 0, 0, [0, 0, 0, 0]);
    this.mesh = new Mesh({ geometry: b.geometry(), shader: this.shader, texture: Texture.EMPTY }) as Mesh<Geometry, Shader>;
    this.mesh.visible = false;
  }
  fill(b: Builder) {
    const old = this.mesh.geometry;
    this.has = !b.empty;
    this.mesh.visible = this.has;
    if (b.empty) return;
    this.mesh.geometry = b.geometry();
    old.destroy(true);
  }
  aim(c: Camera, time: number) {
    const u = this.shader.resources.camera.uniforms;
    u.uFocus[0] = c.u; u.uFocus[1] = c.v; u.uCenter[0] = c.cx; u.uCenter[1] = c.cy;
    u.uSize = c.size; u.uTilt = tilt(c); u.uTime = time;
    this.shader.resources.camera.update();
  }
}
