// A stylized waterfront, drawn offline. The route follows the inside of the shoreline.
const coast = [
  [-500, 210],
  [200, 210],
  [410, 245],
  [640, 315],
  [840, 455],
  [955, 605],
  [1030, 815],
  [1050, 1100],
  [1030, 1900],
];
const route = [
  [75, 255],
  [205, 255],
  [395, 289],
  [619, 355],
  [808, 492],
  [914, 627],
  [986, 833],
  [1004, 1090],
  [992, 1390],
];
const lengths = route.map(([x, y], i) =>
  i ? Math.hypot(x - route[i - 1][0], y - route[i - 1][1]) : 0,
);
const distance = lengths.reduce((a, b) => a + b, 0);
export function walkPoint(index: number, count: number) {
  let remaining =
    distance * Math.max(0, Math.min(1, index / Math.max(1, count - 1)));
  for (let i = 1; i < route.length; i++) {
    if (remaining <= lengths[i] || i === route.length - 1) {
      const p = remaining / lengths[i];
      return {
        x: route[i - 1][0] * (1 - p) + route[i][0] * p,
        y: route[i - 1][1] * (1 - p) + route[i][1] * p,
      };
    }
    remaining -= lengths[i];
  }
  return { x: 75, y: 255 };
}

function baseMap() {
  const layer = document.createElement("canvas");
  layer.width = 2100;
  layer.height = 2350;
  const c = layer.getContext("2d")!;
  c.translate(500, 450);
  const sea = c.createLinearGradient(0, 0, 1300, 1250);
  sea.addColorStop(0, "#214669");
  sea.addColorStop(1, "#102e50");
  c.fillStyle = sea;
  c.fillRect(-500, -450, 2100, 2350);
  function path(points: number[][]) {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  }
  function road(points: number[][], color: string, width: number) {
    path(points);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  for (let i = 0; i < 47; i++) {
    const p = walkPoint(i, 48),
      q = walkPoint(i + 1, 48);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(Math.atan2(q.y - p.y, q.x - p.x));
    c.fillStyle = "#364863";
    c.fillRect(-8, -98 - (i % 5) * 11, 18, 110 + (i % 5) * 11);
    c.restore();
  }
  c.save();
  path([...coast, [-500, 1900]]);
  c.closePath();
  c.fillStyle = "#20293f";
  c.fill();
  c.clip();
  c.save();
  c.translate(180, 280);
  c.rotate(0.15);
  for (let x = -720; x <= 1450; x += 88)
    for (let y = -560; y <= 2000; y += 60) {
      c.fillStyle = (x + y) % 7 === 0 ? "#24544d" : "#28334c";
      c.fillRect(x + 4, y + 4, 80, 52);
      c.fillStyle = "#313e57";
      for (let j = 0; j < 4; j++)
        c.fillRect(x + 8 + j * 19, y + 8, 15, 18 + ((j * 7 + y) % 20));
    }
  for (let i = -10; i < 24; i++)
    road(
      [
        [i * 88, -500],
        [i * 88, 1800],
      ],
      i % 4 ? "#414e64" : "#596779",
      i % 4 ? 3 : 6,
    );
  for (let j = -9; j < 31; j++)
    road(
      [
        [-950, 60 * j],
        [1550, 60 * j],
      ],
      j % 5 ? "#414e64" : "#596779",
      j % 5 ? 3 : 6,
    );
  c.restore();
  road(
    [
      [870, 530],
      [560, 615],
      [285, 860],
      [-220, 1020],
    ],
    "#667891",
    8,
  );
  road(
    [
      [996, 916],
      [-90, 1675],
    ],
    "#937f69",
    12,
  );
  road(
    [
      [992, 920],
      [-90, 1679],
    ],
    "#d2b789",
    3,
  );
  c.restore();
  road(coast, "#7592aa", 3);
  road(route, "#586f85", 18);
  road(
    [
      [730, 1450],
      [1110, 1280],
      [1410, 980],
      [1690, 950],
    ],
    "#8095a8",
    10,
  );
  road(
    [
      [730, 1450],
      [1110, 1280],
      [1410, 980],
      [1690, 950],
    ],
    "#32445e",
    4,
  );
  c.font = "600 15px Segoe UI";
  c.fillStyle = "#9fb1cb";
  for (const [name, x, y] of [
    ["RUSSIAN HILL", 60, 495],
    ["NORTH BEACH", 402, 525],
    ["CHINATOWN", 550, 757],
    ["FINANCIAL DISTRICT", 658, 969],
    ["SOUTH BEACH", 748, 1320],
  ] as const)
    c.fillText(name, x, y);
  c.fillStyle = "#94c5df";
  c.font = "italic 20px Georgia";
  c.fillText("San Francisco Bay", 818, 280);
  c.font = "600 15px Segoe UI";
  c.fillStyle = "#e5edfa";
  for (const [name, x, y] of [
    ["Fisherman’s Wharf", 95, 98],
    ["Pier 39", 485, 154],
    ["Coit Tower", 620, 478],
    ["Ferry Building", 1092, 860],
    ["Bay Bridge", 1200, 1285],
  ] as const) {
    c.fillText(name, x, y);
    c.beginPath();
    c.arc(x - 12, y - 5, 4, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = "#b6d6ed";
  c.font = "italic 16px Georgia";
  c.fillText("The Embarcadero", 1098, 694);
  c.fillText("San Francisco Bay", 1142, 1018);
  c.fillStyle = "#dce7f3";
  c.font = "600 14px Segoe UI";
  c.fillText("Pier 23", 990, 458);
  c.fillText("Pier 15", 1050, 552);
  c.fillText("Aquatic Park", -108, 290);
  c.fillText("Oracle Park", 871, 1520);
  return layer;
}
export function walkPainter(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d");
  if (!c) return;
  const layer = baseMap();
  return (index: number, total: number, p: number, travel: number) => {
    const w = canvas.width,
      h = canvas.height;
    const pos = Math.max(0, index - 1 + p);
    const here = walkPoint(pos, total);
    const scale = Math.max(
      w / 992,
      h / 740,
      Math.min(w / 680, h / 510) * (1 + travel * 0.52),
    );
    c.setTransform(
      scale,
      0,
      0,
      scale,
      w / 2 - here.x * scale,
      h * 0.61 - here.y * scale,
    );
    c.drawImage(layer, -500, -450);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    for (let j = 0; j <= 150; j++) {
      const pt = walkPoint((pos * j) / 150, total);
      c.lineTo(pt.x, pt.y);
    }
    c.strokeStyle = "#152345";
    c.lineWidth = 10;
    c.stroke();
    c.strokeStyle = "#49d9ff";
    c.lineWidth = 5;
    c.stroke();
    for (let i = 0; i < index; i++) {
      const a = walkPoint(i, total);
      c.fillStyle = "#a9f4ff";
      c.beginPath();
      c.arc(a.x, a.y, 5, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#155689";
      c.lineWidth = 2;
      c.stroke();
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  };
}
