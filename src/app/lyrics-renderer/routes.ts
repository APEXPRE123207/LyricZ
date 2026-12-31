type Point = { x: number; y: number };
const tau = Math.PI * 2;
export function routes(
  canvas: HTMLCanvasElement,
  design: string,
  amount: number,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width,
    h = canvas.height;
  const accent =
    getComputedStyle(canvas).getPropertyValue("--lyric-accent").trim() ||
    "#70d9ff";
  const host = canvas.parentElement!;
  const web = design === "web",
    tree = design === "branches";
  const labels = Array.from(
    host.querySelectorAll<HTMLElement>(".piece"),
  ).filter((word) => word.getClientRects().length && word.textContent);
  const bounds = canvas.getBoundingClientRect();
  const points = labels.map((word, i) => {
    const box = word.getBoundingClientRect();
    return {
      x: ((box.left - bounds.left + box.width / 2) * w) / bounds.width,
      y:
        ((box.top -
          bounds.top +
          (i % 2 === 0 ? -0.16 * box.height : 1.16 * box.height)) *
          h) /
        bounds.height,
    };
  });
  const width = Math.max(1, Math.min(w, h) / 440);
  function dot(x: number, y: number, r: number, alpha: number, color = accent) {
    ctx!.globalAlpha = alpha;
    ctx!.fillStyle = color;
    ctx!.beginPath();
    ctx!.arc(x, y, r * width, 0, tau);
    ctx!.fill();
  }
  function stroke(alpha: number, size = 1, color = accent) {
    ctx!.globalAlpha = alpha;
    ctx!.strokeStyle = color;
    ctx!.lineWidth = size * width;
    ctx!.stroke();
  }
  function line(
    x: number,
    y: number,
    u: number,
    v: number,
    alpha: number,
    size = 1,
  ) {
    ctx!.beginPath();
    ctx!.moveTo(x, y);
    ctx!.lineTo(u, v);
    stroke(alpha, size);
  }
  const origin: Point = { x: w * 0.5, y: h * 0.5 };
  return {
    dispose() {},
    draw(t: number, p: number, focus: number, wordProgress?: number | null) {
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      const target =
        focus >= 0
          ? focus
          : Math.min(points.length - 1, Math.floor(p * points.length));
      const progress =
        wordProgress ??
        (focus >= 0 ? 1 : Math.min(1, p * points.length - target));
      const pulse = Math.sin(Math.PI * progress);
      if (web) {
        const count = 10 + Math.round(amount * 0.1);
        for (let j = 0; j < count; j++) {
          const angle = (j * tau) / count + t * 0.06;
          line(
            w / 2,
            h / 2,
            w / 2 + w * Math.cos(angle),
            h / 2 + h * Math.sin(angle),
            0.22,
          );
        }
        for (let ring = 0; ring < 8; ring++) {
          const radius =
            (ring + 1) * 0.085 * (1 + 0.035 * Math.sin(t * 2 + ring));
          const ripple = Math.exp(-((progress * 8 - ring) ** 2) * 0.55);
          ctx.beginPath();
          for (let j = 0; j <= count; j++) {
            const angle = (j * tau) / count + t * 0.06;
            const x = w * (0.5 + radius * Math.cos(angle)),
              y = h * (0.5 + radius * Math.sin(angle));
            if (!j) ctx.moveTo(x, y);
            else {
              const mid = angle - Math.PI / count;
              const tension = radius * (0.84 + 0.08 * ripple);
              ctx.quadraticCurveTo(
                w * (0.5 + tension * Math.cos(mid)),
                h * (0.5 + tension * Math.sin(mid)),
                x,
                y,
              );
            }
            if (j % 3 === 0) dotOnPath(x, y);
          }
          stroke((0.32 + 0.48 * ripple) * (1 - radius), 0.9 + ripple);
        }
      }
      points.forEach(({ x, y }, i) => {
        const active = i === target,
          level = active ? 1 : i < target ? 0.67 : 0.32;
        if (tree) {
          const sign = i % 2 ? 1 : -1;
          const trunk = h * (0.5 + 0.38 * sign);
          const base = w * 0.03,
            control = x * 0.43;
          const sampleX = (u: number) =>
            base * (1 - u) ** 3 +
            3 * control * u * (1 - u) ** 2 +
            x * u * u * (3 - 2 * u);
          const sampleY = (u: number) => trunk + (y - trunk) * u ** 3;
          const growth = active
            ? 0.4 + 0.6 * (1 - (1 - progress) ** 3)
            : i < target
              ? 1
              : 0.4;
          ctx.beginPath();
          ctx.moveTo(base, trunk);
          ctx.bezierCurveTo(control, trunk, x, trunk, x, y);
          stroke(0.16, 1.2);
          ctx.beginPath();
          ctx.moveTo(base, trunk);
          ctx.bezierCurveTo(
            base + (control - base) * growth,
            trunk,
            base * (1 - growth) ** 2 +
              2 * control * (1 - growth) * growth +
              x * growth ** 2,
            trunk,
            sampleX(growth),
            sampleY(growth),
          );
          stroke(level * 0.88, active ? 2.6 : 1.45);
          for (let k = 1; k <= 3 + amount / 25; k++) {
            const u = 0.97 - k * 0.065;
            if (u >= growth) continue;
            const reach = Math.min(1, (growth - u) * 9);
            const ax = sampleX(u),
              ay = sampleY(u);
            const tx =
                ax +
                (k % 2 ? 1 : -1) *
                  reach *
                  (0.026 + 0.012 * Math.sin(k * 73 + i + t)) *
                  w,
              ty = ay + reach * (sign * h * 0.07 + Math.sin(t + i) * 5);
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.quadraticCurveTo(tx, ay, tx, ty);
            stroke(level * 0.75);
            dot(
              tx,
              ty,
              reach * (2.4 + (active ? 1.4 : 0)),
              0.58 + 0.32 * Math.sin(t * 3 + k),
            );
          }
        } else {
          const a = points[i - 1] ?? origin;
          line(a.x, a.y, x, y, level, 1.2);
          if (active) {
            const u = 1 - (1 - progress) ** 3;
            for (let j = 7; j >= 0; j--) {
              const d = Math.max(0, u - j * 0.028);
              dot(
                a.x + (x - a.x) * d,
                a.y + (y - a.y) * d,
                3.7 - j * 0.36,
                (1 - j / 8) * 0.92,
                "white",
              );
            }
          }
          if (web) line(x, y, w * 0.5, h * 0.5, 0.52);
        }
        dot(
          x,
          y,
          (active ? 14 + pulse * 8 : 8) + Math.sin(t * 3 + i) * 3,
          0.15,
        );
        dot(x, y, active ? 6 : 3.5, level);
        dot(x, y, 2, 0.9, "white");
      });
    },
  };
  function dotOnPath(x: number, y: number) {
    ctx!.fillStyle = accent;
    ctx!.globalAlpha = 0.5;
    ctx!.fillRect(x, y, 2 * width, 2 * width);
  }
}
