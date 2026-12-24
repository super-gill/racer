/**
 * The names on a pod (shared/brands.js), painted onto its livery canvases: the banner or badge of the maker it flies
 * for, and a sticker for each small sponsor. podFactory.js calls paintAdverts for every painted part. The hangar's
 * sponsors board shows the same stickers (stickerPicture).
 */
import { BRANDS, sponsorDef } from '../shared/brands.js';

const FONTS = { block: '900 {s}px "Arial Black", "Arial Narrow", Arial, sans-serif', stencil: '700 {s}px "Courier New", Consolas, monospace',
  script: 'italic 700 {s}px Georgia, "DejaVu Serif", serif' };

/**
 * Where stickers go, in the order they fill up: [part, across, along, width, turn]. across is how far round from the
 * top, as a share of half the way round (1 = underneath, minus is the left); along is from the nose (0) to the tail
 * (1); width in world units. turn: 0 reads from behind, 1 and -1 along the pod's right and left side.
 */
const SPOTS = [
  ['cockpit', -0.29, 0.72, 0.95, -1], ['cockpit', 0.29, 0.72, 0.95, 1],
  ['engine', 0, 0.40, 0.95, 0], ['engine', 0, 0.83, 0.8, 0],
  ['cockpit', -0.31, 0.38, 0.95, -1], ['cockpit', 0.31, 0.38, 0.95, 1],
];
/** One more of each on the engines' sides, where there is room, so they are seen from the track as well. */
const SIDES = [[-0.45, 0.46, 0.95, -1], [0.45, 0.46, 0.95, 1], [-0.45, 0.68, 0.95, -1], [0.45, 0.68, 0.95, 1]];

/** Text as large as fits a box, centred on 0, 0. */
function fitText(g, text, font, w, h) {
  let size = h;
  g.font = FONTS[font].replace('{s}', size.toFixed(1));
  const wide = g.measureText(text).width;
  if (wide > w) { size *= w / wide; g.font = FONTS[font].replace('{s}', size.toFixed(1)); }
  g.fillText(text, 0, size * 0.04);
}

/** A sticker w pixels wide, centred on 0, 0. Half as high as it is wide. */
export function drawSticker(g, { lines, paper, ink, font }, w) {
  const h = w * 0.5, edge = w * 0.025;
  g.fillStyle = paper;
  g.fillRect(-w / 2, -h / 2, w, h);
  g.strokeStyle = ink;
  g.lineWidth = edge;
  g.strokeRect(-w / 2 + edge * 1.6, -h / 2 + edge * 1.6, w - edge * 3.2, h - edge * 3.2);
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((line, i) => {
    g.save();
    g.translate(0, lines.length > 1 ? (i ? h * 0.2 : -h * 0.16) : 0);
    fitText(g, line, font, w * 0.84, h * (lines.length > 1 ? 0.4 : 0.6));
    g.restore();
  });
}

/** A maker's badge w pixels wide, centred on 0, 0. */
export function drawBadge(g, { word, paper, ink, font }, w) {
  const h = w * 0.3;
  g.fillStyle = ink; g.fillRect(-w / 2, -h / 2, w, h);
  g.fillStyle = paper; g.fillRect(-w * 0.48, -h * 0.43, w * 0.96, h * 0.86);
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  fitText(g, word, font, w * 0.86, h * 0.72);
}

/** Draws at a place on a part's canvas (podFactory.js paintPart), in pixels that are square on the part. */
function at(g, { W, H, ax, ay }, across, along, turn, tilt, draw) {
  g.save();
  g.translate(W * (0.75 + across / 2), H * along);
  g.scale(ax / ay, 1);
  g.rotate(-turn * Math.PI / 2 + tilt);
  draw(ay);
  g.restore();
}

/**
 * Every name that goes on one part. canvas: { W, H, ax, ay } from paintPart, ax and ay being pixels per world unit.
 * hidden: how much of the part, from the front, is under something else (0 to 1): the names go behind it.
 */
export function paintAdverts(g, livery, kind, canvas, hidden = 0) {
  const { brand, banner, ads = [] } = livery, { W, H } = canvas;
  // Drawn a whole turn either side as well, for what crosses the seam.
  const all = (across, along, turn, tilt, draw) => { for (const round of [-2, 0, 2]) at(g, canvas, across + round, hidden + along * (1 - hidden), turn, tilt, draw); };
  if (brand) {
    const { word, paper, ink, font } = BRANDS[brand];
    const name = (w, h) => { g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, word, font, w, h); };
    if (banner && kind === 'engine') {
      // Its colours right round the engine, and its name over the top and down each side.
      const shown = 1 - hidden, y = (hidden + 0.16 * shown) * H, h = 0.15 * shown * H, line = 0.02 * H;
      g.fillStyle = paper;
      g.fillRect(0, y, W, h);
      g.fillStyle = ink;
      g.fillRect(0, y - line, W, line);
      g.fillRect(0, y + h, W, line);
      for (const across of [-2 / 3, 0, 2 / 3]) all(across, 0.16 + 0.15 / 2, 0, 0, (px) => { g.fillStyle = ink; name(1.05 * px, h * 0.72); });
    } else {
      const [across, along, w] = kind === 'engine' ? [0, 0.2, 1.15] : [0, 0.92, banner ? 1.3 : 1.1];
      all(across, along, 0, 0, (px) => drawBadge(g, BRANDS[brand], w * px));
    }
  }
  // Nobody measured where the stickers went: each is a little crooked, always the same way.
  const tilt = (i) => ((i * 37) % 11 - 5) * 0.018;
  const stick = (id, i, [across, along, w, turn]) => all(across, along, turn, tilt(i), (px) => drawSticker(g, sponsorDef(id), w * px));
  ads.forEach((id, i) => {
    const [on, ...spot] = SPOTS[i];
    if (on === kind) stick(id, i, /** @type {[number, number, number, number]} */ (spot));
    if (kind === 'engine' && i < SIDES.length) stick(id, i + 3, /** @type {[number, number, number, number]} */ (SIDES[i]));
  });
}

const pictures = new Map();
/** A small sponsor's sticker as an image for a page. */
export function stickerPicture(id) {
  if (!pictures.has(id)) {
    const canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 160;
    const g = canvas.getContext('2d');
    g.translate(160, 80);
    drawSticker(g, sponsorDef(id), 320);
    pictures.set(id, canvas.toDataURL());
  }
  return `<img class="sticker" alt="" src="${pictures.get(id)}">`;
}
