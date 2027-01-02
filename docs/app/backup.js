// 전체 백업: 모든 메모와 그림, 첨부파일, 색, 알람을 zip 파일 하나로 저장하고, 그 파일에서 되살린다.
// 되살릴 때는 넣기만 한다. 지금 있는 메모와 파일은 고치거나 지우지 않는다. 형식과 규칙은 docs-format.md "전체 백업", PC용은 src/Backup.cs
const Backup = (() => {
  const Kind = '싱크메모 전체 백업', Copied = ' (백업 내용)', InfoFile = '백업 정보.json', TimeFile = '고친 시각.json', Top = '메모/', MostText = 5 << 20, MostSmall = 50 << 20;
  const Link = /\]\((?:\.\.\/)*(images|files|포스트잇_이미지|싱크메모_첨부파일)\/([^)/\\]+)\)/g, Maps = () => [Names.color, Names.order, Names.alarm, Names.tasks, Names.lock, Names.prefs, Names.boxes, Names.habits];
  const Broken = '백업 파일이 깨졌거나 덜 받아졌어요. 다시 받아서 해 주세요.', Stopped = Symbol('stop'), utf = s => new TextEncoder().encode(s), json = o => utf(JSON.stringify(o)), real = s => { try { return decodeURIComponent(s); } catch { return s; } };
  const newDir = d => ({ 포스트잇_이미지: 'images', 싱크메모_첨부파일: 'files' })[d] || d, twin = d => ({ 포스트잇_이미지: 'images', 싱크메모_첨부파일: 'files', images: '포스트잇_이미지', files: '싱크메모_첨부파일' })[d];
  const Limit = () => CONFIG.app ? 500 * 2 ** 20 : 2 * 2 ** 30;   // 이보다 크면 화면이 멈출 수 있어 PC용으로 하게 한다
  const attached = s => [...s.files].filter(([p]) => OURS.includes(p.split('/')[0]) && leafOf(p) !== Names.mark && p.split('/').length === 2);
  const size = s => attached(s).reduce((r, [, i]) => ({ count: r.count + 1, size: r.size + (+i.size || 0) }), { count: 0, size: 0 });
  const noteFiles = s => [...s.files].filter(([p]) => /\.md$/i.test(p) && (!p.includes('/') || s.cats.includes(catOf(p))));

  // ---- 만들기 ---- o: { files(그림과 첨부파일도 담기), say, stop }
  function write(s, o) {
    return s.run(async () => {
      const get = i => (s.drive.peek || s.drive.blob).call(s.drive, i.id), raw = async i => new Uint8Array(await (await get(i)).arrayBuffer()), out = new Map(), lost = [], born = {}, times = {}, byId = new Map(s.notes.map(n => [n.id, n])); let notes = 0, count = 0;
      const step = () => { if (o.stop()) throw Stopped; }, soft = async (p, job) => { try { return await job(); } catch (e) { if (e instanceof DriveError && e.code === 404) { lost.push(leafOf(p)); return null; } throw e; } };
      for (const c of s.cats) out.set(Top + c + '/', new Uint8Array(0));   // 빈 카테고리도 남게
      await s.each(noteFiles(s), async ([p, i]) => {
        step(); const name = p.slice(0, -3), had = s.texts.get(i.id), b = had?.md5 === i.md5Checksum ? utf(had.text) : await soft(p, () => raw(i)); if (!b) return;
        out.set(Top + p, b); notes++; const n = byId.get(i.id); born[name] = n && bornKey(n) || s.bornMap[name] || stamp(new Date(i.createdTime)); times[name] = stamp(new Date(i.modifiedTime));
      });
      out.set(Top + Names.born, json(born)); for (const p of Maps()) if (s.files.has(p)) { const i = await s.drive.find(s.files.get(p).id); if (i) out.set(Top + p, utf(await s.text(i))); }
      const small = [...s.files].filter(([p]) => p.startsWith(Names.history + '/') && !p.startsWith(Names.history + '/' + Names.trash + '/') || p.startsWith(Names.links + '/')); let at = 0;
      await s.each(small, async ([p, i]) => { step(); const b = await soft(p, () => raw(i)); if (b) out.set(Top + p, b); if (++at % 20 === 0) o.say(`수정기록을 담는 중... ${at}/${small.length}`); });
      if (o.files) { const l = attached(s); at = 0; await s.each(l, async ([p, i]) => { step(); const b = await soft(p, () => get(i)); if (b) { out.set(Top + p, b); count++; } o.say(`그림과 첨부파일을 담는 중... ${++at}/${l.length}`); }); }
      out.set(TimeFile, json(times)); out.set(InfoFile, json({ Kind, Version: '1', Made: stamp(new Date()), App: CONFIG.app ? '폰 ' + CONFIG.app : '웹', Notes: String(notes) })); if (out.size > 65000) throw new Bad('파일이 너무 많아서 여기서는 담을 수 없어요. PC용 싱크메모에서 해 주세요.');
      o.say('파일 하나로 묶는 중...'); const list = []; for (const [n, b] of out) { step(); let sum = 0; if (b instanceof Blob) for (let i = 0; i < b.size; i += 4 << 20) sum = Zip.crc(new Uint8Array(await b.slice(i, i + (4 << 20)).arrayBuffer()), sum); else sum = Zip.crc(b); list.push([n, b, sum]); }
      const file = Zip.pack(list); if (file.size > 4e9) throw new Bad('너무 커서 여기서는 담을 수 없어요. PC용 싱크메모에서 해 주세요.'); return { file, notes, count, lost };
    });
  }
  const fileName = () => { const d = new Date(), t = x => String(x).padStart(2, '0'); return `싱크메모 백업 ${d.getFullYear()}-${t(d.getMonth() + 1)}-${t(d.getDate())} ${t(d.getHours())}${t(d.getMinutes())}.zip`; };

  // ---- 읽기 ---- zip을 통째로 올리지 않고 필요한 곳만 읽는다. 이름 -> { size, get(max) -> Blob }
  async function open(file) {
    const bytes = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer()), bad = () => { throw new Bad(Broken); }, from = Math.max(0, file.size - 65600), tail = await bytes(from, file.size), t = new DataView(tail.buffer); let e = tail.length - 22;
    for (; e >= 0; e--) if (t.getUint32(e, true) === 0x06054B50) break; if (e < 0) bad();
    const count = t.getUint16(e + 10, true), len = t.getUint32(e + 12, true), start = t.getUint32(e + 16, true); if (count === 0xFFFF || len === 0xFFFFFFFF || start === 0xFFFFFFFF) throw new Bad('백업 파일이 커서 여기서는 열 수 없어요. PC용 싱크메모에서 되살려 주세요.'); if (start + len > file.size) bad();
    const b = await bytes(start, start + len), v = new DataView(b.buffer), all = new Map(); let p = 0;
    try {
      for (let i = 0; i < count; i++) {
        if (v.getUint32(p, true) !== 0x02014B50) bad(); const how = v.getUint16(p + 10, true), sum = v.getUint32(p + 16, true), packed = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true), n = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), secret = v.getUint16(p + 8, true) & 1;
        const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + n)).replaceAll('\\', '/');
        all.set(low(name), { name, size: full, get: async max => {
          if (secret || how && how !== 8) bad(); const h = new DataView((await bytes(at, at + 30)).buffer); if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034B50) bad(); const a = at + 30 + h.getUint16(26, true) + h.getUint16(28, true); if (a + packed > file.size) bad();
          const r = (how ? file.slice(a, a + packed).stream().pipeThrough(new DecompressionStream('deflate-raw')) : file.slice(a, a + packed).stream()).getReader(), l = []; let c = 0, k = 0;
          for (;;) { let x; try { x = await r.read(); } catch { bad(); } if (x.done) break; k += x.value.length; if (k > max) { r.cancel().catch(() => { }); throw new Bad('백업 안의 파일이 너무 커요.'); } c = Zip.crc(x.value, c); l.push(x.value); } if (c !== sum) bad(); return new Blob(l);
        } }); p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      }
    } catch (x) { if (x instanceof RangeError) bad(); throw x; }
    return all;
  }
  async function is(file) { if (!/\.zip$/i.test(file.name)) return false; try { return (await open(file)).has(low(InfoFile)); } catch { return false; } }

  // 백업 파일 하나. 누가 고쳤을 수도 있으므로 적힌 이름과 크기를 믿지 않는다
  async function read(file) {
    const all = await open(file), safe = Send.safe, catOk = c => safe(c) && c !== Names.trash && !/^[.$]/.test(c) && !OURS.includes(c), data = async (p, none) => { const x = all.get(low(p)); if (!x) return none; try { return JSON.parse(Send.decode(new Uint8Array(await (await x.get(MostSmall)).arrayBuffer()))) ?? none; } catch (e) { if (e instanceof SyntaxError) return none; throw e; } };
    const map = async p => { const d = await data(p, {}); return d && typeof d === 'object' && !Array.isArray(d) ? Object.fromEntries(Object.entries(d).filter(([, v]) => typeof v === 'string')) : {}; };
    const info = await map(InfoFile); if (info.Kind !== Kind) throw new Bad('싱크메모의 전체 백업 파일이 아니에요.'); if (!(+info.Version <= 1)) throw new Bad('더 새로운 싱크메모에서 만든 백업이에요. 새로고침하거나 업데이트한 뒤 다시 해 주세요.');
    const boxes = await map(Top + Names.boxes), habits = await map(Top + Names.habits), [colors, alarms, locks, born, tasks, times, order] = await Promise.all([Names.color, Names.alarm, Names.lock, Names.born, Names.tasks].map(p => map(Top + p)).concat(map(TimeFile), data(Top + Names.order, []))), items = [], cats = []; let bad = 0;
    for (const x of all.values()) {
      if (!x.name.startsWith(Top)) continue; const n = x.name.slice(Top.length), cut = n.indexOf('/'), cat = cut < 0 ? '' : n.slice(0, cut), file = n.slice(cut + 1); if (file.includes('/') || cat && !catOk(cat)) continue;
      if (cat && !cats.some(c => low(c) === low(cat))) cats.push(cat); if (!/\.md$/i.test(file)) continue; const leaf = file.slice(0, -3); if (!safe(leaf) || x.size > MostText) { bad++; continue; }
      const text = Send.decode(new Uint8Array(await (await x.get(MostText)).arrayBuffer())); if (!text.trim()) continue; const name = join(cat, leaf), c = colors[name];
      items.push({ name, text, born: born[name] || null, time: times[name], link: tasks[born[name]] || null, color: c === 'cat' || COLORS.some(k => k[0] === c) ? c : null, star: parseInt(colors[name + '*star']) || 0, look: Paper.join(...Paper.split(colors[name + '*look'])), important: !!colors[name + '*important'], every: !!colors[name + '*every'] });
    }
    const at = Array.isArray(order) ? order.map(c => low(String(c))) : [], rank = c => { const i = at.indexOf(low(c)); return i < 0 ? 1e9 : i; }; cats.sort((a, b) => rank(a) - rank(b));
    return { info, items, cats, bad, boxes, habits, colors, alarms, locks, past: async n => { const l = await data(Top + Names.history + '/' + n + '.json', []); return Array.isArray(l) ? l.filter(o => typeof o?.Text === 'string' && typeof o.Time === 'string').map(o => ({ Text: o.Text, Time: o.Time })) : []; }, file: (d, n) => all.get(low(`${Top}${d}/${n}`)) || twin(d) && all.get(low(`${Top}${twin(d)}/${n}`)) || null };
  }

  // ---- 견주기 ---- { add, differ, same, shut }. shut: 백업한 뒤에 잠근 문서. 잠그기 전 글이 드러나므로 넣지 않는다
  const flat = t => Md.fixLinks(Md.norm(t), '').replace(/\]\((포스트잇_이미지|싱크메모_첨부파일)\//g, (_, d) => `](${newDir(d)}/`);
  // 전에 되살리면서 파일에 새 이름(이름-2.png, 이름 (2).pdf)을 붙인 것도 같은 글로 본다
  function moved(now, old) {
    const cut = t => t.split(Link), a = cut(now), b = cut(old); if (a.length !== b.length) return false;
    return a.every((s, i) => { if (s === b[i]) return true; if (i % 3 !== 2) return false; const n = real(s), o = real(b[i]), k = o.lastIndexOf('.'), base = k > 0 ? o.slice(0, k) : o, ext = k > 0 ? o.slice(k) : ''; return n === o || n.startsWith(base) && n.endsWith(ext) && /^(-\d+| \(\d+\))$/.test(n.slice(base.length, n.length - ext.length)); });
  }
  const alike = (now, old) => { const x = Lock.ring(now), y = Lock.ring(old); if (x && y) return x.id === y.id && x.data === y.data; const a = flat(now), b = flat(old); return a === b || moved(a, b); };   // 비밀번호만 바꾼 문서는 같은 문서다
  function compare(s, items) {
    const known = new Set(s.notes.map(n => n.id)), now = [...s.notes.filter(n => !n.dead && (n.id || n.text.trim())).map(n => ({ name: n.name, text: n.text, born: bornKey(n) })), ...noteFiles(s).filter(([, i]) => !known.has(i.id)).map(([p, i]) => ({ name: p.slice(0, -3), text: null, born: s.bornMap[p.slice(0, -3)] || stamp(new Date(i.createdTime)) }))];   // 글이 너무 커서 읽지 않은 것도 있는 것으로 본다
    const born = new Map(), links = new Set(), r = { add: [], differ: [], same: 0, shut: 0 }; for (const n of now) { born.has(n.born) ? born.get(n.born).push(n) : born.set(n.born, [n]); if (s.tasks[n.born]) links.add(s.tasks[n.born]); }
    for (const i of items) {
      const key = i.born && bornKey(i) || i.born, twins = key && born.get(key), same = n => n.text != null && alike(n.text, i.text), copy = low(i.name + Copied);
      if (i.link && links.has(i.link)) r.same++;   // 할일 문서의 내용은 구글의 것이라 한 장이면 된다
      else if (!twins) now.some(n => low(n.name) === low(i.name) && same(n)) ? r.same++ : r.add.push(i);
      else if (twins.some(n => n.text == null || same(n)) || s.tasks[key] || now.some(n => low(n.name).startsWith(copy) && /^( \d+)?$/.test(low(n.name).slice(copy.length)) && same(n))) r.same++;
      else if (!Lock.ring(i.text) && twins.some(n => Lock.ring(n.text))) r.shut++;
      else r.differ.push(i);
    }
    return r;
  }
  // 루틴: 지금 없는 루틴과 체크만 더한다. 뺀 체크는 '0'으로 남아 있어 되살아나지 않는다
  const lack = (s, pack) => Object.entries(pack.habits || {}).filter(([k, v]) => !(k in s.habitMap) && v.length < 2000 && (k.startsWith('h:') ? Habit.read(k.slice(2), v) : /^[\w-]+ (\d{4}-\d\d-\d\d|u|v|s|n\d{4}-\d\d-\d\d \w+)$/.test(k)) && !(k.startsWith('h:') && s.habitWait.has(k)));
  const plan = (s, pack) => s.run(async () => { await s._scan(); return { ...compare(s, pack.items), habits: lack(s, pack).length }; });

  // ---- 되살리기 ---- o: { copies(바뀐 메모의 백업 내용도 넣기), say, stop }
  function restore(s, pack, o) {
    return s.run(async () => {
      await s._scan(); const p = compare(s, pack.items), list = [...p.add, ...o.copies ? p.differ : []], isAdd = new Set(p.add), done = { added: 0, copied: 0, missing: 0, failed: 0, moved: [], habits: 0 }, step = () => { if (o.stop()) throw Stopped; }, more = lack(s, pack);
      if (more.length) { s.habitMap = await s.edit(Names.habits, d => { for (const [k, v] of more) d[k] ??= v; }); s.changed(); done.habits = more.length; } if (!list.length) return done;
      for (const i of list) i.past = isAdd.has(i) ? await pack.past(i.name) : [];
      // 1. 그림과 첨부파일. 여기서 멈춰도 메모는 아직 그대로이고, 다시 하면 이미 넣은 파일을 그대로 쓴다
      const to = new Map(), used = new Map([...s.files].map(([p, i]) => [low(p), i])), keys = new Map(); let at = 0; for (const i of list) for (const t of [i.text, ...i.past.map(x => x.Text)]) for (const m of t.matchAll(Link)) keys.set(low(m[1] + '/' + real(m[2])), [m[1], real(m[2])]);
      const all = [...keys]; for (const d of ['images', 'files']) if (all.some(([, [k, n]]) => newDir(k) === d && pack.file(k, n))) await s.dirId(d);
      await s.each(all, async ([key, [dir, name]]) => { step(); to.set(key, await putFile(s, pack, dir, name, used, done)); o.say(`그림과 첨부파일을 넣는 중... ${++at}/${all.length}`); });
      const now = (d, n) => to.get(low(d + '/' + real(n))) ?? real(n), fix = t => Lock.ring(t) ? t : t.replace(Link, (all, d, n) => now(d, n) === real(n) ? all : `${all.slice(0, all.length - n.length - 1)}${Md.escFile(now(d, n))})`);   // 잠긴 글은 고칠 수 없다
      // 2. 메모의 이름과 만든 시각을 정한다. 만든 시각은 문서를 알아보는 표시라 겹치지 않게 한다
      step(); o.say('메모를 넣는 중...'); const names = new Set(), borns = new Set([...s.notes.map(bornKey), ...Object.values(s.bornMap)]), cat = c => s.cats.find(x => low(x) === low(c)) || c, wasCats = [...s.cats]; let clock = Date.now();
      for (const i of list) {
        if (Lock.ring(i.text)) for (const m of i.text.matchAll(Link)) if (now(m[1], m[2]) !== real(m[2])) done.moved.push(now(m[1], m[2]));
        const want = join(cat(catOf(i.name)), leafOf(i.name) + (isAdd.has(i) ? '' : Copied)); let n = want; for (let k = 2; names.has(low(n)) || s.free(n) !== n; k++) n = want + ' ' + k; names.add(low(n)); i.to = n;
        let b = isAdd.has(i) && i.born; if (!b || borns.has(b)) { while (borns.has(stamp(new Date(clock)))) clock += 1000; b = stamp(new Date(clock)); } borns.add(b); i.at = b;
      }
      // 서랍: 넣을 카테고리가 든 것 가운데 지금 없는 것만 더한다
      const need = Object.keys(pack.boxes).filter(id => id && !knownBoxes.has(id) && [...list.map(i => catOf(i.name)), ...wasCats.length ? [] : pack.cats].some(c => c.startsWith(id + BOX)));
      if (need.length) await s._editBoxes(d => { d[''] ??= pack.boxes[''] || Store.boxLine({ name: '기본', color: 'blue', at: 0 }); for (const id of need) d[id] ??= pack.boxes[id]; });
      // 카테고리: 넣을 메모의 것만 만든다. 아직 카테고리가 하나도 없으면(처음 쓰는 곳) 빈 것까지 모두. 있던 카테고리의 색은 그대로 둔다
      const has = c => wasCats.some(x => low(x) === low(c) || low(topOf(x)) === low(c)), cats = pack.cats.filter(c => !wasCats.some(x => low(x) === low(c)) && (!wasCats.length || list.some(i => low(catOf(i.name)) === low(c)))); for (const c of cats) { await s.dirId(c); if (!s.cats.includes(c)) s.cats.push(c); }
      if (cats.length) await s.edit(Names.order, d => [...d, ...cats.filter(c => !d.includes(c))], []); const fresh = [...new Set([...cats, ...cats.map(topOf)])].filter(c => c && !has(c));
      // 3. 글보다 먼저 적어서, 화면에 나올 때 색과 날짜가 맞아 있게 한다
      s.bornMap = await s.edit(Names.born, d => { for (const i of list) d[i.to] = i.at; });
      s.colors = await s.edit(Names.color, d => {
        for (const c of fresh) for (const k of [c + '/', c + '/*icon']) if (pack.colors[k] && !d[k]) d[k] = pack.colors[k]; for (const i of list) { delete d[i.to]; delete d[i.to + '*star']; delete d[i.to + '*look']; delete d[i.to + '*important']; delete d[i.to + '*every']; if (i.color) d[i.to] = i.color; if (i.look) d[i.to + '*look'] = i.look; }
        let top = Math.max(0, ...Object.entries(d).filter(([k]) => k.endsWith('*star')).map(([, v]) => +v || 0)); for (const i of list.filter(i => i.star > 0 && isAdd.has(i)).sort((a, b) => a.star - b.star)) d[i.to + '*star'] = String(++top); for (const i of list) if (isAdd.has(i)) { if (i.important) d[i.to + '*important'] = '1'; if (i.every) d[i.to + '*every'] = '1'; }
      });
      const links = list.filter(i => i.link && i.at === i.born); if (links.length) s.tasks = await s.edit(Names.tasks, d => { for (const i of links) d[i.at] ??= i.link; });
      // 알람: 다시 넣은 메모의 것만. 이미 지난 한 번짜리는 넣지 않고, 반복하는 것은 다음 차례로 맞춘다
      const rings = {}, time = new Date(); for (const [id, v] of Object.entries(pack.alarms)) {
        const a = Alarm.read(id, v), i = a && p.add.find(x => a.born ? x.born === a.born : low(x.name) === low(a.name)); if (!i) continue; if (a.snooze && a.snooze <= time) a.snooze = null; if (!a.snooze) a.due = Alarm.next(a.due, a.repeat, a.day, time); if (Alarm.at(a) <= time) continue; rings[id] = Alarm.write({ ...a, name: i.to, born: i.at });
      }
      if (Object.keys(rings).length) s.alarms = await s.edit(Names.alarm, d => { for (const [k, v] of Object.entries(rings)) d[k] ??= v; });
      // 잠긴 문서가 있으면 그 열쇠도. 있던 열쇠는 그대로 두고, 마스터는 지금 쓰는 것이 바뀌지 않게 옛것으로 넣는다
      if (list.some(i => Lock.ring(i.text))) await s.edit(Names.lock, d => { const had = Object.keys(d).some(k => k.startsWith('master:')); for (const [k, v] of Object.entries(pack.locks)) { if (k in d || v.length > 20000) continue; if (!k.startsWith('master:')) { d[k] = v; continue; } const m = Lock.masters({ [k]: v })[0]; if (m) d[k] = had ? JSON.stringify({ ...m, at: '2000-01-01T00:00:00Z' }) : v; } });
      for (const c of new Set(list.map(i => catOf(i.to)))) await s.dirId(c); for (const c of new Set(list.filter(i => i.past.length).map(i => catOf(i.to)))) await s.dirId(c ? Names.history + '/' + c : Names.history);
      const cards = new Map(); for (const i of list) if (!Lock.ring(i.text)) for (const u of Md.urls(i.text)) { const f = await s.cardFile(u), x = !s.files.has(f) && pack.file(Names.links, leafOf(f)); if (x && x.size <= MostText) cards.set(f, x); } if (cards.size) await s.dirId(Names.links);
      await s.each([...cards], async ([f, x]) => s.write(f, await (await x.get(MostText)).text(), 'application/json')); at = 0; let bad;
      await s.each(list, async i => {
        step(); try {
          if (i.past.length) await s.write(`${Names.history}/${i.to}.json`, JSON.stringify(i.past.map(x => ({ ...x, Text: fix(x.Text) }))), 'application/json');
          const t = fix(i.text), d = Date.parse(i.time), f = await s.drive.put(t, { name: leafOf(i.to) + '.md', parent: await s.dirId(catOf(i.to)), type: 'text/markdown', time: d > 6e11 && d < Date.now() ? new Date(d).toISOString() : undefined }); s.files.set(i.to + '.md', f); s.texts.set(f.id, { md5: f.md5Checksum, text: Md.norm(t) });
          isAdd.has(i) ? done.added++ : done.copied++; o.say(`메모를 넣는 중... ${++at}/${list.length}`);
        } catch (e) { if (!(e instanceof DriveError) || e.code === 0) throw e; console.error(e); done.failed++; }
      });
      await s._scan(); return done;
    });
  }
  // 파일 하나를 넣고 저장된 이름을 돌려준다. 같은 이름의 다른 파일이 있으면 번호를 붙인다. used: 이미 쓰는 자리(넣는 중이면 true)
  async function putFile(s, pack, dir, name, used, done) {
    const x = Send.safe(name) ? pack.file(dir, name) : null, spot = n => used.get(low(dir + '/' + n)) || used.get(low(twin(dir) + '/' + n)), d = newDir(dir), pic = d === 'images'; if (!x) { if (!spot(name)) done.missing++; return name; }
    const cut = name.lastIndexOf('.'), base = cut > 0 ? name.slice(0, cut) : name, ext = cut > 0 ? name.slice(cut) : ''; let mine;
    for (let k = 1; ; k++) {
      const n = k === 1 ? name : base + (pic ? '-' + k : ` (${k})`) + ext, had = spot(n);   // 그림의 이름에는 빈칸과 괄호를 쓰지 않는다
      if (had) { if (had !== true && +had.size === x.size && await equal(await (s.drive.peek || s.drive.blob).call(s.drive, had.id), mine ??= await x.get(Infinity))) return n; continue; }
      used.set(low(d + '/' + n), true); mine ??= await x.get(Infinity); s.files.set(d + '/' + n, await s.drive.put(mine, { name: n, parent: await s.dirId(d), type: Send.mime(n) })); return n;
    }
  }
  async function equal(a, b) { if (a.size !== b.size) return false; for (let i = 0; i < a.size; i += 4 << 20) { const [x, y] = await Promise.all([a, b].map(async k => new Uint8Array(await k.slice(i, i + (4 << 20)).arrayBuffer()))); if (x.some((v, j) => v !== y[j])) return false; } return true; }

  return { Stopped, Limit, Copied, size, write, fileName, is, read, plan, restore };
})();

// 화면. PC용(Backup.cs의 Save, Open)과 같은 차례와 문구
function backups({ h, box, sure, toast, work, flush, store }) {
  // 오래 걸리는 일을 하는 동안 떠 있는 창. 끝까지 했으면 결과, 그만두었거나 잘못되었으면 까닭을 알리고 null
  async function busy(title, first, job) {
    let stop = false; const text = h('p', { role: 'status' }, first), quit = h('button', { className: 'btn', type: 'button', onclick: () => { stop = true; quit.disabled = true; text.textContent = '그만두는 중...'; } }, '그만두기');
    const veil = h('div', { className: 'veil' }, h('div', { className: 'box', role: 'dialog', ariaModal: 'true', ariaLabel: title }, h('h2', {}, title), text, h('div', { className: 'acts' }, quit))); document.body.append(veil); quit.focus(); let why = '';
    const r = await work(async () => { try { return await job(t => { if (!stop) text.textContent = t; }, () => stop); } catch (e) { if (e === Backup.Stopped) return null; if (e instanceof Bad) { why = e.message; return null; } throw e; } }, title); veil.remove(); if (why) await sure(title, why, '확인'); return r;
  }
  const big = n => n >= 2 ** 30 ? (n / 2 ** 30).toFixed(1) + 'GB' : n >= 1e6 ? Math.round(n / 2 ** 20) + 'MB' : Math.ceil(n / 1024) + 'KB', p = t => h('p', {}, t);
  async function save() {
    const s = store(); if (await work(async () => { await flush(); await s.scan(); return true; }, '맞추는 중') === null) return; const f = Backup.size(s), over = f.size > Backup.Limit(), tick = h('input', { type: 'checkbox', checked: f.count > 0 && !over, disabled: !f.count || over });
    if (!await box('백업 파일 만들기', h('div', {}, p('모든 메모와 색, 알람, 루틴을 파일 하나에 담아요. 잠긴 문서는 잠긴 채로 담겨요. 휴지통은 담지 않아요.'), f.count ? h('label', { className: 'check' }, tick, `그림과 첨부파일도 담기 (${f.count}개, ${big(f.size)})`) : null, over ? p('그림과 첨부파일이 커서 여기서는 담을 수 없어요. PC용 싱크메모에서 하면 모두 담겨요.') : null), [['취소', null], ['만들기', true, 1]])) return;
    const r = await busy('백업 파일 만들기', '메모를 담는 중...', (say, stop) => Backup.write(s, { files: tick.checked, say, stop })); if (!r) return;
    const u = URL.createObjectURL(r.file); h('a', { href: u, download: Backup.fileName() }).click(); setTimeout(() => URL.revokeObjectURL(u), 600000);
    await sure('백업 파일을 만들었어요', `메모 ${r.notes}개${r.count ? `와 그림, 첨부파일 ${r.count}개` : ''}를 담았어요. 받은 파일(다운로드) 폴더에 있어요.${r.lost.length ? ` 읽지 못해 빠진 것이 ${r.lost.length}개 있어요: ${r.lost.slice(0, 5).join(', ')}` : ''}`, '확인');
  }
  const pick = () => h('input', { type: 'file', accept: '.zip', onchange: e => e.target.files[0] && open(e.target.files[0]) }).click();
  async function open(file) {
    const s = store(), got = await busy('백업에서 되살리기', '백업 파일을 살펴보는 중...', async () => { await flush(); const pack = await Backup.read(file); return { pack, plan: await Backup.plan(s, pack) }; }); if (!got) return;
    const { pack, plan } = got, a = plan.add.length, d = plan.differ.length, m = new Date(pack.info.Made), copy = h('input', { type: 'checkbox', checked: d > 0 });
    const body = h('div', {}, h('p', {}, h('b', {}, `${isNaN(m) ? '' : `${m.getFullYear()}년 ${m.getMonth() + 1}월 ${m.getDate()}일에 만든 백업이에요. `}메모 ${pack.items.length}개가 들어 있어요.`)), a ? p(`지금 없는 메모 ${a}개를 다시 넣어요.`) : null, plan.habits ? p('지금 없는 루틴과 체크 기록도 다시 넣어요.') : null, plan.same ? p(a + d + plan.habits ? `이미 있는 메모 ${plan.same}개는 건너뛰어요.` : '백업의 메모가 모두 지금도 있어요. 되살릴 것이 없어요.') : null,
      plan.shut ? p(`백업한 뒤에 잠근 메모 ${plan.shut}개는 넣지 않아요. 잠그기 전의 글이 드러나지 않게 하려는 거예요.`) : null, pack.bad ? p(`너무 크거나 이름이 이상한 문서 ${pack.bad}개는 읽을 수 없어요.`) : null, d ? h('label', { className: 'check' }, copy, `백업한 뒤에 내용이 바뀐 메모 ${d}개는 백업 때의 내용을 '제목${Backup.Copied}'이라는 새 메모로 넣기`) : null, p('지금 있는 메모는 바뀌거나 지워지지 않아요.'));
    if (!await box('백업에서 되살리기', body, a + d + plan.habits ? [['취소', null], ['되살리기', () => a || plan.habits || copy.checked ? true : undefined, 1]] : [['닫기', null, 1]]) || store() !== s) return;
    const r = await busy('백업에서 되살리기', '되살리는 중...', (say, stop) => Backup.restore(s, pack, { copies: copy.checked, say, stop }));
    if (!r) { toast('끝까지 하지 못했어요. 다시 하면 남은 것만 이어서 넣어요.'); work(() => s.scan()); return; }
    await sure('되살리기가 끝났어요', [r.added ? `메모 ${r.added}개를 되살렸어요.` : '', r.copied ? `백업 때의 내용 ${r.copied}개를 '${Backup.Copied.trim()}'이 붙은 이름으로 넣었어요.` : '', r.habits ? '루틴과 체크 기록도 되살렸어요.' : '', r.added + r.copied + r.habits ? '' : '새로 넣을 메모가 없었어요.', r.failed ? `${r.failed}개는 넣지 못했어요. 다시 하면 남은 것만 이어서 넣어요.` : '', r.missing ? `그림이나 첨부파일 ${r.missing}개는 백업에 없어서 빠졌어요.` : '', r.moved.length ? `잠긴 문서가 쓰는 파일 ${r.moved.length}개는 지금 같은 이름의 다른 파일이 있어 새 이름으로 넣었어요: ${r.moved.slice(0, 5).join(', ')}` : ''].filter(Boolean).join(' '), '확인');
  }
  return { save, pick, open };
}
