// A lit, turning-toward-the-sun planet painted once from its flat map (assets/botf2/planets). The small map is given
// detail with noise, clouds and city lights. It is painted in short slices so a phone stays responsive, and kept, so
// each planet is painted once. No three.js: this is a few hundred thousand pixels of plain arithmetic.

export type GlobeLook = {
  /** Radius in CSS pixels. */
  r: number; atmosphere?: string; rotation?: number; clouds?: number; cities?: boolean; gas?: boolean; rings?: boolean;
  light?: [number, number, number];
};

const hash = (x: number, y: number) => {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y);
  let f = x - i, g = y - j;
  f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g;
}
function fbm(x: number, y: number, octaves: number) {
  let s = 0, a = .5, t = 0;
  for (let i = 0; i < octaves; i++) { s += a * noise(x, y); t += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= .5; }
  return s / t;
}
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const ramp = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const HALO = 1.14, TILT = .3;

const images = new Map<string, Promise<ImageData>>();
function pixels(url: string): Promise<ImageData> {
  let p = images.get(url);
  if (!p) images.set(url, p = new Promise((done, fail) => {
    const i = new Image();
    i.onload = () => {
      const c = document.createElement('canvas');
      c.width = i.width; c.height = i.height;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(i, 0, 0);
      done(g.getImageData(0, 0, i.width, i.height));
    };
    i.onerror = fail;
    i.src = url;
  }));
  return p;
}

const rest = () => new Promise<void>(done => setTimeout(done, 0));

async function paint(url: string, look: GlobeLook, dpr: number): Promise<HTMLCanvasElement> {
  const map = await pixels(url), T = map.data, W = map.width, H = map.height;
  const R = Math.max(2, Math.round(look.r * dpr)), S = Math.ceil(R * 2 * HALO);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const c = canvas.getContext('2d')!, out = c.createImageData(S, S), d = out.data;
  const A = rgb(look.atmosphere ?? '#9ab8e8');
  const light = look.light ?? [-.62, -.4, .66], l = Math.hypot(...light), Lx = light[0] / l, Ly = light[1] / l, Lz = light[2] / l;
  const ct = Math.cos(TILT), st = Math.sin(TILT), rot = look.rotation ?? .1, gas = !!look.gas;
  // small globes need no fine detail, and painting it would only cost time
  const fine = R > 60, k = gas ? 6 : 22, warp = gas ? .02 : .03;
  let u = 0, v = 0;
  const sample = (channel: number) => {
    const x = ((u % 1) + 1) % 1 * W, y = clamp(v, 0, .999) * (H - 1);
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, i2 = (i + 1) % W, j2 = Math.min(H - 1, j + 1);
    return (T[(j * W + i) * 4 + channel] * (1 - f) + T[(j * W + i2) * 4 + channel] * f) * (1 - g)
      + (T[(j2 * W + i) * 4 + channel] * (1 - f) + T[(j2 * W + i2) * 4 + channel] * f) * g;
  };
  let slice = performance.now();
  for (let py = 0; py < S; py++) {
    if (performance.now() - slice > 10) { await rest(); slice = performance.now(); }
    for (let px = 0; px < S; px++) {
      const X = (px + .5 - S / 2) / R, Y = (py + .5 - S / 2) / R, q = X * X + Y * Y, o = (py * S + px) * 4;
      if (q >= 1) {
        const m = Math.sqrt(q), e = (m - 1) / (HALO - 1);
        if (e < 1) {
          const sun = clamp((X * Lx + Y * Ly) / m * .75 + .42);
          d[o] = A[0]; d[o + 1] = A[1]; d[o + 2] = A[2]; d[o + 3] = Math.pow(1 - e, 2.6) * 158 * sun;
        }
        continue;
      }
      const Z = Math.sqrt(1 - q), nx = X * ct + Y * st, ny = -X * st + Y * ct;
      const lon = Math.atan2(nx, Z) / (2 * Math.PI) + rot, lat = Math.asin(clamp(ny, -1, 1)) / Math.PI + .5;
      const wx = fine ? fbm(lon * k * 3, lat * k * 1.5, 3) - .5 : 0, wy = fine ? fbm(lon * k * 3 + 50, lat * k * 1.5 + 50, 3) - .5 : 0;
      u = lon + wx * warp; v = lat + wy * warp * (gas ? .4 : 1);
      let r = sample(0), g = sample(1), b = sample(2);
      if (fine) { const grain = 1 + (fbm(lon * k * 9, lat * k * 4.5, 3) - .5) * (gas ? .18 : .55); r *= grain; g *= grain; b *= grain; }
      const dl = X * Lx + Y * Ly + Z * Lz, lit = ramp(-.12, .75, dl) + .03;
      const land = look.cities && dl < .12 ? (sample(0) > sample(2) * .82 ? 1 : .12) : 0;
      if (look.clouds) {
        const cw = fbm(lon * 14 + fbm(lon * 7, lat * 5, 3) * 2.2, lat * 11, 4), m = ramp(.55 - look.clouds * .12, .78, cw);
        r += (244 - r) * m; g += (248 - g) * m; b += (255 - b) * m;
      }
      const rim = Math.pow(1 - Z, 3) * ramp(-.3, .6, dl) * 1.15;
      r = r * lit + A[0] * rim; g = g * lit + A[1] * rim; b = b * lit + A[2] * rim;
      if (land) {
        const spark = ramp(.8, .98, noise(lon * 620, lat * 330)) * ramp(.48, .66, fbm(lon * 30, lat * 17, 3)) * land * ramp(.12, -.1, dl) * Z;
        r += 255 * spark; g += 190 * spark; b += 95 * spark;
      }
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = clamp((1 - Math.sqrt(q)) * R) * 255;
    }
  }
  c.putImageData(out, 0, 0);
  if (!look.rings) return canvas;
  // a ring passes behind the planet and then in front of it
  const big = document.createElement('canvas');
  big.width = big.height = Math.round(S * 1.7);
  const x = big.getContext('2d')!, mid = big.width / 2;
  const ring = (from: number, to: number) => {
    x.strokeStyle = 'rgba(232,214,168,.8)'; x.lineWidth = S * .09;
    x.beginPath(); x.ellipse(mid, mid, S * .72, S * .2, -.28, from, to); x.stroke();
  };
  ring(Math.PI, 2 * Math.PI);
  x.drawImage(canvas, mid - S / 2, mid - S / 2);
  ring(0, Math.PI);
  return big;
}

const painted = new Map<string, Promise<HTMLCanvasElement>>();
/** Planets are painted one at a time, so a screen full of them does not fight for the processor. */
let queue: Promise<unknown> = Promise.resolve();

export function globe(url: string, look: GlobeLook): Promise<{ canvas: HTMLCanvasElement; css: number }> {
  const dpr = Math.min(window.devicePixelRatio || 1, look.r > 120 ? 1.5 : 2);
  const key = `${url}|${JSON.stringify(look)}|${dpr}`;
  let p = painted.get(key);
  if (!p) {
    p = queue.then(() => paint(url, look, dpr));
    queue = p.catch(() => {});
    painted.set(key, p);
    // the oldest are let go: a long game visits many worlds
    if (painted.size > 60) painted.delete(painted.keys().next().value!);
  }
  return p.then(canvas => ({ canvas, css: canvas.width / dpr }));
}
