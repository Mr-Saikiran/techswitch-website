// What Wealthily's pages are served with: security headers, and the page that hands over data saved at
// the app's old address.

// The app may run only its own scripts and call only its own API and Anthropic, so a script that got in
// could not send saved data or keys anywhere else. Inline styles are allowed because the app sets widths
// on its charts. The frame is wealthily-move, below.
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https://techswitch.in",
  "connect-src 'self' https://api.anthropic.com",
  "worker-src 'self' blob:",
  'frame-src https://techswitch.in',
  "manifest-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

const HEADERS = {
  'content-security-policy': CSP,
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'cross-origin-opener-policy': 'same-origin',
};

/** Adds the security headers to an app response. */
export function secure(res) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(HEADERS)) out.headers.set(k, v);
  return out;
}

// GET https://techswitch.in/wealthily-move
// Wealthily left techswitch.in/wealthily for its own subdomain, and a browser keeps saved data per
// address. The new address opens this page in a hidden frame (js/move.js in the wealthily repo) and asks
// for that data; it passes between the two pages inside the browser and never reaches this Worker. Only
// wealthily.techswitch.in is answered, and "done", sent once the data is safe there, removes the old copy.
const MOVE = `<!doctype html><meta charset="utf-8"><title>Wealthily has moved</title>
<p>Wealthily is now at <a href="https://wealthily.techswitch.in/">wealthily.techswitch.in</a>.</p>
<script>
const APP = 'https://wealthily.techswitch.in';
const mine = (k) => k.startsWith('wealthily:') || k.startsWith('finadvizor:');
addEventListener('message', (e) => {
  if (e.origin !== APP || e.source !== parent) return;
  const type = e.data && e.data.type;
  try {
    const keys = Object.keys(localStorage).filter(mine);
    if (type === 'wealthily-move:get') {
      const items = Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)]));
      if (localStorage.getItem('mode')) items.mode = localStorage.getItem('mode'); // shared with techswitch.in, so it stays
      e.source.postMessage({ type: type + ':reply', items }, APP);
    } else if (type === 'wealthily-move:done') {
      keys.forEach((k) => localStorage.removeItem(k));
      e.source.postMessage({ type: type + ':reply' }, APP);
    }
  } catch { /* storage blocked: the app times out and tries next time */ }
});
</script>`;

export const movePage = () => new Response(MOVE, { headers: {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; base-uri 'none'; frame-ancestors https://wealthily.techswitch.in",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex',
} });
