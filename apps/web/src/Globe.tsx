import { useEffect, useRef } from 'react';
import { globe } from './globe.ts';
import type { GlobeLook } from './globe.ts';

/** A painted planet. The box it takes is its own radius; the glow and any ring spill over it. */
export function Globe({ url, className = '', ...look }: GlobeLook & { url: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const key = `${url}|${JSON.stringify(look)}`;
  useEffect(() => {
    let live = true;
    void globe(url, look).then(({ canvas, css }) => {
      const to = ref.current;
      if (!live || !to) return;
      to.width = canvas.width; to.height = canvas.height;
      to.style.width = to.style.height = `${css}px`;
      to.getContext('2d')!.drawImage(canvas, 0, 0);
      to.dataset.painted = 'yes';
    }, () => {});
    return () => { live = false; };
  }, [key]);
  return <span className={`globe ${className}`} style={{ width: look.r * 2, height: look.r * 2 }} aria-hidden="true"><canvas ref={ref} width={1} height={1} /></span>;
}
