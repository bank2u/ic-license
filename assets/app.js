import { chaptersOf, buildMock, buildPractice, grade, shuffle } from './engine.js';
const $ = (s, r = document) => r.querySelector(s), main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const pct = (a, b) => b ? Math.round(a / b * 100) : 0, LET = ['ก', 'ข', 'ค', 'ง'], DIFF = { 1: 'ง่าย', 2: 'ปานกลาง', 3: 'ยาก' };

const KEY = 'ic-prep-v1';
const fresh = () => ({ paper: 'p1', examDate: '', round: 0, seen: {}, wrong: {}, read: {}, stats: {}, attempts: [], run: null });
let S; try { S = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { S = fresh(); }
let saveFailed = false;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); saveFailed = false; } catch { saveFailed = true; } };

let bp; const data = {};
const paper = (id = S.paper) => bp.papers.find(p => p.id === id);
const chapter = id => chaptersOf(paper(id.slice(0, 2))).find(c => c.id === id);
async function load(id) { return data[id] ||= await fetch(`data/${id}.json`, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }); }

function md(t) {
  const out = []; let list = [], rows = [];
  const flush = () => {
    if (list.length) out.push(`<ul>${list.map(x => `<li>${inline(x)}</li>`).join('')}</ul>`);
    if (rows.length) { const c = r => r.replace(/^\||\|$/g, '').split('|').map(x => x.trim()); const [h, ...b] = rows.filter(r => !/^\|?[\s:|-]+\|?$/.test(r)).map(c);
      out.push(`<div class="scroll"><table><thead><tr>${h.map(x => `<th>${inline(x)}</th>`).join('')}</tr></thead><tbody>${b.map(r => `<tr>${r.map(x => `<td>${inline(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); }
    list = []; rows = [];
  };
  for (const raw of String(t).split('\n')) {
    const l = raw.trim(); let m;
    if (l.startsWith('|')) { if (list.length) flush(); rows.push(l); }
    else if ((m = l.match(/^(?:[-*]|\d+[.)])\s+(.*)/))) { if (rows.length) flush(); list.push(/^\d/.test(l) ? l : m[1]); }
    else { flush(); if ((m = l.match(/^#+\s+(.*)/))) out.push(`<h3>${inline(m[1])}</h3>`); else if (l) out.push(`<p>${inline(l)}</p>`); }
  }
  flush(); return out.join('');
}

function header(active) {
  const run = active === 'run';
  $('#top').innerHTML = `<div class="bar"><a class="logo" href="#/">เตรียมสอบ IC License</a>${run ? '' : `
    <div class="seg" role="group" aria-label="เลือกวิชา">${bp.papers.map(p => `<button data-paper="${p.id}" aria-pressed="${p.id === S.paper}">${p.id.toUpperCase()}</button>`).join('')}</div>
    <nav aria-label="เมนูหลัก">${[['', 'หน้าแรก'], ['learn', 'บทเรียน'], ['practice', 'ฝึกตามบท'], ['mock', 'จำลองสอบ'], ['stats', 'ผลและทบทวน'], ['ref', 'สูตรและคำศัพท์']].map(([k, n]) => `<a href="#/${k}" ${k === active ? 'aria-current="page"' : ''}>${n}</a>`).join('')}</nav>`}</div>`;
}
const meter = (r, t) => t ? `<span class="meter ${pct(r, t) < 70 ? 'bad' : ''}" aria-hidden="true"><i style="width:${pct(r, t)}%"></i></span><span class="num">${pct(r, t)}%</span>` : '<span class="muted small">ยังไม่ได้ทำ</span>';
const weak = p => chaptersOf(p).map(c => ({ ...c, s: S.stats[c.id] })).filter(c => c.s?.total >= 5 && c.s.right / c.s.total < .7).sort((a, b) => a.s.right / a.s.total - b.s.right / b.s.total);
const wrongIds = p => Object.keys(S.wrong).filter(id => id.startsWith(p.id));
const shortfall = (p, d) => chaptersOf(p).filter(c => d.questions.filter(q => q.id.startsWith(c.id + '-')).length < c.quota);

const pages = {
  async ''() {
    const p = paper(), d = await load(p.id), cs = chaptersOf(p), read = cs.filter(c => S.read[c.id]).length, w = weak(p), wr = wrongIds(p);
    const now = new Date(), days = S.examDate ? Math.round((new Date(S.examDate + 'T00:00') - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5) : null;
    const next = cs.find(c => !S.read[c.id] && d.lessons[c.id]), last = S.attempts.filter(a => a.paper === p.id && a.mode === 'mock').at(-1);
    const todo = S.run ? ['ทำชุดที่ค้างไว้ต่อ', '#/run'] : wr.length >= 10 ? [`ทบทวนข้อที่เคยผิด ${wr.length} ข้อ`, '#/stats'] : next ? [`อ่านบท “${next.name}”`, `#/lesson/${next.id}`] : w[0] ? [`ฝึกบท “${w[0].name}”`, '#/practice'] : ['ทำข้อสอบจำลอง 1 ชุด', '#/mock'];
    main.innerHTML = `<div class="hero"><section class="card"><p class="muted">ทำต่อจากตรงนี้</p><h1>${esc(todo[0])}</h1><p><a class="btn primary" href="${todo[1]}">เริ่มเลย</a></p></section>
      <section class="card"><label for="date" class="muted">วันสอบที่ตั้งใจไว้</label>${days === null ? '' : `<div class="big">${days > 0 ? `อีก ${days} วัน` : days === 0 ? 'สอบวันนี้' : 'ผ่านวันสอบแล้ว'}</div>`}<input id="date" type="date" value="${esc(S.examDate)}"></section></div>
      <h2>${esc(p.name)}</h2><div class="facts"><div><b>${p.total} ข้อ</b>${p.minutes} นาที</div><div><b>${p.pass} ข้อ</b>เกณฑ์ผ่าน${p.sections.filter(s => s.pass).map(() => ' และหมวด 2 ต้องได้ 14/20').join('')}</div><div><b>${read}/${cs.length} บท</b>อ่านแล้ว</div><div><b>${last ? `${last.score}/${last.total}` : '–'}</b>จำลองสอบล่าสุด</div></div>
      <h2>จุดที่ควรเก็บเพิ่ม</h2>${w.length ? `<ul class="list">${w.slice(0, 5).map(c => `<li><a href="#/lesson/${c.id}"><span class="grow">${esc(c.name)}</span>${meter(c.s.right, c.s.total)}</a></li>`).join('')}</ul>` : '<p class="muted">เมื่อทำข้อสอบบทละ 5 ข้อขึ้นไป บทที่ได้ต่ำกว่า 70% จะขึ้นที่นี่</p>'}`;
    $('#date').onchange = e => { S.examDate = e.target.value; save(); route(); };
  },
  async learn() {
    const p = paper(), d = await load(p.id);
    main.innerHTML = `<h1>บทเรียน ${esc(p.name)}</h1>${p.sections.map(s => `<h2>${esc(s.name)}</h2><ul class="list">${s.chapters.map(c => { const l = d.lessons[c.id];
      const body = `<span class="grow">${esc(c.name)}<br><span class="muted small">ออกสอบ ${c.quota} ข้อ${l ? ` · อ่านราว ${l.minutes} นาที` : ''}</span></span>${S.read[c.id] ? '<span class="tag ok">อ่านแล้ว</span>' : ''}`;
      return `<li>${l ? `<a href="#/lesson/${c.id}">${body}</a>` : `<div class="muted">${body}<span class="tag">กำลังจัดทำ</span></div>`}</li>`; }).join('')}</ul>`).join('')}`;
  },
  async lesson(id) {
    const c = chapter(id), d = await load(id.slice(0, 2)), l = d.lessons[id];
    if (!l) { main.innerHTML = '<h1>บทนี้ยังไม่พร้อม</h1><p><a href="#/learn">กลับไปหน้าบทเรียน</a></p>'; return; }
    const cs = chaptersOf(paper(id.slice(0, 2))), nx = cs[cs.findIndex(x => x.id === id) + 1];
    main.innerHTML = `<p><a href="#/learn">บทเรียนทั้งหมด</a></p><article class="prose"><h1>${esc(c.name)}</h1><p>${inline(l.summary)}</p>
      ${l.sections.map(s => `<h2>${esc(s.h)}</h2>${md(s.md)}`).join('')}
      ${l.formulas.length ? `<h2>สูตร</h2><div class="stack">${l.formulas.map(formula).join('')}</div>` : ''}
      ${l.traps.length ? `<h2>จุดที่มักหลอก</h2><ul>${l.traps.map(t => `<li>${inline(t)}</li>`).join('')}</ul>` : ''}
      ${l.glossary.length ? `<h2>คำศัพท์</h2><div class="scroll"><table><tbody>${l.glossary.map(g => `<tr><th>${esc(g.term)}</th><td>${inline(g.def)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <h2>แหล่งอ้างอิง</h2><ul class="small">${l.refs.map(r => `<li>${/^https:\/\//.test(r.url) ? `<a href="${esc(r.url)}" rel="noopener" target="_blank">${esc(r.title)}</a>` : esc(r.title)} <span class="muted">(ข้อมูล ณ ${esc(r.asOf === 'unknown' ? 'ไม่ระบุ' : r.asOf)})</span></li>`).join('')}</ul></article>
      <div class="row" style="margin-top:24px"><button class="primary" id="quiz">ทำแบบทดสอบท้ายบท 10 ข้อ</button><button id="read">${S.read[id] ? 'ยกเลิกว่าอ่านแล้ว' : 'ทำเครื่องหมายว่าอ่านแล้ว'}</button>${nx && d.lessons[nx.id] ? `<a class="btn" href="#/lesson/${nx.id}">บทถัดไป</a>` : ''}</div>`;
    $('#quiz').onclick = () => startPractice(id.slice(0, 2), { chapters: [id], count: 10 });
    $('#read').onclick = () => { S.read[id] ? delete S.read[id] : S.read[id] = 1; save(); route(); };
  },
  async practice() {
    const p = paper(), d = await load(p.id), n = id => d.questions.filter(q => q.id.startsWith(id + '-')).length;
    main.innerHTML = `<h1>ฝึกตามบท ${p.id.toUpperCase()}</h1><p class="muted">เฉลยพร้อมเหตุผลทันทีหลังตอบ ไม่จับเวลา ข้อที่ยังไม่เคยเจอจะมาก่อน</p><form id="f">
      <div class="row card"><label>จำนวนข้อ <select name="count">${[10, 20, 30, 50].map(x => `<option>${x}</option>`).join('')}</select></label><label>ความยาก <select name="difficulty"><option value="0">คละ</option>${[1, 2, 3].map(x => `<option value="${x}">${DIFF[x]}</option>`).join('')}</select></label><button class="primary">เริ่มฝึก</button><span id="msg" role="status"></span></div>
      <div class="row" style="margin-top:16px"><button type="button" id="all">เลือกทั้งหมด</button><button type="button" id="none">ล้างที่เลือก</button></div>
      ${p.sections.map(s => `<h2>${esc(s.name)}</h2><ul class="list">${s.chapters.map(c => { const k = n(c.id), st = S.stats[c.id]; return `<li><label><input type="checkbox" name="c" value="${c.id}" ${k ? '' : 'disabled'}><span class="grow">${esc(c.name)}<br><span class="muted small">${k ? `คลัง ${k} ข้อ` : 'กำลังจัดทำ'}</span></span>${meter(st?.right, st?.total)}</label></li>`; }).join('')}</ul>`).join('')}</form>`;
    const boxes = [...main.querySelectorAll('[name=c]:not(:disabled)')];
    $('#all').onclick = () => boxes.forEach(b => b.checked = true); $('#none').onclick = () => boxes.forEach(b => b.checked = false);
    $('#f').onsubmit = e => { e.preventDefault(); const f = new FormData(e.target), chapters = f.getAll('c'); if (!chapters.length) { $('#msg').textContent = 'เลือกอย่างน้อย 1 บทก่อน'; return; } startPractice(p.id, { chapters, count: +f.get('count'), difficulty: +f.get('difficulty') }); };
  },
  async mock() {
    const p = paper(), d = await load(p.id), miss = shortfall(p, d), m = bp.difficultyMix;
    main.innerHTML = `<h1>จำลองสอบ ${esc(p.name)}</h1><div class="facts"><div><b>${p.total} ข้อ</b>สุ่มใหม่ทุกชุด</div><div><b>${p.minutes} นาที</b>หมดเวลาแล้วส่งอัตโนมัติ</div><div><b>${p.pass}/${p.total}</b>เกณฑ์ผ่านรวม</div>${p.sections.filter(s => s.pass).map(s => `<div><b>${s.pass}/${s.chapters.reduce((n, c) => n + c.quota, 0)}</b>ต้องผ่านหมวดกฎระเบียบด้วย</div>`).join('')}</div>
      <p class="prose">จำนวนข้อแต่ละบทตรงตามคู่มือการทดสอบ ระดับความยากตั้งไว้ที่ ง่าย ${m[1] * 100}% ปานกลาง ${m[2] * 100}% ยาก ${m[3] * 100}% ซึ่งเป็นค่าประมาณของเรา เพราะไม่มีการประกาศสัดส่วนจริง ดูเฉลยได้หลังส่งเท่านั้น</p>
      ${miss.length ? `<p class="note">คลังข้อสอบยังไม่ครบ ${miss.length} บท จึงยังเริ่มจำลองสอบวิชานี้ไม่ได้</p>` : ''}${S.run ? `<p class="note">มีชุดที่ทำค้างอยู่ <a href="#/run">ทำต่อ</a> หากเริ่มชุดใหม่ ชุดเดิมจะถูกทิ้ง</p>` : ''}<button class="primary" id="go" ${miss.length ? 'disabled' : ''}>เริ่มสอบ</button>`;
    $('#go').onclick = () => begin({ mode: 'mock', paper: p.id, items: buildMock(p, d.questions, m, S.seen), endAt: Date.now() + p.minutes * 6e4 });
  },
  async run() { if (!S.run) { location.hash = '#/'; return; } runView(); },
  async result(i) {
    const a = S.attempts.find(x => x.id === +i); if (!a) { main.innerHTML = '<h1>ไม่พบผลสอบนี้</h1><p><a href="#/stats">ดูผลทั้งหมด</a></p>'; return; }
    const p = paper(a.paper), g = a.grade;
    main.innerHTML = `${a.mode === 'mock' ? `<div class="verdict ${g.passed ? 'ok' : 'bad'}"><p>${g.passed ? 'ผ่านเกณฑ์' : 'ยังไม่ผ่านเกณฑ์'}</p><div class="big">${g.score}/${g.total}</div><p>${g.passed ? 'ผ่านครบทุกเงื่อนไข' : [g.score < p.pass ? `คะแนนรวมขาดอีก ${p.pass - g.score} ข้อ` : '', ...g.sections.filter(s => !s.ok).map(s => `หมวดกฎระเบียบขาดอีก ${s.pass - s.right} ข้อ`)].filter(Boolean).join(' และ ')} · ใช้เวลา ${Math.round(a.used / 6e4)} นาที</p></div>` : `<h1>ฝึกได้ ${g.score}/${g.total} ข้อ</h1>`}
      <h2>คะแนนรายบท</h2><ul class="list">${Object.entries(g.chapters).sort().map(([id, c]) => `<li><a href="#/lesson/${id}"><span class="grow">${esc(chapter(id).name)}</span><span class="muted small">${c.right}/${c.total}</span>${meter(c.right, c.total)}</a></li>`).join('')}</ul>
      <h2>เฉลย</h2>${a.items ? `<div class="row"><div class="seg" role="group" aria-label="กรองเฉลย"><button data-show="wrong" aria-pressed="true">เฉพาะที่ผิด</button><button data-show="all" aria-pressed="false">ทุกข้อ</button></div></div><div id="rev" class="stack" style="margin-top:16px"></div>` : '<p class="muted">เก็บเฉลยรายข้อไว้เฉพาะ 3 ชุดล่าสุด</p>'}`;
    if (!a.items) return;
    const show = all => { const xs = a.items.map((q, k) => [q, k]).filter(([q, k]) => all || a.answers[k] !== q.answer); $('#rev').innerHTML = xs.map(([q, k]) => `<section class="card">${stem(q, k)}${choices(q, a.answers[k], true)}</section>`).join('') || '<p>ไม่มีข้อที่ผิด</p>'; };
    show(false); main.querySelectorAll('[data-show]').forEach(b => b.onclick = () => { main.querySelectorAll('[data-show]').forEach(x => x.setAttribute('aria-pressed', x === b)); show(b.dataset.show === 'all'); });
  },
  async stats() {
    const p = paper(), at = S.attempts.filter(a => a.paper === p.id).reverse(), wr = wrongIds(p);
    main.innerHTML = `<h1>ผลและทบทวน ${p.id.toUpperCase()}</h1><div class="card row between"><div><b>ข้อที่เคยผิด ${wr.length} ข้อ</b><br><span class="muted small">ตอบถูกติดกัน 2 ครั้งแล้วจะหลุดจากรายการ</span></div><button class="primary" id="rw" ${wr.length ? '' : 'disabled'}>ทบทวนข้อที่ผิด</button></div>
      <h2>ประวัติ</h2>${at.length ? `<ul class="list">${at.map(a => `<li><a href="#/result/${a.id}"><span class="grow">${a.mode === 'mock' ? 'จำลองสอบ' : 'ฝึก'}<br><span class="muted small">${new Date(a.id).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}</span></span>${a.mode === 'mock' ? `<span class="tag ${a.grade.passed ? 'ok' : 'bad'}">${a.grade.passed ? 'ผ่าน' : 'ไม่ผ่าน'}</span>` : ''}<span class="num">${a.score}/${a.total}</span></a></li>`).join('')}</ul>` : '<p class="muted">ยังไม่มีผล เริ่มจากฝึกตามบทหรือจำลองสอบได้เลย</p>'}
      <h2>ความแม่นรายบท</h2><ul class="list">${chaptersOf(p).map(c => `<li><a href="#/lesson/${c.id}"><span class="grow">${esc(c.name)}</span>${meter(S.stats[c.id]?.right, S.stats[c.id]?.total)}</a></li>`).join('')}</ul>
      <h2>ย้ายเครื่อง</h2><div class="row"><button id="ex">ส่งออกความคืบหน้า</button><button id="im">นำเข้า</button><input type="file" id="fi" accept=".json" hidden><button id="rs">ล้างข้อมูลทั้งหมด</button><span id="msg" role="status"></span></div>`;
    $('#rw').onclick = () => startPractice(p.id, { ids: wr, count: 20 });
    $('#ex').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = 'ic-progress.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e3); };
    $('#im').onclick = () => $('#fi').click();
    $('#fi').onchange = async e => { try { const x = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(x.attempts) || typeof x.stats !== 'object' || !bp.papers.some(q => q.id === x.paper)) throw 0; S = { ...fresh(), ...x }; save(); route(); } catch { $('#msg').textContent = 'ไฟล์นี้ใช้ไม่ได้ ให้เลือกไฟล์ที่ส่งออกจากเว็บนี้'; } };
    $('#rs').onclick = () => ask('ล้างความคืบหน้า ผลสอบ และข้อที่เคยผิดของทุกวิชา ย้อนกลับไม่ได้', 'ล้างข้อมูล', () => { S = fresh(); save(); route(); });
  },
  async ref() {
    const p = paper(), d = await load(p.id), ls = chaptersOf(p).filter(c => d.lessons[c.id]), g = ls.flatMap(c => d.lessons[c.id].glossary);
    main.innerHTML = `<h1>สูตรและคำศัพท์ ${p.id.toUpperCase()}</h1><h2>แฟลชการ์ดคำศัพท์</h2>${g.length ? '<div class="prose stack"><button class="flash" id="fc"></button><div class="row"><button id="nx">ใบถัดไป</button><span class="muted" id="fn"></span></div></div>' : '<p class="muted">กำลังจัดทำ</p>'}
      <h2>ค้นหา</h2><input id="q" type="search" placeholder="เช่น beta, YTM, NAV" aria-label="ค้นหาสูตรและคำศัพท์" style="width:100%;max-width:420px"><div id="res"></div>`;
    if (g.length) { const deck = shuffle(g); let i = 0, back = false; const draw = () => { const x = deck[i]; $('#fc').innerHTML = back ? `<span>${inline(x.def)}</span>` : `<strong>${esc(x.term)}</strong><span class="muted small">แตะเพื่อดูความหมาย</span>`; $('#fn').textContent = `${i + 1}/${deck.length}`; }; draw(); $('#fc').onclick = () => { back = !back; draw(); }; $('#nx').onclick = () => { i = (i + 1) % deck.length; back = false; draw(); }; }
    const list = q => { const hit = (...t) => !q || t.join(' ').toLowerCase().includes(q); $('#res').innerHTML = ls.map(c => { const l = d.lessons[c.id], f = l.formulas.filter(x => hit(x.name, x.expr, x.note)), t = l.glossary.filter(x => hit(x.term, x.def)); return f.length + t.length ? `<h2>${esc(c.name)}</h2><div class="prose stack">${f.map(formula).join('')}${t.length ? `<div class="scroll"><table><tbody>${t.map(x => `<tr><th>${esc(x.term)}</th><td>${inline(x.def)}</td></tr>`).join('')}</tbody></table></div>` : ''}</div>` : ''; }).join('') || '<p class="muted">ไม่พบคำนี้</p>'; };
    list(''); $('#q').oninput = e => list(e.target.value.trim().toLowerCase());
  }
};
const formula = f => `<div class="formula"><h3>${esc(f.name)}</h3><code>${esc(f.expr)}</code><div>${inline(f.note)}</div><div class="muted small">ตัวอย่าง: ${inline(f.example)}</div></div>`;

function ask(text, yes, fn) { const d = document.createElement('dialog'); d.innerHTML = `<p>${esc(text)}</p><div class="row"><button class="primary" value="y">${esc(yes)}</button><button value="n">กลับ</button></div>`; document.body.append(d); d.onclick = e => { const v = e.target.value; if (v) { d.close(); if (v === 'y') fn(); } }; d.onclose = () => d.remove(); d.showModal(); }
function begin(run) { S.run = { startedAt: Date.now(), at: 0, answers: {}, flags: {}, ...run }; save(); location.hash === '#/run' ? route() : location.hash = '#/run'; }
async function startPractice(pid, opt) { const d = await load(pid), items = buildPractice(d.questions, opt, S.seen); if (!items.length) { const m = $('#msg'); if (m) m.textContent = 'ไม่มีข้อที่ตรงเงื่อนไข ลองเปลี่ยนระดับความยาก'; return; } begin({ mode: 'practice', paper: pid, items }); }

const stem = (q, i) => `<div class="row small"><b>ข้อ ${i + 1}</b>${q.unverified ? '<span class="tag warn">ข้อมูลรอยืนยันกับประกาศล่าสุด</span>' : ''}</div><div class="stem">${inline(q.stem)}</div>`;
const choices = (q, sel, reveal) => `<div class="choices" role="radiogroup" aria-label="ตัวเลือก">${q.choices.map((c, i) => `<button class="choice ${reveal ? i === q.answer ? 'right' : i === sel ? 'wrong' : '' : ''}" role="radio" aria-checked="${i === sel}" data-c="${i}" ${reveal ? 'disabled' : ''}><b>${LET[i]}</b><span>${inline(c)}${reveal ? `<small>${i === q.answer ? 'คำตอบที่ถูก: ' : i === sel ? 'ที่คุณตอบ: ' : ''}${inline(q.why[i])}</small>` : ''}</span></button>`).join('')}</div>`;

let tick;
function runView() {
  const r = S.run, mock = r.mode === 'mock', n = r.items.length;
  const draw = focus => {
    const i = r.at, q = r.items[i], sel = r.answers[i], reveal = !mock && sel !== undefined;
    main.innerHTML = `<div class="exam"><section class="card">${stem(q, i)}${choices(q, sel, reveal)}<div class="row between"><button id="pv" ${i ? '' : 'disabled'}>ก่อนหน้า</button>${mock ? `<button id="fl" aria-pressed="${!!r.flags[i]}">${r.flags[i] ? 'เอาธงออก' : 'ปักธง'}</button>` : ''}${i < n - 1 ? '<button id="nx" class="primary">ถัดไป</button>' : `<button id="dn" class="primary">${mock ? 'ส่งข้อสอบ' : 'จบและดูผล'}</button>`}</div></section>
      <aside class="card"><div class="clock">${mock ? '<div class="muted small">เวลาที่เหลือ</div><div class="timer" id="tm"></div>' : `<b>ข้อ ${i + 1} จาก ${n}</b>`}<div class="small muted">ตอบแล้ว ${Object.keys(r.answers).length}/${n}</div></div><div class="jump"><div class="pal">${r.items.map((_, k) => `<button data-k="${k}" class="${r.answers[k] !== undefined ? 'done' : ''} ${r.flags[k] ? 'flag' : ''}" ${k === i ? 'aria-current="true"' : ''} aria-label="ข้อ ${k + 1}${r.answers[k] !== undefined ? ' ตอบแล้ว' : ''}${r.flags[k] ? ' ปักธง' : ''}">${k + 1}</button>`).join('')}</div><button id="end">${mock ? 'ส่งข้อสอบ' : 'จบการฝึก'}</button></div></aside></div>${saveFailed ? '<p class="note">พื้นที่เก็บข้อมูลในเบราว์เซอร์เต็ม หากปิดหน้านี้ ความคืบหน้าอาจหาย</p>' : ''}`;
    const go = k => { r.at = k; save(); draw(true); }, on = (s, f) => { const e = $(s); if (e) e.onclick = f; };
    on('#pv', () => go(i - 1)); on('#nx', () => go(i + 1)); on('#fl', () => { r.flags[i] ? delete r.flags[i] : r.flags[i] = 1; save(); draw(); $('#fl').focus(); });
    main.querySelectorAll('[data-k]').forEach(b => b.onclick = () => go(+b.dataset.k));
    main.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { r.answers[i] = +b.dataset.c; save(); draw(); ($(`[data-c="${b.dataset.c}"]:not(:disabled)`) || $('#nx') || $('#dn')).focus({ preventScroll: true }); });
    const end = () => { const left = n - Object.keys(r.answers).length, fl = Object.keys(r.flags).length; if (mock || left) ask(mock ? `ส่งข้อสอบเลยไหม ${left ? `ยังไม่ได้ตอบ ${left} ข้อ` : 'ตอบครบแล้ว'}${fl ? ` ปักธงไว้ ${fl} ข้อ` : ''}` : `ยังไม่ได้ตอบ ${left} ข้อ จบแล้วจะนับเฉพาะข้อที่ตอบ`, mock ? 'ส่งข้อสอบ' : 'จบการฝึก', finish); else finish(); };
    on('#dn', end); on('#end', end); const pal = $('.pal'); pal.scrollTop = $('[aria-current]', pal).offsetTop - pal.offsetTop - pal.clientHeight / 2; clock(); if (focus) { main.focus({ preventScroll: true }); scrollTo(0, 0); }
  };
  const clock = () => { const t = $('#tm'); if (!t || S.run !== r) return; const s = Math.max(0, Math.ceil((r.endAt - Date.now()) / 1e3)); t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; t.classList.toggle('low', s < 600); if (!s) finish(); };
  draw(); if (mock) tick = setInterval(clock, 1000);
}
function finish() {
  const r = S.run; if (!r) return; clearInterval(tick); document.querySelector('dialog')?.close();
  let items = r.items, answers = r.answers;
  if (r.mode === 'practice') { const k = items.map((_, i) => i).filter(i => answers[i] !== undefined); items = k.map(i => r.items[i]); answers = Object.fromEntries(k.map((i, j) => [j, r.answers[i]])); }
  S.run = null; if (!items.length) { save(); location.hash = '#/practice'; return; }
  S.round++;
  items.forEach((q, i) => {
    const ok = answers[i] === q.answer, st = S.stats[q.chapter] ||= { right: 0, total: 0 }; st.total++; if (ok) st.right++; S.seen[q.id] = S.round;
    if (!ok) S.wrong[q.id] = 2; else if (S.wrong[q.id] && !--S.wrong[q.id]) delete S.wrong[q.id];
  });
  const g = grade(paper(r.paper), items, answers), a = { id: Date.now(), paper: r.paper, mode: r.mode, score: g.score, total: g.total, grade: g, used: Math.min(Date.now(), r.endAt || Infinity) - r.startedAt, items, answers };
  S.attempts.push(a); S.attempts.slice(0, -3).forEach(x => { delete x.items; delete x.answers; }); save(); location.hash = `#/result/${a.id}`;
}

async function route() {
  clearInterval(tick); const [, name = '', arg] = location.hash.split('/'), page = Object.hasOwn(pages, name) ? name : '';
  if (page === 'lesson' && bp.papers.some(p => arg?.startsWith(p.id)) && chapter(arg)) { S.paper = arg.slice(0, 2); save(); } else if (page === 'lesson') { location.hash = '#/learn'; return; }
  header({ lesson: 'learn', result: 'stats' }[page] ?? page);
  try { await pages[page](arg); } catch (e) { console.error(e); main.innerHTML = '<h1>โหลดเนื้อหาไม่สำเร็จ</h1><p>ตรวจอินเทอร์เน็ตแล้วโหลดหน้านี้ใหม่</p>'; }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-paper]'); if (b) { S.paper = b.dataset.paper; save(); /#\/(lesson|result)/.test(location.hash) ? location.hash = '#/learn' : route(); } });
addEventListener('hashchange', () => { route().then(() => { main.focus({ preventScroll: true }); scrollTo(0, 0); }); });
bp = await fetch('data/blueprint.json', { cache: 'no-cache' }).then(r => r.json()); route();
