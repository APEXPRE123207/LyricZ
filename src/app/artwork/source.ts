import { getArtwork } from "../../platform/media";
const cache = new Map<number, Promise<HTMLImageElement>>();
let sample: HTMLCanvasElement | undefined;
export function landscape() {
  if (sample) return sample;
  const c = document.createElement("canvas");
  c.width = c.height = 896;
  const g = c.getContext("2d")!;
  let seed = 31;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = g.createLinearGradient(0, 0, 100, 600);
  ["#161536", "#633f98", "#e45c86", "#ffab70", "#fff2ad"].forEach((s, i) =>
    sky.addColorStop(i / 4, s),
  );
  g.fillStyle = sky;
  g.fillRect(0, 0, 896, 896);
  for (let i = 0; i < 550; i++) {
    g.fillStyle = "rgba(255,245,230," + rand() + ")";
    const w = rand() ** 5 * 3 + 1;
    g.fillRect(rand() * 896, rand() * 430, w, w);
  }
  const sun = g.createLinearGradient(0, 145, 0, 550);
  sun.addColorStop(0, "#fffeda");
  sun.addColorStop(0.54, "#ffcc69");
  sun.addColorStop(1, "#ff534f");
  g.fillStyle = sun;
  for (let y = -202; y < 202; y++) {
    const x = Math.sqrt(40804 - y * y);
    if (y < 0 || y % 19 > y / 24) g.fillRect(490 - x, 352 + y, 2 * x, 1);
  }
  const lake = g.createLinearGradient(0, 575, 0, 896);
  lake.addColorStop(0, "#ff9353");
  lake.addColorStop(0.32, "#28b6cf");
  lake.addColorStop(1, "#171333");
  g.fillStyle = lake;
  g.fillRect(0, 575, 896, 321);
  for (let i = 0; i < 3300; i++) {
    const x = rand() * 896,
      y = rand() * 320;
    g.fillStyle =
      Math.abs(x - 480) < rand() * 165
        ? "#ffe480ad"
        : rand() < 0.5
          ? "#5bece644"
          : "#43237270";
    g.fillRect(x, 575 + y, rand() * 55, y / 130 + 1);
  }
  ["#a63d67", "#582964", "#253066", "#111432"].forEach((color, i) => {
    let noise = 0;
    g.fillStyle = color;
    for (let x = 0; x < 896; x++) {
      noise = 0.966 * noise + (rand() - 0.5) * 14;
      const y =
        480 +
        i * 54 -
        Math.abs(x - 475) * 0.48 +
        noise +
        40 * Math.sin(x * 0.019 + i * 3) +
        25 * Math.sin(x * 0.043 + i);
      const end = 575 + Math.max(0, (Math.abs(x - 480) - 100 * i) * i * 0.18);
      g.fillRect(x, y, 1, end - y);
      if (i === 3 && rand() < 0.07 && y < 530) {
        const h = rand() * 144;
        for (let j = 0; j < h; j += 2) {
          const w = j * (0.06 + rand() * 0.14);
          g.fillRect(x - w, y - h + j, w * 2, 3);
        }
      }
    }
  });
  g.strokeStyle = "#171637";
  g.lineWidth = 5;
  for (let i = 0; i < 8; i++) {
    const x = 255 + rand() * 300,
      y = 224 + rand() * 100,
      w = rand() * 22 + 8;
    g.beginPath();
    g.moveTo(x - w, y - 6);
    g.quadraticCurveTo(x - 5, y - 5, x, y + 6);
    g.quadraticCurveTo(x + 6, y - 7, x + w, y - 13);
    g.stroke();
  }
  sample = c;
  return c;
}
export async function loadCover(id: number | null) {
  if (id === null) return landscape();
  let task = cache.get(id);
  if (!task) {
    task = getArtwork(id).then(async (bytes) => {
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return img;
      } finally {
        URL.revokeObjectURL(url);
      }
    });
    if (cache.size >= 4) cache.delete(cache.keys().next().value!);
    cache.set(id, task);
  }
  try {
    return await task;
  } catch {
    cache.delete(id);
    return landscape();
  }
}
export function atlas() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "white";
  [" .:;+=oxak#&%WM@", "LYRICZSONICWAVES"].forEach((row, j) => {
    ctx.font = j ? "900 74px Arial" : "bold 65px Consolas";
    [...row].forEach((ch, i) => ctx.fillText(ch, i * 64 + 32, j * 64 + 34, 60));
  });
  return c;
}
