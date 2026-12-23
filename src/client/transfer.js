/**
 * The page the desktop app opens in the browser to fetch a career kept there (desktop/transfer.js). Reads this
 * browser's own saves, whatever `storage` is elsewhere, and sends them to the app when asked.
 */
import { $, ordinal } from './dom.js';
import { sanitizeCareer, isCareerSave } from '../shared/career.js';
import { standingOf } from '../shared/season.js';

const secret = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
const note = (text) => { $('transfer-note').textContent = text; };

const saves = Object.fromEntries(Object.keys(localStorage).filter((key) => key.startsWith('pod-proto.')).map((key) => [key, localStorage.getItem(key)]));
let raw = null;
try { raw = JSON.parse(saves['pod-proto.career.v2'] ?? saves['pod-proto.garage.v1'] ?? 'null'); } catch { /* not a career */ }

if (!secret) note('Open this from the app: Settings, Bring over a career.');
else if (!isCareerSave(raw)) note('There is no career in this browser. If you raced in another one (Chrome, Edge, Firefox), make that your default browser, then try again from the app.');
else {
  const c = sanitizeCareer(raw), { rank } = standingOf(c.season), races = c.record.races;
  note(`Found your career: ${c.credits} cr, ${races} race${races === 1 ? '' : 's'}, ranked ${ordinal(rank)}. Your settings and free builds come along.`);
  $('transfer-go').hidden = false;
  $('transfer-go').addEventListener('click', async () => {
    $('transfer-go').disabled = true;
    let ok = false;
    try { ok = (await fetch('/desktop-transfer', { method: 'POST', headers: { 'X-Transfer': secret }, body: JSON.stringify(saves) })).ok; } catch { /* the app is closed */ }
    note(ok ? 'Done. Your career is in the app: you can close this page.' : 'That didn\'t work. Check the app is open, then start again from its Settings.');
    $('transfer-go').hidden = true;
  });
}
