const plans = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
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
  const map = design === "native-design-map",
    web = design === "web",
    tree = design === "branches";
  const labels = Array.from(
    host.querySelectorAll<HTMLElement>(map ? "p" : ".piece"),
  ).filter((word) => word.getClientRects().length && word.textContent);
  const bounds = canvas.getBoundingClientRect();
  const points = labels.map((word, i) => {
    const box = word.getBoundingClientRect();
    return {
      x: ((box.left - bounds.left + box.width / 2) * w) / bounds.width,
      y:
        ((box.top -
          bounds.top +
          (map
            ? box.height + 9
            : i % 2 === 0
              ? -0.16 * box.height
              : 1.16 * box.height)) *
          h) /
        bounds.height,
    };
  });
  const stars = Array.from({ length: 50 + amount * 2 }, (_, i) => ({
    x: w * ((i * 0.618034) % 1),
    y: h * (((i * 73) % 151) / 151),
    r: 1 + (i % 4),
  }));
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
  function streetPlan() {
    const streets = document.createElement("canvas");
    streets.width = w * 1.4;
    streets.height = h * 1.6;
    const c = streets.getContext("2d")!;
    c.translate(w * 0.68, h * 0.76);
    c.rotate(-0.32);
    const grid = Math.max(24, w / 21);
    for (let i = -24; i < 24; i++)
      for (let j = -22; j < 22; j++) {
        const x = grid * i,
          y = grid * j;
        c.fillStyle =
          (i * j) % 11 === 3
            ? "#41756c85"
            : (i + j) % 4
              ? "#607ba42e"
              : "#96b4cd32";
        c.beginPath();
        c.roundRect(
          x,
          y,
          grid * (i % 4 ? 0.92 : 0.78),
          grid * (j % 5 ? 0.91 : 0.74),
          grid * 0.1,
        );
        c.fill();
      }
    c.beginPath();
    c.moveTo(-w, -h * 0.3);
    c.bezierCurveTo(-w * 0.33, h * 0.9, 0, -h * 0.65, w, h * 0.25);
    c.strokeStyle = "#23669495";
    c.lineWidth = grid * 1.42;
    c.stroke();
    return streets;
  }
  let streets = map ? plans.get(canvas) : undefined;
  if (
    map &&
    (!streets ||
      streets.width !== Math.floor(w * 1.4) ||
      streets.height !== Math.floor(h * 1.6))
  ) {
    streets = streetPlan();
    plans.set(canvas, streets);
  }
  const origin: Point = { x: w * 0.5, y: h * 0.5 };
  return {
    dispose() {},
    draw(t: number, p: number, focus: number) {
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      if (streets) {
        ctx.drawImage(
          streets,
          -w * (0.12 + (0.14 * p * amount) / 85),
          -h * (0.34 - (0.13 * p * amount) / 85),
        );
        ctx.lineCap = "round";
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1],
            b = points[i];
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.bezierCurveTo(b.x, a.y, a.x, b.y, b.x, b.y);
          stroke(0.76, 8, "#102b45");
          stroke(0.26, 4);
          const u =
            points.length === 2
              ? p
              : i === 1
                ? Math.min(1, p * 2)
                : Math.max(0, p * 2 - 1);
          ctx.setLineDash([
            Math.max(0.01, u * Math.hypot(b.x - a.x, b.y - a.y) * 1.23),
            w + h,
          ]);
          stroke(0.96, 4);
          ctx.setLineDash([]);
          if (points.length > 2 && (p < 0.5 ? i !== 1 : i !== 2)) continue;
          dot(
            a.x + (b.x - a.x) * (3 * u - 6 * u * u + 4 * u ** 3),
            a.y + (b.y - a.y) * u * u * (3 - 2 * u),
            6,
            1,
            "white",
          );
        }
      } else if (web) {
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
            (ring + p) * 0.09 * (1 + 0.05 * Math.sin(t * 2 + ring));
          ctx.beginPath();
          for (let j = 0; j <= count; j++) {
            const angle = (j * tau) / count + t * 0.06;
            const x = w * (0.5 + radius * Math.cos(angle)),
              y = h * (0.5 + radius * Math.sin(angle));
            ctx.lineTo(x, y);
            if (j % 3 === 0) dotOnPath(x, y);
          }
          stroke(0.42 * (1 - radius), 0.9);
        }
      } else if (!tree) {
        stars.forEach(({ x, y, r }, i) => {
          dot(
            (x + t * r * 3) % w,
            y + r * Math.sin(i + t),
            r * 0.5,
            0.42 + 0.31 * Math.sin(i + t * 1.3),
            i % 4 ? "white" : accent,
          );
        });
      }
      points.forEach(({ x, y }, i) => {
        const active = i === (map ? 1 : focus),
          level = active ? 1 : 0.53;
        if (tree) {
          const sign = i % 2 ? 1 : -1;
          const trunk = h * (0.5 + 0.38 * sign);
          ctx.beginPath();
          ctx.moveTo(w * 0.03, trunk);
          ctx.bezierCurveTo(x * 0.43, trunk, x, trunk, x, y);
          stroke(active ? 0.92 : 0.42, active ? 2.6 : 1.45);
          for (let k = 1; k <= 3 + amount / 25; k++) {
            const u = k * 0.074,
              tx = x + Math.sin(k * 73 + i) * w * 0.055,
              ty = y + (trunk - y) * (u + 0.24) + Math.sin(t + i) * 5;
            line(x, y + (trunk - y) * u, tx, ty, 0.38);
            dot(
              tx,
              ty,
              2.4 + (active ? 1.4 : 0),
              0.58 + 0.32 * Math.sin(t * 3 + k),
            );
          }
        } else if (!map) {
          const a = points[i - 1] ?? origin;
          line(a.x, a.y, x, y, level, 1.2);
          if (active) {
            const u = (t * 1.4) % 1;
            dot(a.x + (x - a.x) * u, a.y + (y - a.y) * u, 3, 0.92, "white");
          }
          if (web) line(x, y, w * 0.5, h * 0.5, 0.52);
          else {
            const sx = x + w * 0.048 * Math.sin(i * 2 + t * 0.25),
              sy = y + (i % 2 ? 1 : -1) * h * 0.21;
            line(x, y, sx, sy, 0.6);
            dot(sx, sy, 2, 0.92, "white");
            line(sx - 6, sy, sx + 6, sy, 0.64);
            line(sx, sy - 6, sx, sy + 6, 0.64);
          }
        }
        dot(x, y, (active ? 14 : 8) + Math.sin(t * 3 + i) * 3, 0.15);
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
