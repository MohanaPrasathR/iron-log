// node tools/build-android.mjs [outDir]      builds the signed Google Play package from android/
// Makes LastSet.aab (upload this to Play Console) and LastSet.apk (try it on your own phone).
// The signing key stays outside the project: KEY_DIR holds signing.keystore and signing-key-info.txt
// (default: Downloads/LastSet - Google Play package). Its passwords are passed to the build and never printed.
// Needs Android Studio (its Java and SDK) and, the first time, internet for the build libraries.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] || path.join(root, '..', 'dist-android'));
const keys = process.env.KEY_DIR || path.join(os.homedir(), 'Downloads', 'LastSet - Google Play package');
const info = fs.readFileSync(path.join(keys, 'signing-key-info.txt'), 'utf8');
const pick = (label) => { const m = info.match(new RegExp('^' + label + ':\\s*(.+)$', 'mi')); if (!m) throw new Error(`signing-key-info.txt has no "${label}"`); return m[1].trim(); };
const java = process.env.JAVA_HOME || 'C:/Program Files/Android/Android Studio/jbr';
const sdk = process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const dists = path.join(os.homedir(), '.gradle', 'wrapper', 'dists');
const gradle = process.env.GRADLE || (() => { for (const v of fs.existsSync(dists) ? fs.readdirSync(dists).filter((x) => /^gradle-8\.(1[3-9]|[2-9]\d)/.test(x)) : []) for (const h of fs.readdirSync(path.join(dists, v))) { const b = path.join(dists, v, h, v.replace(/-(bin|all)$/, ''), 'bin', 'gradle.bat'); if (fs.existsSync(b)) return b; } throw new Error('Gradle 8.13 or newer not found: open any project in Android Studio once, or set GRADLE'); })();
const env = { ...process.env, JAVA_HOME: java, ANDROID_HOME: sdk, LASTSET_KEYSTORE: path.join(keys, 'signing.keystore'), LASTSET_STORE_PASSWORD: pick('Key store password'), LASTSET_KEY_ALIAS: pick('Key alias'), LASTSET_KEY_PASSWORD: pick('Key password') };

const r = spawnSync(`"${gradle}"`, ['-p', `"${path.join(root, 'android')}"`, ':app:bundleRelease', ':app:assembleRelease', '--no-daemon', '--console=plain', '-q'], { env, stdio: 'inherit', shell: true });
if (r.status) process.exit(r.status || 1);
fs.mkdirSync(out, { recursive: true });
const built = path.join(root, 'android', 'app', 'build', 'outputs');
fs.copyFileSync(path.join(built, 'bundle', 'release', 'app-release.aab'), path.join(out, 'LastSet.aab'));
fs.copyFileSync(path.join(built, 'apk', 'release', 'app-release.apk'), path.join(out, 'LastSet.apk'));

// the website only trusts the app signed with the key it lists
const tools = fs.readdirSync(path.join(sdk, 'build-tools')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop();
const v = spawnSync(`"${path.join(sdk, 'build-tools', tools, 'apksigner.bat')}"`, ['verify', '--print-certs', `"${path.join(out, 'LastSet.apk')}"`], { env, shell: true, encoding: 'utf8' });
const cert = (v.stdout.match(/SHA-256 digest: ([0-9a-f]{64})/) || [])[1] || '';
const want = JSON.parse(fs.readFileSync(path.join(root, '.well-known', 'assetlinks.json'), 'utf8')).flatMap((x) => x.target.sha256_cert_fingerprints).map((x) => x.replace(/:/g, '').toLowerCase());
for (const f of ['LastSet.aab', 'LastSet.apk']) console.log(f, (fs.statSync(path.join(out, f)).size / 1048576).toFixed(2) + ' MB', path.join(out, f));
console.log(cert && want.includes(cert) ? 'signed with the key the website trusts' : 'WARNING: the signing key is not in .well-known/assetlinks.json, so the app would show an address bar');
