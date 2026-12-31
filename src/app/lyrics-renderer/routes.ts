const plans = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
type Point = { x: number; y: number };
const tau = Math.PI * 2;
// Sample the street bends once per cue. Both the painted trail and the
// location marker use the same distance, including around tight turns.
function itinerary(points: Point[]) {
  const stops = [{ ...points[0], distance: 0 }];
  let distance = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    for (let j = 1; j <= 48; j++) {
      const u = j / 48;
      const x = a.x + (b.x - a.x) * (u + 0.042 * Math.sin(tau * u));
      const y =
        a.y +
        (b.y - a.y) * u * u * (3 - 2 * u) +
        Math.sin(tau * u) ** 3 * (b.x - a.x) * 0.072;
      const last = stops[stops.length - 1];
      distance += Math.hypot(x - last.x, y - last.y);
      stops.push({ x, y, distance });
    }
  }
  return { stops, distance };
}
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
  const plan = map && points.length > 1 ? itinerary(points) : undefined;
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
      if (streets) {
        ctx.drawImage(
          streets,
          -w * (0.2 + 0.0008 * amount * Math.sin(t * 0.31)),
          -h * (0.3 + 0.0008 * amount * Math.cos(t * 0.31)),
        );
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        if (plan) {
          const { stops, distance } = plan;
          const travel = p * distance;
          ctx.beginPath();
          for (const stop of stops) ctx.lineTo(stop.x, stop.y);
          stroke(0.76, 8, "#102b45");
          stroke(0.36, 4);
          ctx.beginPath();
          ctx.moveTo(stops[0].x, stops[0].y);
          let j = 1;
          for (; j < stops.length - 1 && stops[j].distance < travel; j++)
            ctx.lineTo(stops[j].x, stops[j].y);
          const a = stops[j - 1],
            b = stops[j];
          const f =
            (travel - a.distance) / Math.max(0.001, b.distance - a.distance);
          const x = a.x + f * (b.x - a.x),
            y = a.y + f * (b.y - a.y);
          ctx.lineTo(x, y);
          stroke(0.22, 11);
          stroke(1, 4.5);
          for (const stop of points) dot(stop.x, stop.y, 4, 1, "white");
          const end = stops[stops.length - 1];
          dot(end.x, end.y, 7, 1, "#ff605a");
          dot(end.x, end.y, 3, 1, "white");
          const wave = (t * 0.85) % 1;
          dot(x, y, 12 + wave * 20, 0.36 * (1 - wave));
          dot(x, y, 9, 1, "white");
          dot(x, y, 6.5, 1, "#247fff");
          return;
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
        } else if (!map) {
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
