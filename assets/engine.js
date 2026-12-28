// ใช้ร่วมกันทั้งในเว็บและ tools/ : แปลง template, จัดชุดข้อสอบ, ตรวจคะแนน
export const chaptersOf = p => p.sections.flatMap(s => s.chapters.map(c => ({ ...c, section: s.id })));

export function shuffle(a, rnd = Math.random) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const valuesOf = v => v.values || Array.from({ length: Math.floor((v.max - v.min) / v.step + 1e-9) + 1 }, (_, i) => +(v.min + i * v.step).toFixed(8));
const drawVars = (vars, rnd) => Object.fromEntries(Object.entries(vars).map(([k, v]) => { const xs = valuesOf(v); return [k, xs[Math.floor(rnd() * xs.length)]]; }));

export function instantiate(q, rnd = Math.random, fixed) {
  let scope = {}; const rounded = [];
  if (q.vars) {
    scope = fixed ? { ...fixed } : drawVars(q.vars, rnd);
    for (const [k, e] of Object.entries(q.calc || {})) scope[k] = new Function(...Object.keys(scope), `return (${e})`)(...Object.values(scope));
  }
  const fill = s => String(s).replace(/\{\{\s*(\w+)\s*(?:\|\s*(\d+))?\s*\}\}/g, (_, k, d) => {
    const v = scope[k];
    if (v === undefined || (typeof v === 'number' && !Number.isFinite(v))) throw new Error(`${q.id}: ค่า ${k} ใช้ไม่ได้`);
    if (typeof v !== 'number') return v;
    const r = +v.toFixed(d ?? 4) || 0; if (s === q.stem && Math.abs(r - v) > 1e-9) rounded.push(k);
    return r.toLocaleString('en-US', d === undefined ? { maximumFractionDigits: 4 } : { minimumFractionDigits: +d, maximumFractionDigits: +d }).replace('-', '−');
  });
  return { ...q, stem: fill(q.stem), choices: q.choices.map(fill), why: q.why.map(fill), ...(fixed && { rounded }) };
}

export function present(q, rnd = Math.random) {
  const x = instantiate(q, rnd), order = shuffle([0, 1, 2, 3], rnd);
  return { id: q.id, chapter: q.id.split('-')[0], topic: q.topic, difficulty: q.difficulty, unverified: !!q.unverified,
    stem: x.stem, choices: order.map(i => x.choices[i]), why: order.map(i => x.why[i]), answer: order.indexOf(0) };
}

// seen: {questionId: ลำดับรอบล่าสุดที่เจอ} ข้อที่ไม่เคยเจอหรือเจอนานแล้วมาก่อน
const byFreshness = (qs, seen, rnd) => shuffle(qs, rnd).sort((a, b) => (seen[a.id] || 0) - (seen[b.id] || 0));

export function buildMock(paper, bank, mix, seen = {}, rnd = Math.random) {
  // กระจายระดับความยากระดับทั้งฉบับ เพื่อไม่ให้การปัดเศษรายบททำให้สัดส่วนเพี้ยน
  const want = { 1: Math.round(paper.total * mix[1]), 3: Math.round(paper.total * mix[3]) };
  want[2] = paper.total - want[1] - want[3];
  const picked = [];
  for (const c of shuffle(chaptersOf(paper), rnd)) {
    const pool = byFreshness(bank.filter(q => q.id.startsWith(c.id + '-')), seen, rnd);
    for (let n = 0; n < c.quota && pool.length; n++) {
      const levels = [1, 2, 3].filter(d => pool.some(q => q.difficulty === d));
      const total = levels.reduce((s, d) => s + Math.max(0, want[d]), 0);
      let d = levels[0];
      if (total > 0) { let r = rnd() * total; for (const l of levels) { r -= Math.max(0, want[l]); if (want[l] > 0) d = l; if (r < 0) break; } }
      const i = pool.findIndex(q => q.difficulty === d);
      picked.push(pool.splice(i, 1)[0]); want[d]--;
    }
  }
  return shuffle(picked, rnd).map(q => present(q, rnd));
}

export function buildPractice(bank, { chapters, count, difficulty, ids }, seen = {}, rnd = Math.random) {
  const pool = bank.filter(q => (!chapters || chapters.includes(q.id.split('-')[0])) && (!difficulty || q.difficulty === difficulty) && (!ids || ids.includes(q.id)));
  return shuffle(byFreshness(pool, seen, rnd).slice(0, count), rnd).map(q => present(q, rnd));
}

export function grade(paper, items, answers) {
  const chapters = {};
  let score = 0;
  items.forEach((q, i) => { const c = chapters[q.chapter] ||= { right: 0, total: 0 }; c.total++; if (answers[i] === q.answer) { c.right++; score++; } });
  const sections = paper.sections.map(s => {
    const cs = s.chapters.map(c => chapters[c.id]).filter(Boolean);
    const right = cs.reduce((n, c) => n + c.right, 0), total = cs.reduce((n, c) => n + c.total, 0);
    return { id: s.id, name: s.name, right, total, pass: s.pass ?? null, ok: s.pass == null || right >= s.pass };
  });
  return { score, total: items.length, chapters, sections, passed: score >= paper.pass && sections.every(s => s.ok) };
}
