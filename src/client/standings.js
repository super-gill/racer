/**
 * The tournament standings table: one row per driver, their place and points in each race so far,
 * and their total. Used by the solo standings screen and the LAN lobby between races.
 */
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** Shortest name that still tells the tracks apart: "Desert", "Foundry", "Salt". */
const shortTrack = (name) => name.split(' ')[0];

/** HTML for the table. view: standingsView() from shared/tournament.js. myKey: the row to highlight. titleOf(key): a driver's title, if any. */
export function standingsTableHtml(view, myKey, titleOf = () => null) {
  const head = `<tr class="head"><td></td><td></td>${view.tracks.map((t, i) =>
    `<td class="${i === view.round - 1 ? 'latest' : ''}">${escapeHtml(shortTrack(t.name))}</td>`).join('')}<td>Pts</td></tr>`;
  const rows = view.table.map((e, i) => {
    const cells = e.results.map((r, k) => {
      const cls = k === view.round - 1 ? ' class="latest"' : '';
      if (!r) return `<td${cls}>${k < view.round ? '-' : ''}</td>`;
      return r.dnf ? `<td${cls} title="${escapeHtml(r.dnf)}">Out</td>` : `<td${cls}>${ordinal(r.pos)} <span>+${r.points}</span></td>`;
    }).join('');
    const cls = [e.key === myKey && 'me', !e.human && 'ai', i === 0 && view.over && view.tracks.length > 1 && 'champion'].filter(Boolean).join(' ');
    return `<tr class="${cls}"><td>${i + 1}.</td><td>${escapeHtml(e.name)}${titleOf(e.key) ? `<div class="title">${escapeHtml(titleOf(e.key))}</div>` : ''}</td>${cells}<td class="pts">${e.points}</td></tr>`;
  }).join('');
  return head + rows;
}

/** One line on where the series stands, e.g. "After race 2 of 3. Next: Salt Flats". */
export function standingsSummary(view) {
  const count = view.tracks.length;
  if (view.over && count === 1) return `Winner: ${view.table[0]?.name ?? 'nobody'}`;
  if (view.over) return `Final standings after ${count} races. Champion: ${view.table[0]?.name ?? 'nobody'}`;
  const next = view.tracks[view.round]?.name;
  if (view.round === 0) return `${count} races: ${view.tracks.map((t) => t.name).join(', ')}. Next: ${next}`;
  return `After race ${view.round} of ${count}. Next: ${next}`;
}
