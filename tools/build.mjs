// node tools/build.mjs [outDir]
// Produces, in outDir (default ../dist):
//   iron-log-personal.html  single-file page WITH the bundled workout data (for the owner only)
//   iron-log-public.html    single-file page with NO personal data (safe to share with friends)
//   public-site/            static site with NO personal data (service worker + manifest, host anywhere)
//   iron-log-site.zip       the public-site folder zipped (drag onto Netlify Drop / upload to GitHub Pages)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] || path.join(root, '..', 'dist'));
const rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const esc = (s) => s.replace(/<\/(script)/gi, '<\\/$1');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const css = rd('styles.css');
const body = rd('index.html').match(/<body>([\s\S]*?)<script src="parser.js">/)[1];
function singleFile(withData) {
  const hasSeed = fs.existsSync(path.join(root, 'data/seed.js'));
  const scripts = [rd('parser.js'), ...(withData && hasSeed ? [rd('data/seed.js')] : []), rd('core.js'), rd('app.js')];
  return `<title>Iron Log</title>\n<style>${css}</style>\n${body}${scripts.map((s) => `<script>${esc(s)}</script>\n`).join('')}`;
}
if (fs.existsSync(path.join(root, 'data/seed.js'))) fs.writeFileSync(path.join(out, 'iron-log-personal.html'), singleFile(true));
fs.writeFileSync(path.join(out, 'iron-log-public.html'), singleFile(false));

const site = path.join(out, 'public-site');
fs.mkdirSync(site);
for (const f of ['styles.css', 'app.js', 'core.js', 'parser.js', 'icon.svg', 'manifest.webmanifest']) fs.copyFileSync(path.join(root, f), path.join(site, f));
fs.writeFileSync(path.join(site, 'index.html'), rd('index.html').replace(/<script src="data\/seed.js"><\/script>\n?/, ''));
fs.writeFileSync(path.join(site, 'sw.js'), rd('sw.js').replace("'data/seed.js', ", ''));

try {
  execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${site}\\*' -DestinationPath '${path.join(out, 'iron-log-site.zip')}' -Force`]);
} catch (e) { console.warn('zip skipped:', e.message); }

const leak = fs.readdirSync(site).filter((f) => /seed/i.test(f));
const pub = fs.readFileSync(path.join(out, 'iron-log-public.html'), 'utf8');
if (leak.length || /GYM_SEED/.test(pub.replace(/window\.GYM_SEED && window\.GYM_SEED/g, '')) && /"sessions":\[\{/.test(pub)) throw new Error('personal data leaked into the public build');
for (const f of fs.readdirSync(out)) console.log(f, fs.statSync(path.join(out, f)).isFile() ? (fs.statSync(path.join(out, f)).size / 1024).toFixed(0) + ' KB' : '(folder)');
