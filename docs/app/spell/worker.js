// 맞춤법 검사가 도는 곳. 화면과 따로 돌아서 글을 적는 동안 느려지지 않는다. 글은 이 기기를 떠나지 않는다.
// 받는 말: { do: 'have' | 'get' | 'drop' | 'check', id, from, list, skip }. 자료는 켤 때 한 번 내려받아 브라우저에 간직한다(caches의 Store)
import PARTS from './parts.js'; import { check, words } from './core.js'; import { KiwiBuilder } from './kiwi/kiwi-builder.js';
const Store = 'thync-spell-1', files = []; const loud = console.error; console.error = (...a) => /^Quantization is not/.test(a[0]) || loud(...a);   // 웹용에는 늘 나오는 말
let engine = null, list = null, stop = false;
for (const l of PARTS.trim().split('\n')) { const p = l.split(' '); if (p[0] === 'file') { if (p[2] !== 'pc') files.push({ name: p[1], size: +p[3], parts: [] }); else files.push(null); } else files.at(-1)?.parts.push({ name: p[1], size: +p[2], sha: p[3] }); }
const mine = files.filter(Boolean), all = mine.flatMap(f => f.parts), total = all.reduce((n, p) => n + p.size, 0), key = p => './spell-data/' + p.name;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function have() { if (!await caches.has(Store)) return false; const c = await caches.open(Store), k = new Set((await c.keys()).map(r => new URL(r.url).pathname.split('/').pop())); return all.every(p => k.has(encodeURIComponent(p.name)) || k.has(p.name)); }
// 내려받다 끊기면 받은 조각은 남겨 두고, 다음에 이어서 받는다
async function get(from, tell) {
  const c = await caches.open(Store); let done = 0; stop = false;
  for (const p of all) {
    if (stop) throw Error('stop'); if (await c.match(key(p))) { done += p.size; tell(done, total); continue; }
    const r = await fetch(new URL(p.name, from), { cache: 'no-store' }); if (!r.ok) throw Error('받지 못함 ' + r.status);
    const buf = new Uint8Array(p.size); let n = 0; for (const s = r.body.getReader(); ;) { const { done: end, value } = await s.read(); if (end) break; if (stop) { s.cancel(); throw Error('stop'); } if (n + value.length > p.size) throw Error('크기가 다름'); buf.set(value, n); n += value.length; tell(done + n, total); }
    if (n !== p.size || hex(await crypto.subtle.digest('SHA-256', buf)) !== p.sha) throw Error('내용이 다름');
    await c.put(key(p), new Response(buf)); done += p.size;
  }
}
async function open() {
  if (engine) return; if (!await have()) throw Error('자료 없음'); const c = await caches.open(Store), read = async f => { const b = new Blob(await Promise.all(f.parts.map(async p => (await c.match(key(p))).blob()))); return new Uint8Array(await new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); };
  const wasm = URL.createObjectURL(new Blob([await read(mine.find(f => f.name.endsWith('.wasm')))], { type: 'application/wasm' })), model = {};
  const b = await KiwiBuilder.create(wasm); URL.revokeObjectURL(wasm); for (const f of mine) if (!f.name.endsWith('.wasm')) model[f.name] = await read(f);
  engine = await b.build({ modelFiles: model, modelType: 'cong', loadMultiDict: false, loadTypoDict: false }); list = words(await (await fetch(new URL('words.txt', import.meta.url))).text());
}
let line = Promise.resolve();
onmessage = ({ data: m }) => {
  if (m.do === 'stop') { stop = true; return; }
  line = line.then(async () => {
    try {
      let r; if (m.do === 'have') r = await have(); else if (m.do === 'get') { let t = 0; await get(m.from, (n, all) => { if (n === all || Date.now() - t > 150) { t = Date.now(); postMessage({ id: m.id, at: n, all }); } }); }
      else if (m.do === 'check') { await open(); const skip = new Set(m.skip); r = m.list.map(t => { try { return check(t, engine, list, skip); } catch (e) { console.warn(e); return []; } }); }
      postMessage({ id: m.id, ok: r ?? true });
    } catch (e) { postMessage({ id: m.id, bad: String(e?.message || e) }); }
  });
};
