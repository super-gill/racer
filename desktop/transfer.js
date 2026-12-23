/**
 * Brings a career over from the browser version. The browser keeps it under the address it was raced at
 * (http://localhost:8080), where only a page from that same address can read it. So the app, which serves that
 * address now, opens a page there in the browser; the page shows what it found and, on a click, sends it here.
 *
 * The page's address carries a secret made for this one transfer, and only this computer may answer.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { cleanEntries } from './saves.js';

const PATH = '/desktop-transfer';
const MAX_BODY = 8_000_000;
const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** received(entries): saves them; returns false if that failed. */
export function createTransfer(received) {
  let secret = null;

  const matches = (given) => secret !== null && typeof given === 'string' && given.length === secret.length
    && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  const answer = (res, status, text) => { res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' }); res.end(text); };

  return {
    /** The path to open in the browser. Any earlier one stops working. */
    begin() { secret = randomBytes(24).toString('hex'); return `/transfer.html#${secret}`; },

    /** For startHost: takes the page's answer. */
    handle(req, res) {
      if (req.url !== PATH) return false;
      if (req.method !== 'POST' || !LOCAL.has(req.socket.remoteAddress) || !matches(req.headers['x-transfer'])) { answer(res, 403, 'Forbidden'); return true; }
      const chunks = [];
      let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BODY) { answer(res, 413, 'Too big'); req.destroy(); } else chunks.push(chunk);
      });
      req.on('end', () => {
        if (size > MAX_BODY) return;
        let entries = null;
        try { entries = cleanEntries(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { /* not a save */ }
        if (!entries || !Object.keys(entries).length || !matches(req.headers['x-transfer'])) { answer(res, 400, 'Not a save'); return; }
        if (!received(entries)) { answer(res, 500, 'Could not save'); return; }
        secret = null;
        answer(res, 200, 'ok');
      });
      return true;
    },
  };
}
