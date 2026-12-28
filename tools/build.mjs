// รวม content/ เป็น data/*.json ที่เว็บโหลด บทที่ยังไม่มีไฟล์จะถูกข้าม
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { chaptersOf } from '../assets/engine.js';
const at = f => new URL('../' + f, import.meta.url), read = f => existsSync(at(f)) ? JSON.parse(readFileSync(at(f))) : null;
const bp = read('content/blueprint.json');
mkdirSync(at('data'), { recursive: true });
writeFileSync(at('data/blueprint.json'), JSON.stringify(bp));
for (const p of bp.papers) {
  const lessons = {}, questions = [];
  for (const c of chaptersOf(p)) {
    const l = read(`content/${p.id}/lessons/${c.id}.json`); if (l) lessons[c.id] = l;
    questions.push(...(read(`content/${p.id}/questions/${c.id}.json`) || []));
  }
  writeFileSync(at(`data/${p.id}.json`), JSON.stringify({ lessons, questions }));
  console.log(p.id, Object.keys(lessons).length, 'บท', questions.length, 'ข้อ');
}
