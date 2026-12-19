// Made-up workouts for screenshots and testing: 20 weeks of push / pull / legs for an invented lifter.
// No real person's data. Same numbers every time (fixed random seed), dated back from the day you pass in.
//   import { sampleSeed } from './sample-seed.mjs'; sampleSeed('2026-12-17') -> { sessions: [...] }
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// [name, unit, start weight, end weight, weight step, fewest reps, most reps, sets]; null weight = body weight
const EX = {
  bench: ['Flat bench press', 'kg', 65, 77.5, 2.5, 6, 8, 4],
  incDb: ['Incline dumbbell press', 'db', 22, 28, 2, 8, 10, 3],
  shPress: ['Shoulder press', 'db', 18, 24, 2, 8, 10, 3],
  lateral: ['Lateral raises', 'db', 8, 11, 1, 12, 15, 3],
  pushdown: ['Triceps pushdown', 'kg', 22.5, 32.5, 2.5, 10, 12, 3],
  incMach: ['Incline machine press', 'kg', 45, 60, 5, 8, 10, 4],
  fly: ['Pec fly machine', 'kg', 40, 55, 5, 10, 12, 3],
  arnold: ['Arnold press', 'db', 14, 20, 2, 8, 10, 3],
  cabLat: ['Cable lateral raise', 'kg', 5, 8.75, 1.25, 12, 15, 3],
  ohTri: ['Overhead triceps extension', 'db', 20, 28, 2, 10, 12, 3],
  pulldown: ['Lat pulldown', 'kg', 50, 65, 5, 8, 10, 4],
  row: ['Seated cable row', 'kg', 50, 65, 5, 8, 10, 3],
  facePull: ['Face pulls', 'kg', 15, 22.5, 2.5, 12, 15, 3],
  curl: ['Barbell curl', 'kg', 27.5, 37.5, 2.5, 8, 10, 3],
  hammer: ['Hammer curl', 'db', 12, 18, 2, 10, 12, 3],
  pullUp: ['Pull ups', 'bw', null, null, 1, 6, 11, 4],
  bbRow: ['Barbell row', 'kg', 60, 75, 2.5, 6, 8, 4],
  straight: ['Straight-arm pulldown', 'kg', 22.5, 32.5, 2.5, 10, 12, 3],
  dbCurl: ['Dumbbell curl', 'db', 10, 16, 2, 8, 10, 3],
  preacher: ['Preacher curl', 'kg', 22.5, 30, 2.5, 8, 10, 3],
  squat: ['Squat', 'kg', 80, 102.5, 2.5, 5, 8, 4],
  legPress: ['Leg press', 'kg', 140, 190, 10, 10, 12, 3],
  rdl: ['Romanian deadlift', 'kg', 70, 95, 5, 6, 8, 3],
  legCurl: ['Leg curl', 'kg', 40, 55, 5, 10, 12, 3],
  calf: ['Calf raises', 'kg', 60, 85, 5, 12, 15, 3],
  legExt: ['Leg extension', 'kg', 45, 65, 5, 10, 12, 3],
  hipThrust: ['Hip thrust', 'kg', 80, 120, 10, 8, 10, 3],
  lunge: ['Lunges', 'db', 12, 20, 2, 10, 12, 3],
  legRaise: ['Hanging leg raises', 'bw', null, null, 1, 8, 15, 3],
};
const DAYS = {
  Push: [['bench', 'incDb', 'shPress', 'lateral', 'pushdown'], ['incMach', 'fly', 'arnold', 'cabLat', 'ohTri']],
  Pull: [['pulldown', 'row', 'facePull', 'curl', 'hammer'], ['pullUp', 'bbRow', 'straight', 'dbCurl', 'preacher']],
  Legs: [['squat', 'legPress', 'legCurl', 'calf'], ['hipThrust', 'rdl', 'legExt', 'lunge', 'legRaise']],
};
// a normal week, in days before "today" (a Wednesday): Mon legs, Tue pull, Wed push, Fri pull, Sat push
const WEEK = [['Push', 4], ['Pull', 5], ['Push', 7], ['Pull', 8], ['Legs', 9]]; // Sat, Fri, Wed, Tue, Mon of the last week
const MUSCLE = { Push: ['Chest', 'Shoulders'], Pull: ['Back', 'Arms'], Legs: ['Legs'] };

export function sampleSeed(today, weeks = 20) {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const sessions = [], turn = { Push: 0, Pull: 0, Legs: 0 };
  const plan = [['Pull', 1], ['Legs', 2]]; // yesterday and the day before, so today's suggestion is a push day
  for (let w = 0; w < weeks; w++) WEEK.forEach(([d, back]) => plan.push([d, back + w * 7]));
  plan.sort((a, b) => b[1] - a[1]);
  const total = plan.length;
  plan.forEach(([day, back], i) => {
    if (back > 12 && rnd() < 0.06) return; // the odd missed day
    const version = DAYS[day][turn[day]++ % 2], p = i / (total - 1);
    const exercises = version.map((k) => {
      const [name, unit, w0, w1, step, lo, hi, n] = EX[k];
      const stages = w0 == null ? hi - lo : (w1 - w0) / step;
      const at = Math.min(stages, p * stages * 1.02 + (rnd() - 0.5) * 0.5);
      const whole = Math.max(0, Math.floor(at)), part = Math.max(0, at - whole);
      const weight = w0 == null ? null : Math.round((w0 + whole * step) * 100) / 100;
      const top = w0 == null ? lo + Math.round(at) : lo + Math.round(part * (hi - lo));
      const sets = Array.from({ length: n }, (_, j) => ({ w: weight, u: weight == null ? null : unit, r: Math.max(lo - 1, top - Math.floor(j * 0.7 + rnd() * 0.6)) }));
      const text = `${name} ${weight == null ? '' : weight + (unit === 'kg' ? 'kg' : unit) + ' '}${sets.map((s) => s.r).join(', ')}`;
      return { name, sets, raw: text, note: '' };
    });
    const soreness = {};
    [...MUSCLE[day], ...(version.includes('legRaise') ? ['Abs'] : [])].forEach((m) => { soreness[m] = back === 1 ? 2 : 1 + Math.round(rnd()); });
    sessions.push({ date: addDays(today, -back), label: day, note: '', exercises, rawText: '', src: 'app', srcNote: '', soreness });
  });
  return { built: today, sessions };
}
