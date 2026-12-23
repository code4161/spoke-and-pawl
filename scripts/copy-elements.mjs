// Puts the Web Components script beside the site's own files, so the club page loads it from this site and not a CDN.
import { copyFileSync, mkdirSync } from 'node:fs';

const from = new URL('../node_modules/@tensorpass/aiconnect-elements/dist/', import.meta.url);
const to = new URL('../public/vendor/', import.meta.url);
mkdirSync(to, { recursive: true });
for (const name of ['aiconnect-elements.js', 'aiconnect-loader.js', 'aiconnect-pdf.js', 'aiconnect-pcm-worklet.js']) {
  copyFileSync(new URL(name, from), new URL(name, to));
}
