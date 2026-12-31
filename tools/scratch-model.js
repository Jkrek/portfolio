/*
 * Teaches the scratch detector on the home page what clean metal looks like,
 * then measures it on panels it has not seen.
 *
 *   node tools/scratch-model.js      writes img/work/scratch-model.json
 *
 * The limit is the 99.5th percentile of the oddest patch on 400 clean panels,
 * so about one clean panel in 200 is flagged by mistake.
 */
const fs = require('fs');
const path = require('path');
const { random, metal, describe, score, scratch } = require('../previews.js');

let clean = [];
for (let s = 1; s <= 12; s++) clean = clean.concat(describe(metal(s * 7919)));
const dims = clean[0].map((_, j) => j);
const mean = (v) => v.reduce((t, x) => t + x, 0) / v.length;
const mu = dims.map((j) => mean(clean.map((f) => f[j])));
const sd = dims.map((j) => Math.sqrt(mean(clean.map((f) => (f[j] - mu[j]) ** 2))));
const all = clean.map((f) => f.map((v, j) => (v - mu[j]) / sd[j]));

// Keep patches that are far from the ones already kept, so rare but normal
// textures are remembered too (PatchCore's coreset idea).
const pick = random(5);
const pool = all.filter(() => pick() < 0.25);
const far = (a, b) => a.reduce((t, v, j) => t + (v - b[j]) ** 2, 0);
const bank = [pool[0]];
const gap = pool.map((f) => far(f, bank[0]));
while (bank.length < 420) {
  const i = gap.indexOf(Math.max(...gap));
  bank.push(pool[i]);
  pool.forEach((f, k) => { gap[k] = Math.min(gap[k], far(f, pool[i])); });
}
const round = (v) => Math.round(v * 1000) / 1000;
const model = { mu: mu.map(round), sd: sd.map(round), bank: bank.map((f) => f.map((v) => Math.round(v * 100) / 100)), limit: 1 };
const tops = [];
for (let s = 1; s <= 400; s++) tops.push(score(model, metal(s * 104729)).top);
tops.sort((a, b) => a - b);
model.limit = round(tops[Math.floor(tops.length * 0.995)]);
fs.writeFileSync(path.join(__dirname, '../img/work/scratch-model.json'), JSON.stringify(model));

let wrong = 0;
for (let s = 1; s <= 1000; s++) wrong += score(model, metal(s * 611953 % 2147483646 + 1)).top >= model.limit;
console.log(`limit ${model.limit}, ${(wrong / 10).toFixed(1)}% of 1,000 new clean panels flagged by mistake`);
for (const depth of [3, 5, 8, 12, 16, 20, 25, 30, 40]) {
  const caught = [[33, 33], [46, 0]].map(([dx, dy]) => {
    let hit = 0;
    for (let s = 1; s <= 200; s++) {
      const a = metal(s * 7001 + 5);
      scratch(a, 60 + (s * 37) % 200, 20 + (s * 13) % 80, 60 + (s * 37) % 200 + dx, 20 + (s * 13) % 80 + dy, depth);
      hit += score(model, a).top >= model.limit;
    }
    return Math.round(hit / 2);
  });
  console.log(`depth ${depth}: caught ${caught[0]}% across the grain, ${caught[1]}% along it`);
}
