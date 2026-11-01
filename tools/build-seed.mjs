// Usage: node tools/build-seed.mjs <Keep folder> [--report]
// Reads every Google Keep Takeout JSON, parses workout notes, writes data/seed.js
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const P = require('../parser.js');

const dir = process.argv[2];
const report = process.argv.includes('--report');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));

const byDate = new Map();
const log = { notes: [], skipped: [], dupes: [], warnings: [] };

for (const f of files) {
  const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const text = j.textContent || (j.listContent || []).map((x) => x.text).join('\n');
  const title = j.title || f;
  const r = P.parseNote(text, { title });
  if (!r.days.length) { log.skipped.push(`${title} (${f}) - ${r.headers} date headers`); continue; }
  log.notes.push(`${title}: ${r.days.length} days, ${r.days[0].date} -> ${r.days[r.days.length - 1].date}`);
  r.warnings.forEach((w) => log.warnings.push(`${title}: ${w}`));
  for (const d of r.days) {
    const old = byDate.get(d.date);
    if (old) {
      const keep = d.rawText.length > old.rawText.length ? d : old;
      log.dupes.push(`${d.date}: "${old.srcNote}" vs "${d.srcNote}" -> kept "${keep.srcNote}"`);
      byDate.set(d.date, keep);
    } else byDate.set(d.date, d);
  }
}

const sessions = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
let exCount = 0, setCount = 0, check = 0, empty = 0;
const bad = [];
sessions.forEach((s) => s.exercises.forEach((e) => {
  exCount++; setCount += e.sets.length;
  if (e.check) { check++; bad.push(`${s.date} | ${e.raw.split('\n')[0]}  => ${e.name} ${JSON.stringify(e.sets.slice(0, 3))}`); }
  else if (!e.sets.length && e.minutes == null) { empty++; if (report) bad.push(`(no sets) ${s.date} | ${e.raw.split('\n')[0]}`); }
}));

fs.mkdirSync(path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\//, '')), '..', 'data'), { recursive: true });
const out = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\//, '')), '..', 'data', 'seed.js');
fs.writeFileSync(out, 'window.GYM_SEED = ' + JSON.stringify({ built: new Date().toISOString(), sessions }) + ';\n');

console.log(`notes used: ${log.notes.length}\n  ` + log.notes.join('\n  '));
console.log(`skipped (not workout logs): ${log.skipped.length}\n  ` + log.skipped.join('\n  '));
console.log(`date corrections:\n  ` + log.warnings.join('\n  '));
console.log(`duplicate dates: ${log.dupes.length}\n  ` + log.dupes.join('\n  '));
console.log(`\nsessions=${sessions.length} exercises=${exCount} sets=${setCount} needCheck=${check} noSets=${empty}`);
if (report) console.log(bad.join('\n'));
else console.log(bad.slice(0, 80).join('\n'));
