// node tools/build.mjs [outDir]
// Produces, in outDir (default ../dist):
//   lastset-personal.html  single-file page WITH data/seed.js if present (owner only; local mode, no sign-in)
//   lastset-public.html    single-file local-only page with NO personal data
//   public-site/           static site: cloud sign-in + sync enabled, NO personal data (Cloudflare Pages and Netlify read
//                          _headers; Vercel reads the vercel.json made here from it)
//   lastset-site.zip       the public-site folder zipped
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] || path.join(root, '..', 'dist'));
const rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const has = (f) => fs.existsSync(path.join(root, f));
const esc = (s) => s.replace(/<\/(script)/gi, '<\/$1');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const css = rd('styles.css');
// single-file pages have no separate files, so no 3D launch animation there: its cover and script are left out
const body = rd('index.html').match(/<body>([\s\S]*?)<script src="parser.js">/)[1]
  .replace(/<div id="intro"[\s\S]*?<script src="intro.js"><\/script>\r?\n?/, () => '');
if (/id="intro"|intro\.js/.test(body)) throw new Error('the launch animation could not be taken out of the single-file page');
// single-file pages never include config.js, so they stay local-only (no sign-in, nothing sent anywhere)
function singleFile(withData) {
  const scripts = [rd('parser.js'), ...(withData && has('data/seed.js') ? [rd('data/seed.js')] : []), rd('core.js'), rd('body.js'), rd('cloud.js'), rd('app.js')];
  return `<title>LastSet</title>\n<script>${esc(rd('theme.js'))}</script>\n<style>${css}</style>\n${body}${scripts.map((s) => `<script>${esc(s)}</script>\n`).join('')}`;
}
if (has('data/seed.js')) fs.writeFileSync(path.join(out, 'lastset-personal.html'), singleFile(true));
fs.writeFileSync(path.join(out, 'lastset-public.html'), singleFile(false));

const site = path.join(out, 'public-site');
fs.mkdirSync(site);
for (const f of ['styles.css', 'app.js', 'diet.js', 'measure.js', 'routines.js', 'foods.json', 'core.js', 'body.js', 'cloud.js', 'config.js', 'parser.js', 'privacy.html', 'credits.html', 'icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/shortcut-workout.png', 'icons/shortcut-progress.png', 'icons/qr-get.svg', 'icons/qr-get-netlify.svg', 'icons/qr-get-vercel.svg', 'manifest.webmanifest', 'index.html', 'get.html', 'get.js', 'install.js', 'theme.js', 'intro.js', 'sw.js', '_headers', 'shots/app-today.webp', 'shots/app-workout.webp', 'shots/app-progress.webp', 'shots/app-wide.webp', 'shots/share.png',  'body3d.js', 'launch3d.js', 'form3d.js', 'vendor/three.module.min.js', 'vendor/three.LICENSE', 'models/body.bin', 'models/skin.bin', 'models/muscles.bin', 'models/LICENSE-muscles.md', 'fonts/manrope-latin.woff2', 'fonts/manrope-latin-ext.woff2', 'fonts/space-grotesk-latin.woff2', 'fonts/space-grotesk-latin-ext.woff2', 'fonts/OFL-Manrope.txt', 'fonts/OFL-SpaceGrotesk.txt', '.well-known/assetlinks.json']) { fs.mkdirSync(path.dirname(path.join(site, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(site, f)); }

// Vercel does not read _headers: the same security headers in its own format, and short addresses (/get, /privacy) as on
// the other hosts. Made from _headers, so the two never disagree.
const headers = []; let inAll = false;
for (const line of rd('_headers').split(/\r?\n/)) {
  if (!line.trim() || line.trim().startsWith('#')) continue;
  if (!/^\s/.test(line)) { inAll = line.trim() === '/*'; continue; }
  const i = line.indexOf(':');
  if (inAll && i > 0) headers.push({ key: line.slice(0, i).trim(), value: line.slice(i + 1).trim() });
}
if (!headers.some((h) => h.key === 'Content-Security-Policy')) throw new Error('no Content-Security-Policy in _headers');
fs.writeFileSync(path.join(site, 'vercel.json'), JSON.stringify({ cleanUrls: true, headers: [{ source: '/(.*)', headers }] }, null, 2) + '\n');

try {
  execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${site}\*' -DestinationPath '${path.join(out, 'lastset-site.zip')}' -Force`]);
} catch (e) { console.warn('zip skipped:', e.message); }

const leak = fs.readdirSync(site).filter((f) => /seed/i.test(f));
const pub = fs.readFileSync(path.join(out, 'lastset-public.html'), 'utf8');
if (leak.length || /"sessions":\[\{/.test(pub) || /GYM_SEED = /.test(pub)) throw new Error('personal data leaked into a public build');
for (const f of fs.readdirSync(out)) console.log(f, fs.statSync(path.join(out, f)).isFile() ? (fs.statSync(path.join(out, f)).size / 1024).toFixed(0) + ' KB' : '(folder)');
