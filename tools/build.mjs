// node tools/build.mjs [outDir]
// Produces, in outDir (default ../dist):
//   lastset-personal.html  single-file page WITH data/seed.js if present (owner only; local mode, no sign-in)
//   lastset-public.html    single-file local-only page with NO personal data
//   public-site/           static site: cloud sign-in + sync enabled, NO personal data (host anywhere)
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
// single-file pages have no separate files, so the intro script goes back inline there
const body = rd('index.html').match(/<body>([\s\S]*?)<script src="parser.js">/)[1]
  .replace('<script src="intro.js"></script>', () => `<script>${esc(rd('intro.js'))}</script>`);
// single-file pages never include config.js, so they stay local-only (no sign-in, nothing sent anywhere)
function singleFile(withData) {
  const scripts = [rd('parser.js'), ...(withData && has('data/seed.js') ? [rd('data/seed.js')] : []), rd('core.js'), rd('body.js'), rd('cloud.js'), rd('app.js')];
  return `<title>LastSet</title>\n<style>${css}</style>\n${body}${scripts.map((s) => `<script>${esc(s)}</script>\n`).join('')}`;
}
if (has('data/seed.js')) fs.writeFileSync(path.join(out, 'lastset-personal.html'), singleFile(true));
fs.writeFileSync(path.join(out, 'lastset-public.html'), singleFile(false));

const site = path.join(out, 'public-site');
fs.mkdirSync(site);
for (const f of ['styles.css', 'app.js', 'core.js', 'body.js', 'cloud.js', 'config.js', 'parser.js', 'privacy.html', 'icon.svg', 'manifest.webmanifest', 'index.html', 'intro.js', 'sw.js', '_headers']) fs.copyFileSync(path.join(root, f), path.join(site, f));

try {
  execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${site}\*' -DestinationPath '${path.join(out, 'lastset-site.zip')}' -Force`]);
} catch (e) { console.warn('zip skipped:', e.message); }

const leak = fs.readdirSync(site).filter((f) => /seed/i.test(f));
const pub = fs.readFileSync(path.join(out, 'lastset-public.html'), 'utf8');
if (leak.length || /"sessions":\[\{/.test(pub) || /GYM_SEED = /.test(pub)) throw new Error('personal data leaked into a public build');
for (const f of fs.readdirSync(out)) console.log(f, fs.statSync(path.join(out, f)).isFile() ? (fs.statSync(path.join(out, f)).size / 1024).toFixed(0) + ' KB' : '(folder)');
