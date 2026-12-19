// node tools/build-foods.mjs <FoodData_Central_sr_legacy_food_csv_2018-04 folder>
// Builds foods.json: the foods you can log in Diet, with calories, protein, carbs, fat and fibre per 100 g and common
// portions in grams. Source: USDA FoodData Central, SR Legacy (April 2018), public domain:
//   https://fdc.nal.usda.gov/download-datasets  (FoodData_Central_sr_legacy_food_csv_2018-04.zip)
//   U.S. Department of Agriculture, Agricultural Research Service. FoodData Central, 2019. fdc.nal.usda.gov.
// COMMON below are everyday foods shown first, with plain names; every other food stays searchable under USDA's name.
// Output: { v, source, common: [[id, name]], foods: { id: [name, kcal, protein, carbs, fat, fibre, [[portion, grams]...]] } }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = process.argv[2];
if (!dir) { console.error('usage: node tools/build-foods.mjs <sr-legacy-csv-folder>'); process.exit(1); }
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function csv(f) { // RFC 4180 rows (quoted fields, "" inside quotes)
  const t = fs.readFileSync(path.join(dir, f), 'utf8'), rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (ch !== '\r') cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const [head, ...rest] = rows; return rest.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const COMMON = [
  [168878, 'Rice, white, cooked'], [169704, 'Rice, brown, cooked'], [173904, 'Oats, dry'], [172688, 'Bread, whole wheat'],
  [171845, 'Naan'], [174077, 'Naan, whole wheat'], [169737, 'Pasta, cooked'], [170438, 'Potato, boiled'], [168483, 'Sweet potato, baked'],
  [171287, 'Egg, whole'], [173424, 'Egg, boiled'], [172183, 'Egg white'], [171477, 'Chicken breast, cooked'], [172388, 'Chicken thigh, cooked'],
  [175168, 'Salmon, cooked'], [173709, 'Tuna, canned in water'], [175177, 'Tilapia, cooked'], [174032, 'Beef mince (85% lean), cooked'],
  [172475, 'Tofu, firm'], [174300, 'Soybeans, roasted'], [173177, 'Whey protein isolate (powder)'],
  [171265, 'Milk, whole'], [171267, 'Milk, 2% fat'], [170872, 'Milk, 1% fat'], [170886, 'Curd (yogurt), plain, low fat'], [170894, 'Greek yogurt, plain, nonfat'],
  [170845, 'Mozzarella cheese'], [170899, 'Cheddar cheese'],
  [172421, 'Lentils, cooked (plain dal)'], [173757, 'Chickpeas (chana), cooked'], [175194, 'Kidney beans (rajma), cooked'], [174257, 'Mung beans (moong), cooked'],
  [169957, 'Mung bean sprouts'], [170420, 'Green peas, cooked'],
  [173806, 'Peanuts, roasted'], [172470, 'Peanut butter'], [170158, 'Almonds, roasted'], [170162, 'Cashews'],
  [173944, 'Banana'], [171688, 'Apple'], [169097, 'Orange'], [169910, 'Mango'], [174683, 'Grapes'], [169926, 'Papaya'], [167765, 'Watermelon'], [168191, 'Dates'],
  [168462, 'Spinach, raw'], [168463, 'Spinach, cooked'], [170379, 'Broccoli'], [170457, 'Tomato'], [170000, 'Onion'], [168409, 'Cucumber'], [170393, 'Carrot'],
  [170397, 'Cauliflower, cooked'], [169261, 'Okra (bhindi), cooked'], [169999, 'Sweet corn, cooked'],
  [173412, 'Ghee'], [173410, 'Butter'], [171413, 'Olive oil'], [171412, 'Coconut oil'], [171017, 'Sunflower oil'], [171410, 'Groundnut oil'],
  [169640, 'Honey'], [169655, 'Sugar'], [171890, 'Coffee, black'], [173227, 'Tea, black (no milk)'],
];
// left out: foods for babies, restaurant and fast-food dishes, and brand-name products (packaged foods come later, by barcode)

const cats = Object.fromEntries(csv('food_category.csv').map((c) => [c.id, c.description]));
const skipCat = new Set(Object.entries(cats).filter(([, d]) => /baby|fast food|restaurant/i.test(d)).map(([id]) => id));
const units = Object.fromEntries(csv('measure_unit.csv').map((u) => [u.id, u.name]));
const NUT = { 1008: 'kcal', 1003: 'p', 1005: 'c', 1004: 'f', 1079: 'fib' };
const val = {};
for (const r of csv('food_nutrient.csv')) {
  const k = NUT[r.nutrient_id]; if (!k) continue;
  (val[r.fdc_id] = val[r.fdc_id] || {})[k] = +r.amount;
}
const portions = {};
for (const r of csv('food_portion.csv')) {
  const g = +r.gram_weight; if (!(g > 0)) continue;
  const unit = units[r.measure_unit_id] && units[r.measure_unit_id] !== 'undetermined' ? units[r.measure_unit_id] : '';
  let label = [r.amount && +r.amount !== 0 ? String(+r.amount) : '1', unit, r.modifier || r.portion_description || ''].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  if (label.length > 40) label = label.slice(0, 40).replace(/[\s,(]+\S*$/, '');
  (portions[r.fdc_id] = portions[r.fdc_id] || []).push([label, Math.round(g * 10) / 10]);
}
const r1 = (v) => (v == null || isNaN(v) ? 0 : Math.round(v * 10) / 10);
const foods = {};
let skipped = 0;
for (const f of csv('food.csv')) {
  const v = val[f.fdc_id];
  if (!v || v.kcal == null) { skipped++; continue; }
  if (skipCat.has(f.food_category_id) || /[A-Z]{4,}/.test(f.description.replace(/USDA|NFS|USDA's/g, ''))) { skipped++; continue; } // brand names are in capitals
  foods[f.fdc_id] = [f.description.replace(/ \(Includes foods for USDA's Food Distribution Program\)/, ''), Math.round(v.kcal), r1(v.p), r1(v.c), r1(v.f), r1(v.fib), (portions[f.fdc_id] || []).slice(0, 4)];
}
for (const [id] of COMMON) if (!foods[id]) throw new Error('common food missing: ' + id);
const out = { v: 1, source: 'USDA FoodData Central, SR Legacy (2018), public domain', common: COMMON, foods };
const text = JSON.stringify(out);
fs.writeFileSync(path.join(root, 'foods.json'), text);
console.log(`foods.json: ${Object.keys(foods).length} foods (${skipped} left out), ${COMMON.length} common, ${(text.length / 1024).toFixed(0)} KB`);
