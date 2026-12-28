// node tools/validate.mjs [p1|p2|p3] [--partial]   --partial: บทที่ยังไม่มีไฟล์เป็นแค่คำเตือน
import { readFileSync, existsSync } from 'node:fs';
import { instantiate, chaptersOf, valuesOf } from '../assets/engine.js';
const root = new URL('../content/', import.meta.url);
const only = process.argv.slice(2).find(a => !a.startsWith('--')), partial = process.argv.includes('--partial');
const bp = JSON.parse(readFileSync(new URL('blueprint.json', root)));
let errors = 0;
const err = m => { errors++; console.log('ERROR', m); }, warn = m => console.log('warn ', m);
const load = f => { const u = new URL(f, root); if (!existsSync(u)) { (partial ? warn : err)(`ไม่มี ${f}`); return null; } try { return JSON.parse(readFileSync(u)); } catch (e) { err(`${f}: ${e.message}`); return null; } };
// ทุกชุดตัวแปร ถ้าเกิน 20,000 ชุดให้สุ่ม 5,000
function* combos(q) {
  if (!q.vars) { yield undefined; return; }
  const ks = Object.keys(q.vars), vs = ks.map(k => valuesOf(q.vars[k])), size = vs.reduce((n, v) => n * v.length, 1);
  for (let i = 0; i < Math.min(size, size > 20000 ? 5000 : size); i++) {
    let r = size > 20000 ? Math.floor(Math.random() * size) : i;
    yield Object.fromEntries(ks.map((k, j) => { const x = vs[j][r % vs[j].length]; r = Math.floor(r / vs[j].length); return [k, x]; }));
  }
}
const numeric = s => { const m = s.trim().match(/^([−-]?[\d,]+(?:\.\d+)?)\s*[^\d]*$/); return m ? +m[1].replace('−', '-').replace(/,/g, '') : NaN; };
const ids = new Set(), stems = new Map();
for (const p of bp.papers) {
  const cs = chaptersOf(p);
  if (cs.reduce((n, c) => n + c.quota, 0) !== p.total) err(`${p.id}: โควตารวมไม่เท่า ${p.total}`);
  if (only && p.id !== only) continue;
  for (const c of cs) {
    const l = load(`${p.id}/lessons/${c.id}.json`);
    if (l) {
      if (l.chapter !== c.id) err(`${c.id}: lesson.chapter ผิด`);
      for (const k of ['summary', 'minutes']) if (!l[k]) err(`${c.id}: lesson ขาด ${k}`);
      for (const [k, fs] of Object.entries({ sections: ['h', 'md'], formulas: ['name', 'expr', 'note', 'example'], glossary: ['term', 'def'], refs: ['title', 'url', 'asOf'] })) {
        if (!Array.isArray(l[k])) { err(`${c.id}: lesson.${k} ต้องเป็น array`); continue; }
        l[k].forEach((x, i) => fs.forEach(f => typeof x[f] === 'string' && x[f] || err(`${c.id}: ${k}[${i}].${f} ว่าง`)));
      }
      if (!Array.isArray(l.traps)) err(`${c.id}: lesson.traps ต้องเป็น array`);
    }
    const qs = load(`${p.id}/questions/${c.id}.json`);
    if (!qs) continue;
    if (!Array.isArray(qs)) { err(`${c.id}: questions ต้องเป็น array`); continue; }
    const need = Math.max(c.quota * p.bankMultiple, c.los), los = new Set(), d = { 1: 0, 2: 0, 3: 0 }; let longest = 0, neg = 0;
    if (qs.length < need) err(`${c.id}: มี ${qs.length} ข้อ ต้องการ ${need}`);
    for (const q of qs) {
      const t = q.id || `${c.id}-?`;
      if (!new RegExp(`^${c.id}-\\d{3}$`).test(q.id)) err(`${t}: id ผิดรูปแบบ`);
      if (ids.has(q.id)) err(`${t}: id ซ้ำ`); ids.add(q.id);
      if (![1, 2, 3].includes(q.difficulty)) err(`${t}: difficulty ผิด`); else d[q.difficulty]++;
      if (!['concept', 'calc', 'scenario'].includes(q.type)) err(`${t}: type ผิด`);
      if (!Array.isArray(q.los) || !q.los.length || q.los.some(n => !Number.isInteger(n) || n < 1 || n > c.los)) err(`${t}: los ต้องเป็น array เลขข้อ 1-${c.los}`); else q.los.forEach(n => los.add(n));
      if (!q.topic || !q.stem) err(`${t}: ขาด topic/stem`);
      if (q.choices?.length !== 4 || q.why?.length !== 4) { err(`${t}: choices/why ต้องมี 4`); continue; }
      if (q.why.some(w => !w || w.length < 12)) err(`${t}: why สั้นเกินไป`);
      if (stems.has(q.stem)) err(`${t}: โจทย์ซ้ำกับ ${stems.get(q.stem)}`); stems.set(q.stem, t);
      if (/ถูกทุกข้อ|ผิดทุกข้อ|ไม่มีข้อใดถูก|ข้อ(\s[กขคง]|[กขค])(\s|$)|ถูกทั้งข้อ/.test(q.choices.join('|'))) err(`${t}: ตัวเลือกอ้างตำแหน่ง`);
      if (/\*\*ไม่/.test(q.stem)) neg++;
      if (/\^/.test(Object.values(q.calc || {}).join())) err(`${t}: calc ใช้ ^ ไม่ได้ ให้ใช้ **`);
      try {
        let near = false, lossy = false;
        for (const v of combos(q)) {
          const x = instantiate(q, undefined, v), a = x.choices.map(numeric);
          if (x.rounded?.length && !lossy) { lossy = true; warn(`${t}: โจทย์แสดง ${x.rounded.join(', ')} แบบปัดเศษ คนที่คิดตามโจทย์อาจได้ไม่ตรงเฉลย ${JSON.stringify(v)}`); }
          if (q.vars && !near && a.slice(1).some(b => Math.abs(a[0] - b) / Math.max(Math.abs(a[0]), Math.abs(b)) < .01)) { near = true; warn(`${t}: ตัวลวงใกล้คำตอบไม่ถึง 1% เมื่อ ${JSON.stringify(v)}`); }
          if (new Set(x.choices.map(s => s.trim())).size < 4) { err(`${t}: ตัวเลือกซ้ำ ${JSON.stringify(x.choices)}`); break; }
          if (/NaN|Infinity|undefined|\{\{/.test(JSON.stringify([x.stem, x.choices, x.why]))) { err(`${t}: template ไม่สมบูรณ์`); break; }
        }
      } catch (e) { err(`${t}: ${e.message}`); }
      const L = q.choices.map(s => s.length); if (!q.vars && L[0] > Math.max(...L.slice(1))) longest++;
    }
    const gap = Array.from({ length: c.los }, (_, i) => i + 1).filter(i => !los.has(i)); if (gap.length) err(`${c.id}: ยังไม่มีข้อสอบสำหรับ LOS ${gap.join(', ')}`);
    const n = qs.length || 1;
    [[1, .3], [2, .5], [3, .2]].forEach(([k, m]) => Math.abs(d[k] / n - m) > .1 && warn(`${c.id}: ความยาก ${k} = ${(d[k] / n * 100).toFixed(0)}% (เป้า ${m * 100}%)`));
    if (longest / n > .4) warn(`${c.id}: คำตอบถูกยาวสุด ${(longest / n * 100).toFixed(0)}% ของข้อ (ไม่ควรเกิน 40%)`);
    if (neg / n > .15) warn(`${c.id}: โจทย์เชิงลบ ${(neg / n * 100).toFixed(0)}%`);
    console.log(`${c.id}: ${qs.length}/${need} ข้อ, template ${qs.filter(q => q.vars).length}, unverified ${qs.filter(q => q.unverified).length}`);
  }
}
console.log(errors ? `ไม่ผ่าน: ${errors} error` : 'ผ่าน'); process.exit(errors ? 1 : 0);
