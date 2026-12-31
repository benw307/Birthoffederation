// Small pictures the map draws itself (stars, badges, task force pills, numbered marks), each made once.
import { Texture } from 'pixi.js';
import { insigniaUrl, shipUrl, starUrl } from '../art.ts';

const SUNS: Record<string, string> = { Yellow: '#ffd36b', White: '#cfe4ff', Orange: '#ff9a5a', Red: '#ff7458', Blue: '#7fb4ff', Green: '#8fe59a' };

export class Textures {
  private made = new Map<string, Texture>();
  private images = new Map<string, Promise<HTMLImageElement>>();
  private redraw: () => void;
  constructor(redraw: () => void) { this.redraw = redraw; }

  private image(url: string) {
    let p = this.images.get(url);
    if (!p) this.images.set(url, p = new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = fail; i.src = url; }));
    return p;
  }
  /** A canvas texture, drawn now and again when its picture has loaded. */
  private make(key: string, w: number, h: number, url: string | undefined, draw: (g: CanvasRenderingContext2D, image?: HTMLImageElement) => void): Texture {
    let t = this.made.get(key);
    if (t) return t;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext('2d')!;
    draw(g);
    t = Texture.from(canvas);
    this.made.set(key, t);
    if (url) this.image(url).then(image => { g.clearRect(0, 0, w, h); draw(g, image); t!.source.update(); this.redraw(); }, () => {});
    return t;
  }

  /** 96 pixels square: a bright point with four rays in a glow of its colour; the odd ones keep their own picture. */
  star(type: string): Texture {
    const color = SUNS[type];
    return this.make(`star:${type}`, 96, 96, color ? undefined : starUrl(type.toLowerCase()), (g, image) => {
      const glow = g.createRadialGradient(48, 48, 0, 48, 48, 48), c = color ?? '#8fb4ff';
      glow.addColorStop(0, c + 'dd'); glow.addColorStop(0.2, c + '77'); glow.addColorStop(0.55, c + '1c'); glow.addColorStop(1, c + '00');
      g.fillStyle = glow; g.fillRect(0, 0, 96, 96);
      if (!color) { if (image) g.drawImage(image, 24, 24, 48, 48); return; }
      g.globalCompositeOperation = 'lighter';
      for (const flat of [true, false]) {
        const ray = g.createLinearGradient(flat ? 8 : 48, flat ? 48 : 8, flat ? 88 : 48, flat ? 48 : 88);
        ray.addColorStop(0, c + '00'); ray.addColorStop(0.5, '#ffffff'); ray.addColorStop(1, c + '00');
        g.fillStyle = ray;
        g.fillRect(flat ? 8 : 46.5, flat ? 46.5 : 8, flat ? 80 : 3, flat ? 3 : 80);
      }
      const core = g.createRadialGradient(48, 48, 0, 48, 48, 15);
      core.addColorStop(0, '#ffffff'); core.addColorStop(0.45, '#ffffffee'); core.addColorStop(0.7, c + 'aa'); core.addColorStop(1, c + '00');
      g.fillStyle = core; g.fillRect(28, 28, 40, 40);
      g.globalCompositeOperation = 'source-over';
    });
  }
  badge(insignia: string): Texture {
    return this.make(`badge:${insignia}`, 48, 48, insigniaUrl(insignia), (g, image) => { if (image) fit(g, image, 0, 0, 48, 48); });
  }
  pill(insignia: string, color: string, count: number, cloak: boolean): Texture {
    return this.make(`pill:${insignia}:${count}:${cloak}`, 88, 48, insigniaUrl(insignia), (g, image) => {
      g.beginPath(); g.roundRect(3, 3, 82, 42, 21);
      g.fillStyle = '#030712'; g.fill();
      g.lineWidth = 4; g.strokeStyle = color; g.setLineDash(cloak ? [8, 6] : []); g.stroke();
      if (image) fit(g, image, 10, 8, 32, 32);
      g.fillStyle = '#fff'; g.font = '800 26px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(count), 62, 25);
    });
  }
  /** Outposts are a diamond, starbases a diamond with a ring: shape tells them apart. */
  station(color: string, base: boolean): Texture {
    return this.make(`station:${color}:${base}`, 48, 48, undefined, g => {
      g.strokeStyle = color; g.fillStyle = '#030712'; g.lineWidth = 4;
      if (base) { g.beginPath(); g.arc(24, 24, 21, 0, 7); g.stroke(); }
      g.beginPath(); g.moveTo(24, 8); g.lineTo(40, 24); g.lineTo(24, 40); g.lineTo(8, 24); g.closePath(); g.fill(); g.stroke();
    });
  }
  mark(n: number, current: boolean): Texture {
    return this.make(`mark:${n}:${current}`, 112, 112, undefined, g => {
      if (current) for (const [r, a] of [[42, 0.6], [54, 0.25]]) { g.beginPath(); g.arc(56, 56, r, 0, 7); g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 3; g.stroke(); }
      g.beginPath(); g.arc(56, 56, 28, 0, 7);
      g.fillStyle = current ? '#fff' : '#f4c96b'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#02050d'; g.stroke();
      g.fillStyle = '#0a0a12'; g.font = '850 28px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(n), 56, 58);
    });
  }
  ship(art: string): Texture {
    const url = shipUrl(art);
    return this.make(`ship:${art}`, 128, 104, url, (g, image) => { if (image) fit(g, image, 0, 0, 128, 104); });
  }
}
function fit(g: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const k = Math.min(w / image.width, h / image.height);
  g.drawImage(image, x + (w - image.width * k) / 2, y + (h - image.height * k) / 2, image.width * k, image.height * k);
}
