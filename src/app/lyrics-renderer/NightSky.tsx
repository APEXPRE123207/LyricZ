import { useLayoutEffect, useRef } from "react";

// A persistent exposure behind the stage. Only the foreground stars need
// to animate. Keep the same sky when a new lyric arrives or the song pauses.
export function NightSky({ density }: { density: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current!;
    function render() {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      const ratio = Math.min(devicePixelRatio, Math.sqrt(3000000 / (w * h)));
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.scale(ratio, ratio);
      let seed = 1527;
      const rand = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296;
      const count = Math.round(
        (260 + density * 22) * Math.max(0.18, (w * h) / 1400000),
      );
      for (let i = 0; i < count; i++) {
        const x = rand() * w;
        const cloud = i % 3 === 0;
        const y = cloud
          ? h * (0.8 - (0.65 * x) / w + (rand() + rand() - 1) * 0.36)
          : rand() * h;
        const brightness = rand() ** 4;
        const r = (0.42 + brightness * 1.28) * (cloud ? 0.62 : 1);
        if (brightness > 0.87 && !cloud) {
          const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 6);
          halo.addColorStop(0, "#adcfff7a");
          halo.addColorStop(1, "#8baaff00");
          ctx.fillStyle = halo;
          ctx.fillRect(x - r * 6, y - r * 6, r * 12, r * 12);
        }
        ctx.fillStyle = i % 7 === 0 ? "#ffe4bd" : "#d4e7ff";
        ctx.globalAlpha = 0.32 + brightness * 0.64;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    canvas.addEventListener("contextrestored", render);
    return () => {
      observer.disconnect();
      canvas.removeEventListener("contextrestored", render);
    };
  }, [density]);
  return <canvas ref={ref} className="night-sky" aria-hidden="true" />;
}
