// An illustrated waterfront strip. Distance always increases, including on long songs.
const coast = (x: number) =>
  -310 + 102 * Math.sin(x / 495) + 46 * Math.sin(x / 186);
// Both the map tiles and the animated route use these street intersections.
export const grid = { width: 98, height: 68, tilt: 0.17 };
function stop(i: number) {
  const col = i * 3;
  const blocks = [0, 2, 1, 3, 0, 1, 3, 2, 0, 3, 1, 2];
  const row =
    blocks[i % blocks.length] -
    Math.round((col * grid.width * grid.tilt) / grid.height);
  return { col, row };
}
function intersection(col: number, row: number) {
  const x = col * grid.width,
    y = row * grid.height;
  return { x: x - grid.tilt * y, y: y + grid.tilt * x };
}
// A leg runs along one avenue, turns onto a cross street and exits on the next avenue.
export function streetLeg(i: number) {
  const a = stop(i),
    b = stop(i + 1);
  const turn = a.col + 1 + (i % 2);
  return [
    intersection(a.col, a.row),
    intersection(turn, a.row),
    intersection(turn, b.row),
    intersection(b.col, b.row),
  ];
}
// Trace the exact corners up to the current distance. The same endpoint
// drives both the canvas and the floating lyric label.
export function traceLeg(index: number, progress: number) {
  const points = streetLeg(index);
  const lengths = points
    .slice(1)
    .map((b, j) => Math.hypot(b.x - points[j].x, b.y - points[j].y));
  let remaining = progress * lengths.reduce((a, b) => a + b, 0);
  const trail = [points[0]];
  for (let j = 0; j < lengths.length; j++) {
    const a = points[j],
      b = points[j + 1];
    if (remaining < lengths[j]) {
      const p = remaining / lengths[j];
      trail.push({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p });
      break;
    }
    trail.push(b);
    remaining -= lengths[j];
  }
  return trail;
}
export function walkPoint(index: number, count: number) {
  const pos = Math.max(0, Math.min(count - 1, index)),
    i = Math.floor(pos);
  return traceLeg(i, pos - i).at(-1)!;
}
export function travelProgress(elapsed: number, span: number, speed: number) {
  const u = Math.min(
    1,
    Math.max(
      0,
      elapsed /
        Math.max(
          1,
          Math.min(span, (span * 0.94 * 100) / speed, 420000 / speed),
        ),
    ),
  );
  return u * u * (3 - 2 * u);
}

const tileWidth = 1024,
  tileHeight = 2048;
// Each cached tile continues the same shoreline across its edges.
function district(tile: number) {
  const layer = document.createElement("canvas");
  layer.width = tileWidth;
  layer.height = tileHeight;
  const c = layer.getContext("2d")!;
  const start = tile * tileWidth,
    end = start + tileWidth;
  c.translate(-start, tileHeight / 2);
  const sea = c.createLinearGradient(0, -850, 0, -120);
  sea.addColorStop(0, "#10233e");
  sea.addColorStop(1, "#214e72");
  c.fillStyle = sea;
  c.fillRect(start, -1024, tileWidth, tileHeight);
  for (let x = start - 128; x < end + 128; x += 64) {
    const len = 74 + 41 * Math.cos(x * 0.021);
    c.fillStyle = "#385069";
    c.fillRect(x - 9, coast(x) - len, 18, len + 15);
  }
  const shore = new Path2D();
  for (let x = start; x <= end; x += 8) shore.lineTo(x, coast(x));
  c.lineWidth = 9;
  c.strokeStyle = "#547392";
  c.stroke(shore);
  shore.lineTo(end, 1024);
  shore.lineTo(start, 1024);
  shore.closePath();
  c.clip(shore);
  c.fillStyle = "#3a485e";
  c.fillRect(start, -1024, tileWidth, tileHeight);
  c.save();
  // Staggered blocks, pocket parks and avenues. Keep contrast below the route.
  const { tilt, width, height } = grid;
  c.transform(1, tilt, -tilt, 1, 0, 0);
  // Convert the tile origin into global street coordinates so roads meet.
  const gridX = start / (1 + tilt * tilt);
  const col = Math.floor(gridX / width),
    row = Math.floor((-gridX * tilt) / height);
  for (let i = col - 5; i <= col + 16; i++) {
    for (let j = row - 18; j < row + 19; j++) {
      const x = i * width,
        y = j * height;
      const park = Math.sin(i * 2.81 + j * 14.77) > 0.88;
      c.fillStyle = park ? "#205046" : "#1d2a40";
      c.fillRect(x + 3, y + 3, width - 6, height - 6);
      c.fillStyle = park ? "#285b4c" : "#28374d";
      for (let b = 0; b < 3; b++)
        c.fillRect(x + 8 + b * 26, y + 8, 22, 28 + 15 * Math.sin(i + j * b));
    }
  }
  c.restore();
  return layer;
}

export function walkPainter(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d");
  if (!c) return;
  const tiles = new Map<number, HTMLCanvasElement>();
  return (index: number, total: number, p: number, travel: number) => {
    const w = canvas.width,
      h = canvas.height;
    const pos = Math.max(0, index - 1 + p);
    const here = walkPoint(pos, total);
    const scale = w / (2180 - 560 * travel);
    const sy = Math.max(h / 1540, Math.min(scale, h / 935));
    // Pull back for the full journey and leave space for the trail to build.
    const prev = walkPoint(index - 1, total),
      next = walkPoint(index, total);
    const camera = prev.x + (next.x - prev.x) * p;
    const left = camera - (w * (0.37 + 0.21 * Math.min(1, pos / 3))) / scale;
    const cx = (here.x - left) * scale;
    const top = 100 - (h * 0.65) / sy;
    const cy = (here.y - top) * sy;
    const host = canvas.parentElement!;
    host.style.setProperty("--pin-x", (cx / w) * 100 + "%");
    host.style.setProperty("--pin-y", (cy / h) * 100 + "%");
    const first = Math.floor(left / tileWidth),
      last = Math.floor((left + w / scale) / tileWidth);
    for (const key of tiles.keys())
      if (key < first - 1 || key > last + 1) tiles.delete(key);
    c.setTransform(scale, 0, 0, sy, -left * scale, -top * sy);
    for (let i = first; i <= last; i++) {
      let layer = tiles.get(i);
      if (!layer) {
        layer = district(i);
        tiles.set(i, layer);
      }
      c.drawImage(
        layer,
        i * tileWidth,
        -1024,
        tileWidth + 0.5 / scale,
        tileHeight,
      );
    }
    c.resetTransform();
    const start = Math.max(0, index - 11);
    const trail = new Path2D();
    const vertex = (pt: { x: number; y: number }) =>
      trail.lineTo((pt.x - left) * scale, (pt.y - top) * sy);
    for (let i = start; i < index; i++) {
      const leg = i === index - 1 ? traceLeg(i, p) : streetLeg(i);
      leg.forEach(vertex);
    }
    trail.lineTo(cx, cy);
    const r = Math.max(2, Math.min(w, h) / 110);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = "#092752";
    c.lineWidth = r * 2.7;
    c.stroke(trail);
    c.strokeStyle = "#2899ff";
    c.lineWidth = r * 1.65;
    c.stroke(trail);
    c.strokeStyle = "#7cd5ff";
    c.lineWidth = r * 0.58;
    c.stroke(trail);
    const dot = (x: number, y: number, radius: number, color: string) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, radius, 0, Math.PI * 2);
      c.fill();
    };
    for (let i = start; i < index; i++) {
      const a = walkPoint(i, total);
      dot((a.x - left) * scale, (a.y - top) * sy, r * 1.35, "#d6f4ff");
      dot((a.x - left) * scale, (a.y - top) * sy, r * 0.77, "#177ce8");
    }
    dot(cx, cy, r * 5, "#159aff35");
    dot(cx, cy, r * 2.75, "#fff");
    dot(cx, cy, r * 1.92, "#168dff");
  };
}
