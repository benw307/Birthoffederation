// The outlines of each power's space: the sectors it holds, blurred and traced, so borders run in smooth curves.
// Worked out only when the holdings change.

export type Loop = { x: Float32Array; y: Float32Array };
export type Region = {
  owner: number;
  /** Filled shapes in sector units: runs of whole cells as rectangles, and the pieces cut by the outline. */
  rects: number[]; polys: number[][];
  /** The outline as unbroken lines. */
  loops: [number, number][][];
};

/** Samples to a sector's side. */
const K = 4;
/** Regions stop just short of halfway, so two neighbours' borders run side by side. */
const LEVEL = 0.04;

export function regions(w: number, h: number, owner: Int16Array): Region[] {
  const W = w * K + 2, H = h * K + 2;
  const fields = new Map<number, Float32Array>(), total = new Float32Array(W * H);
  const boxes = new Map<number, [number, number, number, number]>();
  for (let c = 0; c < owner.length; c++) {
    const p = owner[c];
    if (p < 0) continue;
    const x = c % w, y = Math.floor(c / w);
    let box = boxes.get(p);
    if (!box) { boxes.set(p, box = [x, y, x, y]); fields.set(p, new Float32Array(W * H)); }
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
    const f = fields.get(p)!;
    for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) f[(y * K + j + 1) * W + x * K + i + 1] = 1;
  }
  const span = (p: number): [number, number, number, number] => {
    const b = boxes.get(p)!;
    return [Math.max(0, b[0] * K - 2), Math.max(0, b[1] * K - 2), Math.min(W - 1, (b[2] + 1) * K + 3), Math.min(H - 1, (b[3] + 1) * K + 3)];
  };
  const line = new Float32Array(Math.max(W, H));
  for (const [p, f] of fields) {
    const [x0, y0, x1, y1] = span(p);
    // two passes of a small box blur each way
    for (let pass = 0; pass < 2; pass++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) line[x] = f[y * W + x];
        for (let x = x0; x <= x1; x++) f[y * W + x] = ((x - 2 >= x0 ? line[x - 2] : 0) + (x - 1 >= x0 ? line[x - 1] : 0) + line[x] + (x + 1 <= x1 ? line[x + 1] : 0) + (x + 2 <= x1 ? line[x + 2] : 0)) / 5;
      }
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) line[y] = f[y * W + x];
        for (let y = y0; y <= y1; y++) f[y * W + x] = ((y - 2 >= y0 ? line[y - 2] : 0) + (y - 1 >= y0 ? line[y - 1] : 0) + line[y] + (y + 1 <= y1 ? line[y + 1] : 0) + (y + 2 <= y1 ? line[y + 2] : 0)) / 5;
      }
    }
    for (let i = 0; i < f.length; i++) total[i] += f[i];
  }
  const out: Region[] = [];
  const value = new Float32Array(W * H);
  // a sample's place in sector units
  const at = (i: number) => (i - 0.5) / K;
  for (const [p, f] of fields) {
    const [x0, y0, x1, y1] = span(p);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      let rival = 1 - total[i];
      for (const [q, g] of fields) if (q !== p && g[i] > rival) rival = g[i];
      value[i] = f[i] - rival - LEVEL;
    }
    const region: Region = { owner: p, rects: [], polys: [], loops: [] };
    const next = new Map<string, [number, number, number, number]>();
    const key = (x: number, y: number) => `${Math.round(x * 512)},${Math.round(y * 512)}`;
    for (let y = y0; y < y1; y++) {
      let run = -1;
      const flush = (end: number) => { if (run >= 0) { region.rects.push(at(run), at(y), at(end) - at(run), 1 / K); run = -1; } };
      for (let x = x0; x < x1; x++) {
        const corners = [value[y * W + x], value[y * W + x + 1], value[(y + 1) * W + x + 1], value[(y + 1) * W + x]];
        const inside = corners.filter(v => v > 0).length;
        if (inside === 4) { if (run < 0) run = x; continue; }
        flush(x);
        if (!inside) continue;
        const px = [x, x + 1, x + 1, x], py = [y, y, y + 1, y + 1];
        const poly: number[] = [], cross: { x: number; y: number; leaving: boolean }[] = [];
        for (let k = 0; k < 4; k++) {
          const a = corners[k], b = corners[(k + 1) % 4];
          if (a > 0) poly.push(at(px[k]), at(py[k]));
          if ((a > 0) !== (b > 0)) {
            const t = a / (a - b), cx = at(px[k] + (px[(k + 1) % 4] - px[k]) * t), cy = at(py[k] + (py[(k + 1) % 4] - py[k]) * t);
            poly.push(cx, cy);
            cross.push({ x: cx, y: cy, leaving: a > 0 });
          }
        }
        region.polys.push(poly);
        // the outline runs from where the walk round the cell leaves the region to where it comes back in
        for (let k = 0; k < cross.length; k++) if (cross[k].leaving) {
          const to = cross[(k + 1) % cross.length];
          next.set(key(cross[k].x, cross[k].y), [cross[k].x, cross[k].y, to.x, to.y]);
        }
      }
      flush(x1);
    }
    while (next.size) {
      const [first, seg] = next.entries().next().value!;
      next.delete(first);
      const loop: [number, number][] = [[seg[0], seg[1]], [seg[2], seg[3]]];
      for (let k = key(seg[2], seg[3]); next.has(k);) {
        const s = next.get(k)!;
        next.delete(k);
        loop.push([s[2], s[3]]);
        k = key(s[2], s[3]);
      }
      // points on a straight run are dropped, so an outline costs no more pieces than its bends need
      const bends = loop.filter(([x, y], i) => {
        const a = loop[i - 1], b = loop[i + 1];
        return !a || !b || Math.abs((x - a[0]) * (b[1] - y) - (y - a[1]) * (b[0] - x)) > 0.004;
      });
      region.loops.push(bends);
    }
    out.push(region);
  }
  return out;
}

/** Where to write a power's name: the middle of its space, moved onto a sector it holds. */
export function heart(w: number, owner: Int16Array, p: number): [number, number] | null {
  let sx = 0, sy = 0, n = 0;
  for (let c = 0; c < owner.length; c++) if (owner[c] === p) { sx += c % w; sy += Math.floor(c / w); n++; }
  if (n < 6) return null;
  sx /= n; sy /= n;
  let best = 0, d = Infinity;
  for (let c = 0; c < owner.length; c++) if (owner[c] === p) {
    const e = (c % w - sx) ** 2 + (Math.floor(c / w) - sy) ** 2;
    if (e < d) { d = e; best = c; }
  }
  // below the stars in the middle, as far down as the space still goes
  const x = best % w;
  let y = Math.floor(best / w);
  for (let n = 0; n < 2 && owner[(y + 1) * w + x] === p; n++) y++;
  return [x + 0.5, y + 0.75];
}
