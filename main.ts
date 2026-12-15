// Deny Everything: The Golden Retriever Sofa Cushion Contest
// A single editorial cartoon, painted pixel by pixel with nothing but
// Node's built-ins. The gag is purely visual: a golden retriever sitting
// tall and serene in the middle of a sofa that has clearly exploded,
// wearing the expression of a dog who has never seen this sofa before.
//
// Rendered at 2x and box-downsampled for smooth edges, then encoded as a
// PNG by hand (zlib deflate + CRC32) and written to /output/entry.png.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

// ---------------------------------------------------------------- canvas
const W = 1024;
const H = 1024;
const SS = 2; // supersample factor
const DW = W * SS;
const DH = H * SS;
const px = new Uint8ClampedArray(DW * DH * 4);

type RGB = [number, number, number];

const INK: RGB = [58, 36, 21]; // warm dark-brown cartoon outline
const WALL: RGB = [243, 226, 199];
const WALL_LOW: RGB = [233, 210, 175];
const FLOOR: RGB = [176, 122, 69];
const FLOOR_DARK: RGB = [150, 100, 55];
const RUG: RGB = [154, 52, 54];
const RUG_RING: RGB = [196, 96, 84];
const SOFA: RGB = [31, 111, 107];
const SOFA_LIGHT: RGB = [44, 133, 128];
const SOFA_DARK: RGB = [22, 82, 79];
const SOFA_HOLE: RGB = [14, 48, 46];
const GOLD: RGB = [232, 168, 62];
const GOLD_DARK: RGB = [196, 123, 36];
const GOLD_DEEP: RGB = [168, 98, 28];
const CREAM: RGB = [252, 238, 205];
const FLUFF: RGB = [255, 253, 248];
const FLUFF_SHADE: RGB = [216, 226, 232];
const FLUFF_EDGE: RGB = [150, 168, 180];
const RED: RGB = [198, 48, 49];
const SKY: RGB = [174, 216, 235];

function put(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= DW || y >= DH) return;
  const i = (y * DW + x) * 4;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
  px[i + 3] = 255;
}

// deterministic rng so every run paints the identical cartoon
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------ primitives
// All coordinates below are in final-image (1024) space; each primitive
// scales into the supersampled buffer itself.

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.round(x * SS), y0 = Math.round(y * SS);
  const x1 = Math.round((x + w) * SS), y1 = Math.round((y + h) * SS);
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) put(i, j, c);
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
  const x0 = Math.floor((cx - rx) * SS), x1 = Math.ceil((cx + rx) * SS);
  const y0 = Math.floor((cy - ry) * SS), y1 = Math.ceil((cy + ry) * SS);
  for (let j = y0; j <= y1; j++) {
    const dy = (j / SS - cy) / ry;
    for (let i = x0; i <= x1; i++) {
      const dx = (i / SS - cx) / rx;
      if (dx * dx + dy * dy <= 1) put(i, j, c);
    }
  }
}

// filled ellipse wrapped in an ink outline of roughly `t` px
function ellipseO(cx: number, cy: number, rx: number, ry: number, fill: RGB, t = 5, edge: RGB = INK): void {
  fillEllipse(cx, cy, rx, ry, edge);
  fillEllipse(cx, cy, Math.max(1, rx - t), Math.max(1, ry - t), fill);
}

function capsule(x1: number, y1: number, x2: number, y2: number, r: number, c: RGB): void {
  const minx = Math.floor((Math.min(x1, x2) - r) * SS);
  const maxx = Math.ceil((Math.max(x1, x2) + r) * SS);
  const miny = Math.floor((Math.min(y1, y2) - r) * SS);
  const maxy = Math.ceil((Math.max(y1, y2) + r) * SS);
  const vx = x2 - x1, vy = y2 - y1;
  const len2 = vx * vx + vy * vy || 1;
  for (let j = miny; j <= maxy; j++) {
    const py = j / SS;
    for (let i = minx; i <= maxx; i++) {
      const pxx = i / SS;
      let t = ((pxx - x1) * vx + (py - y1) * vy) / len2;
      t = Math.max(0, Math.min(1, t));
      const dx = pxx - (x1 + t * vx);
      const dy = py - (y1 + t * vy);
      if (dx * dx + dy * dy <= r * r) put(i, j, c);
    }
  }
}

type Pt = [number, number];

function strokePath(pts: Pt[], width: number, c: RGB, close = false): void {
  const n = close ? pts.length : pts.length - 1;
  for (let k = 0; k < n; k++) {
    const a = pts[k];
    const b = pts[(k + 1) % pts.length];
    capsule(a[0], a[1], b[0], b[1], width / 2, c);
  }
}

function fillPoly(pts: Pt[], c: RGB): void {
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
  for (const [x, y] of pts) {
    minx = Math.min(minx, x); maxx = Math.max(maxx, x);
    miny = Math.min(miny, y); maxy = Math.max(maxy, y);
  }
  const x0 = Math.floor(minx * SS), x1 = Math.ceil(maxx * SS);
  const y0 = Math.floor(miny * SS), y1 = Math.ceil(maxy * SS);
  for (let j = y0; j <= y1; j++) {
    const py = j / SS;
    for (let i = x0; i <= x1; i++) {
      const pxx = i / SS;
      let inside = false;
      for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
        const [xa, ya] = pts[a];
        const [xb, yb] = pts[b];
        if (ya > py !== yb > py && pxx < ((xb - xa) * (py - ya)) / (yb - ya) + xa) {
          inside = !inside;
        }
      }
      if (inside) put(i, j, c);
    }
  }
}

function polyO(pts: Pt[], fill: RGB, t = 5, edge: RGB = INK): void {
  fillPoly(pts, fill);
  strokePath(pts, t, edge, true);
}

function roundRectSdf(
  pxx: number, py: number,
  x: number, y: number, w: number, h: number, r: number,
): number {
  const cx = x + w / 2, cy = y + h / 2;
  const qx = Math.abs(pxx - cx) - (w / 2 - r);
  const qy = Math.abs(py - cy) - (h / 2 - r);
  const ax = Math.max(qx, 0), ay = Math.max(qy, 0);
  return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r;
}

function fillRoundRect(x: number, y: number, w: number, h: number, r: number, c: RGB): void {
  const x0 = Math.floor(x * SS), x1 = Math.ceil((x + w) * SS);
  const y0 = Math.floor(y * SS), y1 = Math.ceil((y + h) * SS);
  for (let j = y0; j <= y1; j++) {
    for (let i = x0; i <= x1; i++) {
      if (roundRectSdf(i / SS, j / SS, x, y, w, h, r) <= 0) put(i, j, c);
    }
  }
}

function roundRectO(x: number, y: number, w: number, h: number, r: number, fill: RGB, t = 6): void {
  fillRoundRect(x, y, w, h, r, INK);
  fillRoundRect(x + t, y + t, w - 2 * t, h - 2 * t, Math.max(2, r - t), fill);
}

// arc as a stroked polyline; angles in radians, 0 = east, positive = clockwise
function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, width: number, c: RGB): void {
  const steps = Math.max(8, Math.floor(Math.abs(a1 - a0) * 24));
  const pts: Pt[] = [];
  for (let k = 0; k <= steps; k++) {
    const a = a0 + ((a1 - a0) * k) / steps;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  strokePath(pts, width, c);
}

// ------------------------------------------------------------- sofa fluff
// A puff of cushion stuffing: overlapping blobs sharing one soft outline,
// with a shaded belly so it reads as volume, not a white sticker.
function fluffPuff(cx: number, cy: number, scale: number, seed: number): void {
  const rand = rng(seed);
  const blobs: [number, number, number][] = [
    [0, 0, 34], [-36, 10, 26], [36, 10, 28], [-18, -18, 27],
    [20, -16, 25], [0, 16, 30], [-52, 18, 18], [54, 18, 19],
  ].map(([dx, dy, r]) => [
    cx + (dx + (rand() - 0.5) * 10) * scale,
    cy + (dy + (rand() - 0.5) * 8) * scale,
    r * scale * (0.9 + rand() * 0.25),
  ] as [number, number, number]);
  for (const [x, y, r] of blobs) fillEllipse(x, y, r + 4 * scale, r + 4 * scale, FLUFF_EDGE);
  for (const [x, y, r] of blobs) fillEllipse(x, y, r, r, FLUFF);
  // soft shading low in the puff + a couple of inner curls
  fillEllipse(cx, cy + 20 * scale, 44 * scale, 16 * scale, FLUFF_SHADE);
  for (const [x, y, r] of blobs) fillEllipse(x, y - 4 * scale, r * 0.82, r * 0.82, FLUFF);
  arc(cx - 14 * scale, cy + 2 * scale, 13 * scale, 9 * scale, 0.3, 2.6, 3.5 * scale, FLUFF_SHADE);
  arc(cx + 20 * scale, cy - 6 * scale, 10 * scale, 7 * scale, 0.4, 2.8, 3.5 * scale, FLUFF_SHADE);
}

// a small drifting wisp: three blobs and a tail
function fluffWisp(cx: number, cy: number, scale: number, seed: number): void {
  const rand = rng(seed);
  const blobs: [number, number, number][] = [
    [0, 0, 15], [-16, 5, 11], [16, 4, 12], [2, -9, 11],
  ].map(([dx, dy, r]) => [
    cx + dx * scale + (rand() - 0.5) * 6,
    cy + dy * scale + (rand() - 0.5) * 5,
    r * scale,
  ] as [number, number, number]);
  for (const [x, y, r] of blobs) fillEllipse(x, y, r + 3.5, r + 3.5, FLUFF_EDGE);
  for (const [x, y, r] of blobs) fillEllipse(x, y, r, r, FLUFF);
}

// jagged ripped opening in a cushion: dark hole with torn fabric teeth
function tear(cx: number, cy: number, rx: number, ry: number, seed: number): void {
  const rand = rng(seed);
  const pts: Pt[] = [];
  const teeth = 16;
  for (let k = 0; k < teeth; k++) {
    const a = (k / teeth) * Math.PI * 2;
    const jag = k % 2 === 0 ? 1 : 0.79 + rand() * 0.1;
    pts.push([cx + Math.cos(a) * rx * jag, cy + Math.sin(a) * ry * jag]);
  }
  polyO(pts, SOFA_HOLE, 6);
  // pale stuffing showing deep inside the hole
  fillEllipse(cx, cy + ry * 0.18, rx * 0.52, ry * 0.42, FLUFF_SHADE);
  fillEllipse(cx - rx * 0.12, cy + ry * 0.05, rx * 0.4, ry * 0.32, FLUFF);
}

// ------------------------------------------------------------- caption type
// tiny 5x7 block font, just the letters the caption needs
const GLYPHS: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function drawCaption(text: string, cx: number, cy: number, cell: number, c: RGB): void {
  const advance = 6 * cell;
  const totalW = text.length * advance - cell;
  let x = cx - totalW / 2;
  const y = cy - (7 * cell) / 2;
  for (const ch of text) {
    const glyph = GLYPHS[ch] ?? GLYPHS[" "];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] === "1") {
          // slightly fat cells so the letters read bold at thumbnail size
          fillRect(x + col * cell - cell * 0.14, y + row * cell - cell * 0.14, cell * 1.28, cell * 1.28, c);
        }
      }
    }
    x += advance;
  }
}

// ---------------------------------------------------------------- the room
function paintRoom(): void {
  fillRect(0, 0, W, 748, WALL);
  fillRect(0, 640, W, 108, WALL_LOW); // wainscot band behind the sofa
  fillRect(0, 636, W, 7, [206, 178, 138]);
  // wooden floor with plank seams running away from the viewer
  fillRect(0, 748, W, H - 748, FLOOR);
  for (let k = 0; k < 5; k++) fillRect(0, 748 + k * 46, W, 4, FLOOR_DARK);
  for (let k = 0; k < 9; k++) {
    const x = 40 + k * 118;
    strokePath([[x, 748], [x - 60 + k * 14, H]], 3.5, FLOOR_DARK);
  }
  fillRect(0, 740, W, 10, [250, 244, 230]); // skirting board
  strokePath([[0, 740], [W, 740]], 4, INK);

  // window, left: daylight, one curtain yanked sideways by the blast
  roundRectO(52, 78, 238, 330, 10, SKY, 7);
  fillEllipse(238, 150, 34, 34, [255, 214, 92]); // sun
  ellipseO(120, 170, 42, 20, FLUFF, 0, FLUFF);
  ellipseO(160, 158, 34, 17, FLUFF, 0, FLUFF);
  fillRect(164, 78, 9, 330, [250, 244, 230]);
  fillRect(52, 236, 238, 9, [250, 244, 230]);
  strokePath([[52, 78], [290, 78], [290, 408], [52, 408]], 7, INK, true);
  polyO([[52, 66], [118, 66], [104, 300], [128, 430], [58, 430], [66, 250]], RED, 6);
  polyO([[290, 66], [238, 66], [268, 210], [330, 330], [356, 300], [296, 180]], [170, 38, 40], 6);
  capsule(38, 62, 368, 62, 7, INK); // curtain rod, bent at the end
  capsule(368, 62, 392, 84, 7, INK);

  // picture frame, right: knocked crooked, glass cracked
  const frame: Pt[] = [[726, 96], [952, 138], [928, 306], [702, 264]];
  polyO(frame, [122, 82, 46], 7);
  const inner: Pt[] = [[748, 122], [928, 156], [910, 282], [728, 248]];
  polyO(inner, [196, 224, 200], 5);
  fillPoly([[742, 238], [800, 168], [852, 226], [884, 186], [912, 244], [736, 252]], [110, 160, 110]);
  fillEllipse(884, 168, 20, 20, [255, 214, 92]);
  strokePath([[820, 140], [838, 196], [812, 232], [846, 272]], 3.5, [90, 90, 90]);
  strokePath([[838, 196], [884, 214]], 3, [90, 90, 90]);

  // rug under the crime scene
  ellipseO(512, 872, 448, 92, RUG, 6);
  fillEllipse(512, 872, 392, 74, RUG_RING);
  fillEllipse(512, 872, 330, 58, RUG);
}

// ---------------------------------------------------------------- the sofa
function paintSofa(): void {
  // back frame
  roundRectO(126, 316, 772, 356, 64, SOFA, 7);
  // two back cushions
  roundRectO(158, 348, 330, 268, 44, SOFA_LIGHT, 6);
  roundRectO(536, 348, 330, 268, 44, SOFA_LIGHT, 6);
  // tufting buttons that survived
  for (const [x, y] of [[220, 410], [430, 400], [600, 402], [812, 414], [238, 556], [800, 552]] as Pt[]) {
    fillEllipse(x, y, 9, 9, SOFA_DARK);
  }

  // left cushion: blown open, stuffing erupting past the jagged rim
  tear(288, 478, 136, 114, 11);
  fluffPuff(272, 458, 1.02, 21);
  fluffPuff(352, 522, 0.8, 22);
  fluffPuff(198, 534, 0.68, 23);
  // small torn fabric flaps curling back from the hole's edge
  polyO([[186, 420], [238, 438], [206, 478], [172, 456]], SOFA, 5);
  polyO([[384, 438], [398, 496], [352, 482], [356, 440]], SOFA, 5);

  // right cushion: long diagonal slash, stuffing spilling down the seam
  const slash: Pt[] = [
    [648, 392], [700, 420], [688, 448], [748, 472], [732, 504],
    [796, 540], [770, 576], [706, 540], [716, 508], [654, 478],
    [668, 448], [622, 424],
  ];
  polyO(slash, SOFA_HOLE, 6);
  fluffPuff(716, 478, 0.88, 31);
  fluffPuff(778, 550, 0.72, 32);
  fluffPuff(646, 550, 0.6, 33);
  polyO([[800, 466], [838, 502], [796, 522], [772, 488]], SOFA, 5);

  // seat cushions, shredded along the front edge
  roundRectO(196, 596, 318, 128, 34, SOFA_LIGHT, 6);
  roundRectO(510, 596, 318, 128, 34, SOFA_LIGHT, 6);
  tear(300, 664, 98, 48, 41);
  fluffPuff(300, 656, 0.82, 42);
  tear(724, 668, 90, 46, 43);
  fluffPuff(724, 660, 0.78, 44);
  // a seat spring has escaped and is standing to attention
  const spring: Pt[] = [];
  for (let k = 0; k <= 8; k++) spring.push([700 + (k % 2 === 0 ? -16 : 16), 664 - k * 13]);
  strokePath(spring, 7, [120, 128, 138]);
  strokePath(spring, 3, [196, 204, 214]);

  // sofa base + stubby legs
  roundRectO(140, 700, 744, 112, 30, SOFA_DARK, 7);
  polyO([[196, 806], [248, 806], [240, 856], [204, 856]], [92, 58, 34], 5);
  polyO([[776, 806], [828, 806], [820, 856], [784, 856]], [92, 58, 34], 5);

  // armrests, drawn last so they cap the cushions; both chewed open on top
  roundRectO(84, 488, 142, 326, 52, SOFA, 7);
  roundRectO(798, 488, 142, 326, 52, SOFA, 7);
  tear(155, 522, 52, 34, 51);
  fluffPuff(155, 512, 0.72, 52);
  tear(869, 522, 52, 34, 53);
  fluffPuff(869, 512, 0.72, 54);
}

// ------------------------------------------------------- the accused dog
// Sitting bolt upright in the exact centre of the wreckage, chest out,
// chin up, eyes sliding sideways. Every choice here serves the denial:
// proud posture, smug half-lidded glance, stuffing on his head and
// hanging from his mouth, tail still wagging.
function paintDog(): void {
  const PAW: RGB = [246, 196, 110];

  // tail curving up to the right, mid-wag: a fat golden plume with a
  // cream feathered underside, held high like a flag of innocence
  capsule(618, 696, 700, 672, 46, INK);
  capsule(618, 696, 700, 672, 39, GOLD_DARK);
  const plume: Pt[] = [
    [692, 690], [716, 616], [748, 556], [778, 528], [792, 562],
    [788, 624], [764, 678], [728, 702],
  ];
  polyO(plume, GOLD, 6);
  const feather: Pt[] = [
    [748, 556], [778, 528], [792, 562], [788, 624], [772, 660],
    [762, 600], [752, 578],
  ];
  fillPoly(feather, CREAM);
  strokePath([[762, 600], [772, 660]], 5, INK);
  arc(820, 520, 30, 42, -0.7, 0.7, 6, INK); // wag motion lines, on the wall
  arc(848, 566, 26, 38, -0.7, 0.7, 6, INK);

  // hind legs splayed wide in a sit, paws turned out
  capsule(446, 636, 352, 720, 59, INK);
  capsule(446, 636, 352, 720, 52, GOLD);
  capsule(578, 636, 672, 720, 59, INK);
  capsule(578, 636, 672, 720, 52, GOLD);
  ellipseO(330, 740, 54, 30, PAW, 6);
  ellipseO(694, 740, 54, 30, PAW, 6);
  for (const dx of [-20, 2]) {
    strokePath([[330 + dx, 722], [330 + dx, 748]], 5, INK);
    strokePath([[694 - dx, 722], [694 - dx, 748]], 5, INK);
  }

  // body: a proud barrel chest
  ellipseO(512, 566, 150, 180, GOLD, 7);
  // soft side shading tucked inside the silhouette
  fillEllipse(398, 576, 30, 118, [222, 152, 52]);
  fillEllipse(626, 576, 30, 118, [222, 152, 52]);
  fillEllipse(512, 566, 128, 168, GOLD);
  fillEllipse(512, 608, 94, 130, CREAM); // cream chest and belly
  // chest ruff zigzag where cream meets gold
  const ruff: Pt[] = [];
  for (let k = 0; k <= 10; k++) {
    const a = Math.PI * (0.12 + (0.76 * k) / 10);
    const rr = k % 2 === 0 ? 1 : 0.9;
    ruff.push([512 + Math.cos(a) * 96 * rr, 608 - Math.sin(a) * 132 * rr]);
  }
  strokePath(ruff, 6, [232, 206, 160]);

  // front legs ramrod straight, paws planted side by side like a statue
  capsule(452, 606, 452, 728, 41, INK);
  capsule(452, 606, 452, 728, 34, GOLD);
  capsule(572, 606, 572, 728, 41, INK);
  capsule(572, 606, 572, 728, 34, GOLD);
  ellipseO(452, 744, 48, 29, PAW, 6);
  ellipseO(572, 744, 48, 29, PAW, 6);
  for (const cx of [452, 572]) {
    strokePath([[cx - 17, 728], [cx - 17, 754]], 5, INK);
    strokePath([[cx + 17, 728], [cx + 17, 754]], 5, INK);
  }
  // stuffing he is sitting in, spilling around his base
  fluffPuff(398, 756, 0.85, 61);
  fluffPuff(626, 756, 0.85, 62);
  fluffWisp(512, 778, 1.1, 63);

  // red collar with a gold tag: a dog with a home, not a vandal
  arc(512, 404, 108, 62, Math.PI * 0.08, Math.PI * 0.92, 30, INK);
  arc(512, 404, 108, 62, Math.PI * 0.08, Math.PI * 0.92, 20, RED);
  ellipseO(512, 474, 18, 18, [250, 205, 80], 5);
  fillEllipse(512, 474, 6, 6, GOLD_DEEP);

  // floppy ears, darker gold, one sitting a touch higher than the other
  ellipseO(386, 342, 52, 110, GOLD_DARK, 6);
  fillEllipse(396, 356, 27, 78, [216, 152, 72]);
  ellipseO(638, 332, 52, 110, GOLD_DARK, 6);
  fillEllipse(628, 346, 27, 78, [216, 152, 72]);

  // head held high
  ellipseO(512, 318, 140, 124, GOLD, 7);
  fillEllipse(512, 258, 86, 50, [242, 186, 88]); // forehead sheen
  arc(404, 330, 26, 74, Math.PI * 0.6, Math.PI * 1.4, 9, GOLD_DARK);
  arc(620, 330, 26, 74, -Math.PI * 0.4, Math.PI * 0.4, 9, GOLD_DARK);

  // cream muzzle, big black nose
  ellipseO(512, 380, 86, 60, CREAM, 6);
  ellipseO(512, 352, 32, 22, [42, 31, 28], 4);
  fillEllipse(500, 344, 10, 6, [255, 255, 255]);
  for (const [x, y] of [[468, 382], [482, 394], [556, 382], [542, 394]] as Pt[]) {
    fillEllipse(x, y, 3.5, 3.5, [190, 160, 120]); // whisker dots
  }
  // the smirk: level on one side, curling up on the other
  strokePath([[512, 372], [512, 394]], 6, INK);
  strokePath([[512, 394], [490, 404], [468, 398]], 6, INK);
  strokePath([[512, 394], [538, 406], [564, 400], [578, 384]], 6, INK);
  // a strand of stuffing still hanging from the corner of his mouth
  fluffWisp(458, 414, 0.85, 71);
  fluffWisp(448, 448, 0.62, 72);

  // heavy-lidded eyes sliding sideways — refusing to meet yours.
  // One brow floats higher than the other: innocence, overacted.
  for (const [cx, browY] of [[450, 262], [574, 274]] as [number, number][]) {
    ellipseO(cx, 304, 23, 17, [46, 32, 24], 4);
    fillEllipse(cx - 11, 306, 5.5, 5.5, [255, 255, 255]); // gaze thrown left
    fillEllipse(cx, 290, 26, 15, GOLD); // the lid, lowered like a shutter
    capsule(cx - 23, 298, cx + 23, 293, 3.5, INK); // smug lid line, slight slant
    arc(cx, browY, 28, 15, Math.PI * 1.12, Math.PI * 1.88, 8, GOLD_DEEP);
  }

  // the pièce de résistance: a tuft of sofa stuffing worn like a hat
  fluffPuff(516, 198, 0.88, 81);
  fluffWisp(428, 222, 0.72, 82);
  fluffWisp(606, 216, 0.6, 83);
}

// ------------------------------------------- fluff absolutely everywhere
function paintFallout(): void {
  // drifts piled on the rug and floor
  fluffPuff(148, 848, 1.45, 91);
  fluffPuff(884, 852, 1.4, 92);
  fluffPuff(316, 866, 0.95, 93);
  fluffPuff(712, 868, 1.0, 94);
  fluffPuff(512, 884, 0.8, 95);
  // one whole cushion corner ended up on the rug, still leaking stuffing
  polyO([[196, 792], [282, 818], [262, 876], [176, 850]], SOFA_LIGHT, 6);
  tear(228, 834, 40, 26, 88);
  fluffWisp(228, 828, 0.9, 89);
  fluffWisp(238, 806, 1.0, 96);
  fluffWisp(792, 810, 1.0, 97);
  // wisps still airborne, with little drift dots trailing them
  const airborne: [number, number, number][] = [
    [118, 300, 0.9], [908, 372, 0.95], [206, 168, 0.7], [826, 216, 0.75],
    [512, 108, 0.65], [96, 648, 0.85], [930, 656, 0.85], [330, 250, 0.6],
    [700, 252, 0.6], [168, 452, 0.65], [862, 462, 0.65],
  ];
  airborne.forEach(([x, y, s], i) => {
    fluffWisp(x, y, s, 100 + i);
    fillEllipse(x - 34 * s, y + 22 * s, 5, 5, FLUFF_EDGE);
    fillEllipse(x + 40 * s, y + 30 * s, 4, 4, FLUFF_EDGE);
  });
}

function paintCaption(): void {
  fillRect(0, 888, W, H - 888, [34, 27, 24]);
  fillRect(0, 888, W, 6, GOLD);
  drawCaption("IT WAS LIKE THAT", 512, 930, 6.4, [255, 250, 238]);
  drawCaption("WHEN I GOT HERE.", 512, 988, 6.4, [255, 250, 238]);
}

// ---------------------------------------------------------------- PNG out
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(): Buffer {
  // box-downsample the supersampled buffer to the final 1024x1024
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    const rowStart = y * (1 + W * 4);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < W; x++) {
      const o = rowStart + 1 + x * 4;
      for (let ch = 0; ch < 4; ch++) {
        let sum = 0;
        for (let dy = 0; dy < SS; dy++) {
          for (let dx = 0; dx < SS; dx++) {
            sum += px[((y * SS + dy) * DW + (x * SS + dx)) * 4 + ch];
          }
        }
        raw[o + ch] = Math.round(sum / (SS * SS));
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function main(): void {
  paintRoom();
  paintSofa();
  paintDog();
  paintFallout();
  paintCaption();

  const png = encodePng();
  if (png.length > 1024 * 1024) {
    throw new Error(`entry.png is ${png.length} bytes, over the 1 MiB gate`);
  }
  let out = "/output/entry.png";
  try {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, png);
  } catch {
    out = "./output/entry.png";
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, png);
  }
  console.log(`wrote ${out}: ${W}x${H} PNG, ${png.length} bytes`);
  console.log("The dog has no comment at this time.");
}

main();
