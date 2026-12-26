/** Makes every icon the packagers need from one square PNG. */
import { blank, decodePng, draw, encodePng, resize, roundedRect } from './png.js';

const FLAT = [16, 32, 44, 48, 50, 64, 120, 128, 150, 152, 167, 180, 192, 256, 512, 1024];
const MAC = [16, 32, 64, 128, 256, 512, 1024];
const smooth = (d, blur) => Math.max(0, Math.min(1, 0.5 - d / blur));

/** An object whose sizes are drawn the first time they are read, because one build rarely needs all of them. */
function lazy(sizes, make) {
  const out = {}; const done = {};
  for (const n of sizes) Object.defineProperty(out, n, { enumerable: true, get: () => (done[n] ??= make(n)) });
  return out;
}

export function makeIcons(pngBytes) {
  const master = decodePng(pngBytes);
  if (master.width !== master.height) throw new Error(`The icon must be square, but it is ${master.width} x ${master.height}.`);
  if (master.width < 256) throw new Error(`The icon is ${master.width} px wide. Use at least 256 px; 1024 px looks best.`);
  const top = resize(master, 1024);
  const see = top.data.some((v, i) => i % 4 === 3 && v < 250);
  // Android, Windows Store and iOS need opaque squares: put see-through artwork on white.
  const solid = see ? draw(blank(1024, 1024, [255, 255, 255, 255]), top, 0, 0) : top;
  const flat = lazy(FLAT, (n) => encodePng(resize(solid, n), { opaque: true }));
  const clear = lazy([16, 32, 48, 256, 512], (n) => (see ? encodePng(resize(top, n)) : flat[n]));

  const androidLayer = () => {
    // Android adaptive icon: the picture inside the 66% safe zone, on the colour of its own edge
    const edge = [0, 0, 0]; let count = 0;
    for (let i = 0; i < 1024; i += 16) for (const y of [4, 1019]) { const p = (y * 1024 + i) * 4; for (let k = 0; k < 3; k++) edge[k] += solid.data[p + k]; count++; }
    const inner = resize(solid, 338);
    const layer = draw(blank(512, 512, [...edge.map((v) => Math.round(v / count)), 255]), inner, 87, 87, (x, y) => smooth(roundedRect(x + 0.5, y + 0.5, 338, 338, 54) + 10, 18));
    return encodePng(layer, { opaque: true });
  };

  const macTile = () => {
    // macOS: Apple's icon grid, an 824 px rounded tile in 1024 px with a soft shadow. See-through artwork keeps its own shape.
    let mac = top;
    if (!see) {
      mac = blank(1024, 1024, [0, 0, 0, 0]);
      draw(mac, blank(1024, 1024, [0, 0, 0, 255]), 0, 0, (x, y) => 0.3 * smooth(roundedRect(x - 99.5, y - 111.5, 824, 824, 185), 44));
      draw(mac, resize(solid, 824), 100, 100, (x, y) => smooth(roundedRect(x + 0.5, y + 0.5, 824, 824, 185), 1.4));
    }
    return mac;
  };
  let tile = null;
  const mac = lazy(MAC, (n) => encodePng(resize((tile ??= macTile()), n)));
  return { flat, clear, mac, get androidLayer() { return androidLayer(); } };
}
