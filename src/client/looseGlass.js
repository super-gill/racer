/**
 * What falls out of a broken window after the first pieces: glass that nothing holds. The rule is what a real
 * shard needs: an unbroken way back to the frame, and a root at least as wide as the rest of it. One that is thin at the root
 * and fatter further out snaps at the thin place; a sharp one that only gets narrower stands.
 *
 * It works on a coarse grid of the pane, 1 for glass and 0 for air, with the frame all round it.
 */

const FATTER = 1.15, SLACK = 3;  // how much fatter than its root a shard may get: a share, and a bit for the grid (3 is one cell)
const ROUNDS = 25;               // snapping one can leave another badly held; it settles in far fewer than this

/** How far each cell is from air, 3 to a cell. The frame isn't air: glass is held there. */
function thickness(glass, w, h) {
  const d = new Int32Array(w * h), far = 3 * (w + h);
  const near = (i, x, y, s) => {
    let least = d[i];
    const row = i - s * w, up = s > 0 ? y > 0 : y < h - 1, back = s > 0 ? x > 0 : x < w - 1, ahead = s > 0 ? x < w - 1 : x > 0;
    if (back) least = Math.min(least, d[i - s] + 3);
    if (up) {
      least = Math.min(least, d[row] + 3);
      if (back) least = Math.min(least, d[row - s] + 4);
      if (ahead) least = Math.min(least, d[row + s] + 4);
    }
    d[i] = least;
  };
  for (let i = 0; i < d.length; i++) d[i] = glass[i] ? far : 0;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (d[i]) near(i, x, y, 1);
  for (let y = h - 1, i = w * h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) if (d[i]) near(i, x, y, -1);
  return d;
}

/**
 * The best-held way from the frame to each cell, the one whose thinnest place is widest. Returns that place's
 * thickness (0 for glass with no way at all) and which cell it is.
 */
function hold(d, w, h) {
  const held = new Int32Array(w * h), neck = new Int32Array(w * h), waiting = [];
  const reach = (i, from) => {
    if (!d[i] || held[i]) return;
    if (from < 0 || d[i] < held[from]) { held[i] = d[i]; neck[i] = i; } else { held[i] = held[from]; neck[i] = neck[from]; }
    (waiting[held[i]] ??= []).push(i);
  };
  // Widest first. The frame's own cells wait their turn with the rest.
  const edge = [];
  for (let i = 0; i < d.length; i++) if (d[i] && (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1)) (edge[d[i]] ??= []).push(i);
  for (let width = Math.max(edge.length, 1) - 1; width > 0; width--) {
    for (const i of edge[width] ?? []) reach(i, -1);
    const cells = waiting[width] ?? [];
    for (let n = 0; n < cells.length; n++) {
      const i = cells[n], x = i % w;
      if (x > 0) reach(i - 1, i);
      if (x < w - 1) reach(i + 1, i);
      if (i >= w) reach(i - w, i);
      if (i < w * (h - 1)) reach(i + w, i);
    }
  }
  return { held, neck };
}

/** The shortest line across the glass at a thin place, from air to air (or the frame). */
function across(glass, w, h, cell, reach) {
  const cx = cell % w, cy = Math.floor(cell / w), r = Math.ceil(reach / 3) * 2 + 3;
  const air = (x, y) => x < 0 || y < 0 || x >= w || y >= h || !glass[y * w + x];
  let a = [cx, cy], best = Infinity;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    const far = Math.hypot(x - cx, y - cy);
    if (far < best && x >= 0 && y >= 0 && x < w && y < h && air(x, y)) { best = far; a = [x, y]; }
  }
  const [ux, uy] = [(a[0] - cx) / best, (a[1] - cy) / best];
  let b = [cx - ux * r, cy - uy * r]; best = Infinity;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    const far = Math.hypot(x - cx, y - cy);
    if (far < best && (x - cx) * ux + (y - cy) * uy < -0.5 * far && air(x, y)) { best = far; b = [x, y]; }
  }
  return [a, b];
}

/**
 * Lets go of everything that isn't held, in place.
 * @param {Uint8Array} glass 1 for glass, 0 for air
 * @returns {number[][][]} where shards snapped: lines across the glass, in cells
 */
export function dropLoose(glass, w, h) {
  const snaps = [];
  for (let round = 0; round < ROUNDS; round++) {
    const d = thickness(glass, w, h), { held, neck } = hold(d, w, h), thin = new Set();
    for (let i = 0; i < glass.length; i++) {
      if (!glass[i]) continue;
      if (!held[i]) glass[i] = 0;
      else if (d[i] > held[i] * FATTER + SLACK) thin.add(neck[i]);
    }
    if (!thin.size) break;
    const lines = [...thin].map((cell) => across(glass, w, h, cell, d[cell]));
    for (const [a, b] of lines) {
      const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2);
      for (let k = 0; k <= steps; k++) {
        const x = Math.round(a[0] + (b[0] - a[0]) * k / steps), y = Math.round(a[1] + (b[1] - a[1]) * k / steps);
        // Two cells wide, so nothing holds on by a corner.
        for (const [i, j] of [[x, y], [x + 1, y]]) if (i >= 0 && j >= 0 && i < w && j < h) glass[j * w + i] = 0;
      }
    }
    snaps.push(...lines);
  }
  return snaps;
}
