/** Maps of the tracks, for the hangar's pages. */
import { trackDef } from '../shared/tracks.js';

/** A track from above, as a line. */
export function trackMap(id) {
  const { controlPoints: points, open } = trackDef(id), [xs, ys] = [0, 1].map((k) => points.map((p) => p[k]));
  const [x, y, w, h] = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)], edge = Math.max(w, h * 1.4) * 0.09;
  const line = (cls) => `<poly${open ? 'line' : 'gon'} class="${cls}" points="${points.map((p) => p.map((v) => Math.round(v)).join()).join(' ')}" vector-effect="non-scaling-stroke"/>`;
  return `<svg class="track-map" viewBox="${[x - edge, y - edge, w + 2 * edge, h + 2 * edge].map(Math.round).join(' ')}">${line('road')}${line('middle')}</svg>`;
}

/** The same as the picture of a list's lit line: one track, or all of a championship's. @param {string[]} ids */
export const trackPicture = (ids) => `<div class="photo maps">${[...new Set(ids)].map(trackMap).join('')}</div>`;
