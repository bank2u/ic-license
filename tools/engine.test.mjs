import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { chaptersOf, buildMock, buildPractice, grade, instantiate } from '../assets/engine.js';
const bp = JSON.parse(readFileSync(new URL('../content/blueprint.json', import.meta.url)));
const fake = p => chaptersOf(p).flatMap(c => Array.from({ length: c.quota * 4 }, (_, i) => ({ id: `${c.id}-${String(i + 1).padStart(3, '0')}`, topic: 't', difficulty: [1, 2, 2, 3, 2, 1, 2, 1, 3, 2][i % 10], stem: 's', choices: ['R', 'a', 'b', 'c'], why: ['R', 'a', 'b', 'c'] })));
for (const p of bp.papers) test(`${p.id}: ชุดจำลองตรงโควตาและสัดส่วนความยาก`, () => {
  const bank = fake(p);
  for (let k = 0; k < 40; k++) {
    const m = buildMock(p, bank, bp.difficultyMix); assert.equal(m.length, p.total); assert.equal(new Set(m.map(q => q.id)).size, p.total);
    for (const c of chaptersOf(p)) assert.equal(m.filter(q => q.chapter === c.id).length, c.quota);
    assert.ok(Math.abs(m.filter(q => q.difficulty === 3).length - p.total * .2) <= Math.max(2, p.total * .05));
    assert.ok(m.every(q => q.choices[q.answer] === 'R' && q.why[q.answer] === 'R'));
  }
});
test('ข้อที่เคยเจอถูกเลี่ยงเมื่อมีข้อใหม่พอ', () => { const p = bp.papers[2], b = fake(p), seen = Object.fromEntries(b.slice(0, 20).map(q => [q.id, 1])); assert.ok(buildPractice(b, { chapters: ['p3c01'], count: 20 }, seen).every(q => !seen[q.id])); });
test('P1 ตกเมื่อหมวด 2 ได้ 13 แม้คะแนนรวมถึง', () => {
  const p = bp.papers[0], m = buildMock(p, fake(p), bp.difficultyMix), s2 = p.sections[1].chapters.map(c => c.id);
  const run = n => { let k = 0; const a = {}; m.forEach((q, i) => { a[i] = s2.includes(q.chapter) && k++ >= n ? (q.answer + 1) % 4 : q.answer; }); return grade(p, m, a); };
  assert.equal(run(13).passed, false); assert.equal(run(13).score, 93); assert.equal(run(14).passed, true);
});
test('template คำนวณและจัดรูปตัวเลข', () => { const q = instantiate({ id: 'x', vars: { a: { values: [1000] } }, calc: { r: 'a*1.055' }, stem: '{{a}}', choices: ['{{r|2}}'], why: ['{{r}}'] }); assert.deepEqual([q.stem, q.choices[0], q.why[0]], ['1,000', '1,055.00', '1,055']); });
