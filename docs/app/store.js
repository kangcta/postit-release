// 저장 폴더의 규칙: 문서, 카테고리, 색, 별표, 만든 시각, 휴지통, 수정기록. PC용 Store.cs, Cloud.cs와 같은 파일을 읽고 쓴다.
// 여기는 화면을 모른다. 바뀌면 onchange를 부른다.
const Names = {
  color: '포스트잇 색상.json', born: '포스트잇 만든 시각.json', order: '포스트잇 카테고리.json', alarm: '싱크메모 알람.json', tasks: '싱크메모 구글할일.json',
  lock: '싱크메모 잠금.json', trash: '휴지통', trashInfo: '휴지통/휴지통 정보.json', history: '.포스트잇 수정기록', links: '.싱크메모 링크', prefs: '싱크메모 설정.json', letters: '싱크메모 글자.json', boxes: '싱크메모 서랍.json', habits: '싱크메모 루틴.json', mark: '.싱크메모 폴더'
};
// 저장 폴더에서 실제로 쓰는 이름(docs-format.md "프로그램 파일의 이름"). 코드 안에서는 늘 위의 옛 이름으로 부르고, 드라이브에 만들 때와 읽을 때만 바꾼다. PC용은 Names.cs
const newName = k => k.replace(/^(\.?)(포스트잇|싱크메모) /, '$1thyncmemo '), Ours = ['color', 'born', 'order', 'alarm', 'tasks', 'lock', 'history', 'links', 'prefs', 'letters', 'boxes', 'habits'].map(k => Names[k]), NewToKey = new Map(Ours.map(k => [newName(k), k]));
const keyName = n => NewToKey.get(n) ?? n;
const MaxText = 1000000;   // 이보다 큰 글 파일은 읽지 않는다(PC용 Store.cs와 같게). 열려 있던 문서는 커져도 그대로 둔다
const OURS = ['images', 'files', '포스트잇_이미지', '싱크메모_첨부파일'], SEP = ' › ';
const catOf = n => n.includes('/') ? n.slice(0, n.lastIndexOf('/')) : '', leafOf = n => n.slice(n.lastIndexOf('/') + 1), join = (c, l) => c ? c + '/' + l : l;
const VoiceCat = '음성 메모';   // 녹음한 메모가 처음 들어가는 카테고리(보통 폴더). 화면에서는 Google Tasks 아래에 따로 보인다. PC용은 SubCat.Voice
// 음성 메모인지: 폰이 녹음한 파일을 가리키는 글(PC용은 SubCat.Said). 음성 메모 칸에는 이런 문서만 넣는다(사용자 결정)
const isVoice = n => !n.todo && /\]\((?:\.\.\/)?files\/녹음(?:%20| )\d{4}-\d\d-\d\d(?:%20| )\d{6}\.m4a\)/.test(n.text);
const voiceLoose = n => !catOf(placeOf(n)) && isVoice(n), NotVoice = '음성 메모 칸에는 폰에서 녹음한 메모만 넣을 수 있어요.';
const topOf = c => { const i = c.indexOf(SEP); return i <= 0 ? '' : c.slice(0, i); }, shortOf = c => topOf(c) ? c.slice(topOf(c).length + SEP.length) : plainOf(c);
// ---- 서랍: 카테고리보다 위에서 메모를 나눈다(docs-format.md "서랍"). 첫 서랍('')은 보통 카테고리 그대로이고, 다른 서랍의 카테고리는 "서랍 » 카테고리"라는 보통 폴더다. PC용은 Drawer.cs ----
// 서랍 파일에 적힌 이름만 서랍으로 본다. 그래서 이름에 »가 든 예전 카테고리는 그대로다
const BOX = ' » ', LooseName = '미분류', knownBoxes = new Set();
const boxOf = c => { const i = c.indexOf(BOX), b = i > 0 ? c.slice(0, i) : ''; return knownBoxes.has(b) ? b : ''; }, plainOf = c => boxOf(c) ? c.slice(boxOf(c).length + BOX.length) : c;
const inBox = (b, c) => b ? b + BOX + (c || LooseName) : c, isLoose = c => !c || !!boxOf(c) && plainOf(c) === LooseName;   // 첫 서랍의 미분류는 저장 폴더 바로 아래, 다른 서랍의 미분류는 "서랍 » 미분류" 폴더
const Temp = /^메모 \d{4}-\d\d-\d\d \d{6}( \d+)?$/;   // 아직 제목이 없는 메모의 이름
const stamp = d => d.toISOString().slice(0, 19) + 'Z';
// 같은 링크인지 견줄 때 쓰는 모양. 인터넷 주소가 아니면 ''. PC용과 같은 규칙이다(docs-format.md "같은 링크로 보는 규칙")
const Tails = new Set('fbclid gclid dclid msclkid igshid igsh mc_cid mc_eid _ga _gl n_media n_query n_rank n_ad_group n_ad n_keyword n_keyword_id n_campaign_type NaPm'.split(' '));
function linkKey(link) {
  let u; try { u = new URL(link); } catch { return ''; } if (!/^https?:$/.test(u.protocol)) return '';
  const open = s => { try { return decodeURIComponent(s); } catch { return s; } }, cut = u.hostname.toLowerCase().replace(/^(www|m)\./, ''), host = cut.includes('.') ? cut : u.hostname.toLowerCase(), port = u.port && u.port !== '80' && u.port !== '443' ? ':' + u.port : '', path = open(u.pathname).replace(/\/+$/, '');
  const tube = host === 'youtube.com' || host === 'music.youtube.com', id = host === 'youtu.be' ? path.split('/')[1] : tube ? path === '/watch' ? u.searchParams.get('v') : /^\/(?:shorts|live|embed)\/([^/]+)/.exec(path)?.[1] : ''; if (id) return 'youtube.com/watch?v=' + id;
  const q = u.search.slice(1).split('&').filter(Boolean).map(s => { const i = s.indexOf('='), f = t => open(t.replace(/\+/g, ' ')); return i < 0 ? [f(s), ''] : [f(s.slice(0, i)), f(s.slice(i + 1))]; }).filter(([k]) => !k.startsWith('utm_') && !Tails.has(k) && !(tube && (k === 'si' || k === 'feature'))).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  return host + port + path + (q.length ? '?' + q.map(p => p.join('=')).join('&') : '') + (/^#[/!]/.test(u.hash) ? open(u.hash) : '');
}
// 영상 한 편의 주소면 그 사이트의 이름, 아니면 ''. 채널과 재생목록은 링크로 둔다. PC의 SameLink.Film과 같은 규칙이다(docs-format.md)
function filmOf(link) {
  const k = linkKey(link.replace(/^(https?:\/\/(?:www\.)?youtube)-nocookie\.com/i, '$1.com')); if (k.startsWith('youtube.com/watch?v=')) return /\/shorts\//i.test(link) ? '쇼츠' : '유튜브';
  return /^tv\.naver\.com\/[vh]\/\d/.test(k) ? '네이버TV' : /^(player\.)?vimeo\.com\/(video\/)?\d/.test(k) ? '비메오' : /^tv\.kakao\.com\/(v\/\d|.*cliplink\/\d)/.test(k) ? '카카오TV' : '';
}
const tidy = u => { for (;;) { const v = u.replace(/[.,;:!?'*]+$/, '').replace(/\)$/, m => u.split('(').length < u.split(')').length ? '' : m); if (v === u) return u; u = v; } };   // 글에 적은 주소 뒤의 마침표와 닫는 괄호
// 문서에 저장된 링크들. 아카이브는 원본 주소만 본다(본문에 다른 글의 링크가 많다). 코드 칸은 뺀다
function linksIn(text) {
  if (!text.includes('://')) return [];
  const all = s => { const l = []; s = s.replace(/\]\((https?:\/\/[^)\s]+)\)/gi, (_, u) => { l.push(u); return '] '; }); return [...l, ...(s.match(/https?:\/\/[^\s<>\]"]+/gi) || []).map(tidy)]; }, ls = text.split('\n'), at = ls.findIndex(l => l.startsWith('> 보관한 날: '));
  if (at >= 0 && ls[at + 1]?.startsWith('> 원본: ')) return all(ls[at + 1]).slice(0, 1);
  let code = false; return ls.flatMap(l => l.trimStart().startsWith('```') ? (code = !code, []) : code ? [] : all(l));
}
// 문서에 든 그림, 첨부파일, 링크를 적힌 차례로(빠른보기). 한 문서에 같은 것은 한 번만. 코드 칸은 빼고, 아카이브의 링크는 원본만 본다
function thingsIn(text) {
  const r = [], had = new Set(), only = new Set(linksIn(text)), add = (kind, at, name) => { const k = kind === 'link' ? linkKey(at) || at : low(at); if (!had.has(kind + k)) { had.add(kind + k); r.push({ kind, at, name }); } }; let code = false;
  for (const l of text.split('\n')) {
    if (l.trimStart().startsWith('```')) { code = !code; continue; } if (code || !/[(:]/.test(l)) continue;
    const rest = l.replace(/(!?)\[([^\]]*)\]\(([^)\s]+)\)/g, (_, pic, name, u) => { const f = Md.fileOf(u); if (f) add(pic ? 'pic' : 'file', f, pic ? leafOf(f) : name.replace(/^📎\s*/u, '') || leafOf(f)); else if (!pic && only.has(u)) add('link', u, /^\s*https?:/i.test(name) ? '' : name); return ' '; });
    for (const u of rest.match(/https?:\/\/[^\s<>\]"]+/gi) || []) if (only.has(tidy(u))) add('link', tidy(u), '');
  }
  return r;
}
// 문서에 든 것을 기억해 두고, 글이 바뀌었을 때만 다시 살펴본다
const heldParts = new WeakMap(), partsOf = n => { let k = heldParts.get(n); if (k?.text !== n.text) heldParts.set(n, k = { text: n.text, l: thingsIn(n.text) }); return k.l; };
// 문서마다 들어 있는 문서 링크. 이것도 글이 바뀐 문서만 다시 읽는다. 이 화면에만 있고 파일로 적지 않는다(잠긴 문서의 내용이 남지 않게)
const heldDocs = new WeakMap(), docsOf = n => { let k = heldDocs.get(n); if (k?.text !== n.text) heldDocs.set(n, k = { text: n.text, l: n.locked ? [] : Md.docs(n.text) }); return k.l; };
const bornKey = n => { const d = new Date(n.born); return isNaN(d) ? '' : stamp(d); };
// 이름을 바꿨지만 드라이브에는 아직 다 못 적은 카테고리, 바꾼 차례대로: { old, now, t, due: 차례가 왔었다, copied: 색을 새 이름에도 적었다 }
// store의 cats, colors, notes는 드라이브에 있는 그대로 두고, 화면에는 이것을 거친 이름을 보인다. 그래서 실패하면 여기서 빼기만 하면 된다
const pend = [], moved = (p, c) => c === p.old ? p.now : topOf(c) === p.old ? p.now + SEP + shortOf(c) : c, unmoved = (p, c) => moved({ old: p.now, now: p.old }, c), seenAs = c => pend.reduce((c, p) => moved(p, c), c);
const placeOf = n => { const p = n.going ?? n.name; return pend.length && catOf(p) ? join(seenAs(catOf(p)), leafOf(p)) : p; };   // 화면에 보일 자리. 옮기는 중이면 옮겨 갈 곳
const low = s => s.normalize('NFC').toLowerCase();

class Store {
  notes = []; cats = []; colors = {}; bornMap = {}; alarms = {}; tasks = {}; trashInfo = {}; bin = [];
  files = new Map(); dirs = new Map(); texts = new Map(); pics = new Map();
  prefs = {}; letters = {};   // letters: 그림과 PDF 속 글자(read.js)
  boxes = [];   // 서랍 { id, name, color, sort }, 보이는 차례대로. 둘보다 적으면 서랍을 안 쓰는 것이다
  waiting = new Map();   // 아직 저장 폴더에 못 적은 알람: ID → { was, now }
  unused = () => false;   // 옵션에서 꺼 둔 기능의 문서인지(app.js). 목록에는 안 나오고 파일은 그대로다
  habits = []; habitMap = {}; habitWait = new Map();   // 루틴(habit.js), 드라이브에서 읽은 그대로, 아직 못 적은 것: 항목 → { now } (now가 null이면 지우기)
  onchange = () => { }; onstate = () => { }; token = null; ready = false;
  constructor(drive) { this.drive = drive; pend.length = 0; }

  // ---- 읽기 ----
  // 구글에 쓰는 일과 읽는 일은 모두 한 줄로 세운다
  line = Promise.resolve();
  // 끊겨서 못 마친 이름 바꾸기가 있으면 그것부터 한다. 옛 이름과 새 이름의 폴더가 둘 다 생기지 않게. p: 이번이 제 차례인 이름 바꾸기
  run(job, p) { const go = async () => { if (p) p.due = true; if (pend[0]?.due) await this._settle(); return job(); }; const r = this.line.then(go); this.line = r.catch(() => { }); return r; }

  scan() {
    return this.run(async () => {
      let c; try { c = this.token && await this.drive.changes(this.token); } catch (e) { if (![400, 404, 410].includes(e.code)) throw e; }   // 너무 오래된 표시면 처음부터
      await this._scan(c?.token);
    });
  }
  async poll() {
    return this.run(async () => {
      const c = await this.drive.changes(this.token);
      if (c.any || Date.now() > this.again) await this._scan(c.token); else this.token = c.token;
    });
  }
  // from: 바뀐 것을 어디까지 들었는지. 그 뒤에 바뀐 것은 목록에 아직 없을 수 있어 다음에 다시 듣는다
  // 처음 열 때는 바로 앞에 다른 기기에서 바뀐 것을 들은 적이 없다. 목록이 늦었을 수 있어 1분쯤 뒤에 한 번 더 읽는다
  again = Infinity;
  async _scan(from) {
    const mark = await this.drive.mark(), token = from ?? mark; this.again = this.ready ? this.again > Date.now() ? this.again : Infinity : Date.now() + 60000;
    let all, kids; const isDir = i => i.mimeType === FOLDER, look = async () => {
      all = await this.drive.list(); kids = new Map(); all.sort((a, b) => a.createdTime < b.createdTime ? -1 : a.createdTime > b.createdTime ? 1 : a.id < b.id ? -1 : 1);
      for (const i of all) { const p = i.parents?.[0]; if (p) kids.has(p) ? kids.get(p).push(i) : kids.set(p, [i]); }
      return all.filter(i => isDir(i) && i.appProperties?.thync);
    };
    // 표시(appProperties)가 있는 폴더가 먼저다. 안 보이면 이름으로 찾는다. 둘 이상이면 먼저 만든 것에 모은다
    let roots = await look(); if (roots.length > 1 && await this._gather(roots, kids)) roots = await look();
    const ids = new Set(all.map(i => i.id)), root = roots[0] || all.find(i => isDir(i) && i.name === '싱크메모' && !ids.has(i.parents?.[0]));
    if (!root) { this.token = token; const e = new Error('nofolder'); e.nofolder = true; throw e; }   // token: 다음에 찾을 때 그사이 생긴 폴더를 놓치지 않게
    // 한 폴더는 옛 이름과 새 이름 가운데 한 가지만 쓴다. 섞였으면(바꾸다 끊겼거나, 옛 버전이 새로 만들었으면) 새 이름으로 모은다
    const top = () => kids.get(root.id) || [], modes = () => { const l = top(); this.neu = l.some(i => NewToKey.has(i.name)) || !l.some(i => Ours.includes(i.name)); };
    modes(); if (this.neu && top().some(i => Ours.includes(i.name)) && await this._rename2new(root, kids)) { await look(); modes(); }
    if (this.neu && kids.has(root.id)) top().sort((a, b) => NewToKey.has(b.name) - NewToKey.has(a.name));   // 둘 다 있으면 새 이름의 것을 읽는다
    this.files = new Map(); this.dirs = new Map([['', root]]);
    const walk = (d, at) => {
      for (const i of kids.get(d.id) || []) {
        const p = join(at, at ? i.name : keyName(i.name));
        if (isDir(i)) { if (!this.dirs.has(p)) this.dirs.set(p, i); walk(i, p); }   // 이름이 같은 폴더가 둘이면 먼저 것으로 모아 본다
        else if (i.md5Checksum && !this.files.has(p)) this.files.set(p, i);
      }
    };
    walk(root, '');
    const [colors, born, order, alarms, tasks, info, boxes] = await Promise.all([Names.color, Names.born, Names.order, Names.alarm, Names.tasks, Names.trashInfo, Names.boxes].map(p => this.map(p)));
    this.prefs = await this.map(Names.prefs) ?? this.prefs; this.letters = await this.map(Names.letters) ?? this.letters;
    // 읽지 못한 것(undefined)은 앞서 읽은 것을 그대로 쓴다
    this.colors = colors ?? this.colors; this.bornMap = born ?? this.bornMap; this.alarms = alarms ?? this.alarms; this.tasks = tasks ?? this.tasks; this.trashInfo = info ?? this.trashInfo;
    if (boxes) this._boxes(boxes); this.habitMap = await this.map(Names.habits) ?? this.habitMap; this._lost();
    const at = Array.isArray(order) ? order.map(low) : [];
    const rank = c => { const i = at.indexOf(low(c)); return i < 0 ? 1e9 : i; };
    this.cats = [...this.dirs.keys()].filter(d => d && !d.includes('/') && d !== Names.trash && !/^[.$]/.test(d) && !OURS.includes(d)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'ko'));
    const list = [...this.files].filter(([p, i]) => /\.md$/i.test(p) && ((i.size || 0) <= MaxText || this.notes.some(n => n.id === i.id)) && (!p.includes('/') || this.cats.includes(catOf(p))));
    const gone = [...this.files].filter(([p]) => /\.md$/i.test(p) && catOf(p) === Names.trash);
    await this.each([...list, ...gone], async ([p, i]) => { await this.text(i); });

    const old = new Map(this.notes.map(n => [n.id, n]));
    const next = list.map(([p, i]) => {
      const name = p.slice(0, -3), n = old.get(i.id) || { id: i.id }; old.delete(i.id);
      n.name = name; n.born = this.bornMap[name] || n.born || i.createdTime; n.edited = i.modifiedTime;
      const text = this.texts.get(i.id).text;
      // 여기서 고치는 중인 문서는 덮어쓰지 않는다. 저장할 때 견준다(save).
      if (n.text === undefined || n.text === n.base && !n.fresh) n.text = text, n.base = text, n.md5 = i.md5Checksum;
      return this.dress(n);
    });
    // 드라이브에서 사라졌지만 여기서 고치던 문서와, 아직 올리지 못한 새 문서는 남긴다
    for (const n of old.values()) if (!n.dead && (n.text !== n.base || n.fresh)) { n.id = null; n.base = null; next.push(n); }
    for (const n of this.notes) if (!n.id && !n.dead && !next.includes(n)) next.push(n);
    this.notes = next; this._flux(); for (const n of [...this.notes]) await this._reopen(n);
    this.bin = gone.map(([p, i]) => { const leaf = leafOf(p).slice(0, -3), [from, color, born, look] = (this.trashInfo[leaf] || leaf).split('\n'); return { leaf, from, color: color || null, born: born || null, look: look || null, text: this.texts.get(i.id).text, item: i, path: p }; }).sort((a, b) => a.item.modifiedTime < b.item.modifiedTime ? 1 : -1); this._flux();
    if (!this.ready && this.diary) for (const p of this.diary.get()) if (p?.old && p.now && Date.now() - p.t < 7 * 864e5) { pend.push({ ...p, due: true, cut: false }); this.moving++; }   // 지난번에 못 마친 이름 바꾸기
    this.token = token; this.ready = true; this.changed(); this.findCards();
  }
  // ---- 처음 쓰는 사람 ----
  // 저장 폴더를 만들고 안내 문서(guide: [글, 색])를 넣는다. 반드시 사람이 "처음"이라고 누른 뒤에만 부른다: 폴더가 안 보이는 까닭이 여럿이라(PC용이 드라이브 앱 폴더에 저장하는 경우, 다른 아이디) 혼자 정하면 안 된다
  // 그사이 다른 기기가 만들었으면 그것을 쓴다. 거의 같은 때 둘이 만들었으면 _scan이 먼저 만든 쪽으로 모은다
  begin(guide) {
    return this.run(async () => {
      const again = async () => { const c = await this.drive.changes(this.token); await this._scan(c.token); };
      try { return await again(); } catch (e) { if (!e.nofolder) throw e; }
      const mine = await this.drive.dir('싱크메모', 'root', { thync: 'root' }); await again();
      if (!guide || this.dirs.get('').id !== mine.id || this.notes.length || this.bin.length) return;
      for (const [k, v] of Object.entries(Habit.examples())) this.habitWait.set(k, { now: v });
      const n = this.create('', guide[0]); n.own = guide[1]; try { await this._save(n); } catch (e) { if (e instanceof NeedLogin) throw e; } await this._habits().catch(() => { });   // 못 올렸으면 적던 글처럼 남아 다음에 올라간다
    });
  }
  // 두 기기가 거의 같은 때 처음 시작해서 폴더가 둘이 된 경우. 규칙은 PC용 Cloud.cs의 Merge와 같다. 옮긴 것이 있으면 true
  // 목록은 늦을 수 있으므로 하나씩 지금 모습을 물어보고 옮긴다. 비운 폴더는 한동안 두었다가 치운다: 다른 기기가 아직 거기에 적고 있을 수 있다
  async _gather(roots, kids) {
    const live = []; for (const r of roots) if (await this.drive.find(r.id)) live.push(r);
    let any = live.length < roots.length; for (const r of live.slice(1)) any = await this._pour(r, live[0], kids) || any; return any;
  }
  async _pour(from, to, kids) {
    const left = kids.get(from.id) || [], isDir = i => i.mimeType === FOLDER, key = i => (isDir(i) ? '/' : '') + low(keyName(i.name)), have = new Map(); let any = false;
    for (const i of kids.get(to.id) || []) if (!have.has(key(i))) have.set(key(i), i);
    if (!left.length && Date.now() - Date.parse(from.createdTime) > 6e5) { await this.drive.trash(from.id); return true; }
    for (const x of left) {
      const i = await this.drive.find(x.id); if (i?.parents?.[0] !== from.id) continue;
      let was = have.get(key(i)); if (was && !isDir(i)) was = await this.drive.find(was.id);
      if (!was) have.set(key(i), await this.drive.move(i, i.name, to.id));
      else if (isDir(i)) { any = await this._pour(i, was, kids) || any; continue; }
      else if (was.md5Checksum === i.md5Checksum) await this.drive.trash(i.id);
      else if (/\.json$/i.test(i.name)) {   // 색, 만든 시각처럼 함께 쓰는 파일은 합친다. 둘 다 있는 것은 먼저 만든 쪽
        await this._blend(was, i);
      } else {
        const [, base, ext] = /^(.*?)(\.[^.]*)?$/s.exec(i.name); let name, k = 1; do name = base + ' (다른 기기 내용)' + (k > 1 ? ' ' + k : '') + (ext || ''), k++; while (have.has(low(name)));
        have.set(low(name), await this.drive.move(i, name, to.id));
      }
      any = true;
    }
    return any;
  }
  // i의 내용을 was에 더하고 i를 치운다. 둘 다 있는 것은 was의 것, 설정만 나중에 고친 쪽
  async _blend(was, i) {
    let a, b; try { a = JSON.parse(await this.text(was)); b = JSON.parse(await this.text(i)); } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
    if (a && b && Array.isArray(a) === Array.isArray(b)) {
      const had = Array.isArray(a) && new Set(a.map(v => JSON.stringify(v))); let all = had ? [...a, ...b.filter(v => !had.has(JSON.stringify(v)))] : { ...b, ...a };
      if (had && all.length && all.every(o => o?.Time)) all = all.sort((x, y) => x.Time < y.Time ? 1 : -1).slice(0, 50);   // 수정기록은 새것부터 50개
      if (keyName(was.name) === Names.prefs) for (const k in b) if (a[k] && b[k]?.t > a[k].t) all[k] = b[k];
      const m = await this.drive.put(JSON.stringify(all), { id: was.id, type: 'application/json' }); Object.assign(was, { md5Checksum: m.md5Checksum, modifiedTime: m.modifiedTime });
    }
    await this.drive.trash(i.id);
  }
  // 저장 폴더의 프로그램 파일 이름을 새 이름으로. 파일은 그대로 두고 이름만 바꾸므로 다른 기기는 옮긴 것으로 안다. 새 이름이 이미 있으면 거기에 합친다. 한 것이 있으면 true
  async _rename2new(root, kids) {
    const isDir = i => i.mimeType === FOLDER, l = kids.get(root.id) || [], now = new Map(l.filter(i => NewToKey.has(i.name)).map(i => [i.name, i])); let any = false;
    for (const x of l.filter(i => Ours.includes(i.name))) {
      const i = await this.drive.find(x.id), to = newName(x.name); if (i?.parents?.[0] !== root.id || i.name !== x.name) continue;   // 목록이 늦었을 뿐 이미 바뀌었다
      let was = now.get(to); if (was) was = await this.drive.find(was.id);
      if (!was) { now.set(to, await this.drive.move(i, to, root.id)); any = true; }
      else if (isDir(i)) any = await this._pour(i, was, kids) || any;
      else { if (was.md5Checksum === i.md5Checksum) await this.drive.trash(i.id); else await this._blend(was, i); any = true; }
    }
    return any;
  }
  // 사용자가 옵션에서 골랐을 때. 하나라도 바뀌면 나머지는 _scan이 이어서 한다
  unify() {
    return this.run(async () => {
      const kids = new Map(); for (const i of await this.drive.list()) { const p = i.parents?.[0]; if (p) kids.has(p) ? kids.get(p).push(i) : kids.set(p, [i]); }
      await this._rename2new(this.dirs.get(''), kids); await this._scan();
    });
  }
  neu = true;
  realName(p) { return !catOf(p) && this.neu && Ours.includes(p) ? newName(p) : leafOf(p); }
  async each(list, job) { let k = 0; await Promise.all(Array.from({ length: 8 }, async () => { while (k < list.length) await job(list[k++]); })); }
  async text(i) {
    const had = this.texts.get(i.id); if (had && had.md5 === i.md5Checksum) return had.text;
    const text = Md.norm(await (await this.drive.blob(i.id)).text()); this.texts.set(i.id, { md5: i.md5Checksum, text }); return text;
  }
  async map(p) {
    const i = this.files.get(p); if (!i) return p === Names.order ? [] : {};
    try { return JSON.parse(await this.text(i)); } catch (e) { if (e instanceof SyntaxError) return undefined; throw e; }
  }
  // 색과 별표를 문서에 입힌다
  dress(n) {
    n.own = this.colors[n.name]; n.star = +this.colors[n.name + '*star'] || 0; n.look = this.colors[n.name + '*look'] || null; n.important = !!this.colors[n.name + '*important']; n.every = !!this.colors[n.name + '*every']; n.todo = n.born in this.tasks;
    n.locked = Md.locked(n.text);
    return n;
  }
  changed() { this.byDoc = null; this.rings(); this.customs(); this.onchange(); }

  // ---- 문서끼리 연결(docs-format.md): 만든 시각으로 먼저 찾아서, 제목이나 카테고리가 바뀌어도 이어진다 ----
  docAt(d, label = '') {
    if (!this.byDoc) {
      const m = this.byDoc = { born: new Map(), name: new Map(), leaf: new Map() }, put = (k, key, n) => { if (key) k.has(key) ? k.get(key).push(n) : k.set(key, [n]); };
      for (const n of this.notes) if (!n.dead) { put(m.born, bornKey(n), n); put(m.name, low(n.name), n); put(m.leaf, low(leafOf(n.name)), n); }
    }
    const m = this.byDoc, same = d.born && m.born.get(d.born) || [], one = l => l?.length === 1 ? l[0] : null; if (same.length === 1) return same[0];
    const pick = same.length ? k => same.filter(n => k(n)) : null; if (pick) return pick(n => low(n.name) === low(d.name))[0] || one(pick(n => low(leafOf(n.name)) === low(label))) || null;   // 만든 시각이 같은 문서가 여럿
    if (d.born && this.binAt(d)) return null;   // 같은 이름의 다른 문서로 잘못 가지 않게
    return m.name.get(low(d.name))?.[0] || one(m.leaf.get(low(leafOf(d.name)))) || null;
  }
  binAt(d) { return d.born ? this.bin.find(t => t.born && bornKey(t) === d.born) || null : null; }
  // 이 문서를 연결한 문서들. 최근에 고친 것부터
  backs(n) { return this.notes.filter(x => x !== n && !x.dead && !x.locked && docsOf(x).some(d => this.docAt(d, d.label) === n)).sort((a, b) => a.edited < b.edited ? 1 : -1); }
  // 연결할 문서의 만든 시각을 폴더에 적어 두어, 어느 기기에서나 같은 시각으로 찾게 한다
  bornFor(n) { return bornKey(n) || (n.born = stamp(new Date())); }
  pin(n) { return this.run(async () => { if (n.id && !n.dead && !this.bornMap[n.name]) this.bornMap = await this.edit(Names.born, d => { d[n.name] ||= this.bornFor(n); }); }); }

  // ---- 알람: 이 화면에 먼저 맞추고, 저장 폴더에는 쓸 수 있을 때 적는다 ----
  rings() {
    const all = { ...this.alarms }; for (const [id, w] of this.waiting) if (w.now) all[id] = w.now; else delete all[id];
    this.ringing = Object.entries(all).map(([id, v]) => Alarm.read(id, v)).filter(Boolean);
    for (const n of this.notes) n.alarm = null;
    for (const a of this.ringing) if (a.todo == null) { const n = this.homeOf(a); if (n && !n.alarm) n.alarm = a; }
  }
  // 알람을 맞춘 문서. 이름이 바뀐 문서도 찾을 수 있게 만든 시각을 먼저 본다
  homeOf(a) { const same = a.born ? this.notes.filter(n => n.born === a.born) : []; return same.length === 1 ? same[0] : (same.length ? same : this.notes).find(n => low(n.name) === low(a.name)); }
  // 할일에 맞춘 알람의 할일과 문서(PC의 TodoOf). 구글에서 받은 것이 있으면 그것을, 없으면 문서의 글을 본다. 끝냈거나 없는 할일이면 null이고, 완료를 취소하면 다시 살아난다
  todoOf(a) {
    const home = this.homeOf(a), got = this.todoIn?.(a, home); if (got !== undefined) return got && !got.t.done ? { a, ...got } : null;
    const t = home && !home.locked && TodoText.parse(home.text, []).todos.find(t => t.title === a.title); return t && !t.done ? { a, n: home, t } : null;
  }
  _put(id, now, force) { const w = this.waiting.get(id); this.waiting.set(id, { was: w ? w.was : this.alarms[id], now, force: force || w?.force }); }
  setAlarm(n, a) {   // a: { due, repeat, day }, 끄면 null
    const old = n.alarm; if (old && !a) this._put(old.id, null, true);
    if (a) this._put(old?.id || crypto.randomUUID().replace(/-/g, ''), Alarm.write({ ...a, name: n.name, born: n.born, snooze: null }), true);
    this.changed(); return this.run(async () => { if (a && n.id && !this.bornMap[n.name]) this.bornMap = await this.edit(Names.born, d => { d[n.name] ||= n.born; }); await this._alarms(); });
  }
  // 울린 알람을 확인하거나(반복이면 다음 차례로) 10분 뒤로 미룬다
  answer(a, later) {   // a는 하나이거나 여럿
    const now = new Date();
    for (const x of [a].flat()) this._put(x.id, later ? Alarm.write({ ...x, snooze: new Date(+now + 6e5) }) : x.repeat ? Alarm.write({ ...x, snooze: null, due: Alarm.next(x.due, x.repeat, x.day, now) }) : null);
    this.changed(); return this.saveAlarms();
  }
  saveAlarms() { return this.run(() => this._alarms()); }
  async _alarms() {
    const list = [...this.waiting]; if (!list.length) return;
    // 울린 것에 답하는 사이에 다른 기기가 먼저 확인했거나 고쳤으면 그쪽을 따른다
    this.alarms = await this.edit(Names.alarm, d => { for (const [id, w] of list) if (w.force || d[id] === w.was) { if (w.now) d[id] = w.now; else delete d[id]; } });
    for (const [id, w] of list) if (this.waiting.get(id) === w) this.waiting.delete(id);
    this.changed();
  }
  // ---- 루틴(habit.js): 알람처럼 이 화면에 먼저 맞추고, 저장 폴더에는 쓸 수 있을 때 항목마다 적는다 ----
  customs() { const all = { ...this.habitMap }; for (const [k, w] of this.habitWait) if (w.now == null) delete all[k]; else all[k] = w.now; this.habits = Habit.all(all); }
  setHabits(o) { for (const [k, v] of Object.entries(o)) this.habitWait.set(k, { now: v }); this.changed(); return this.saveHabits(); }
  dropHabit(id) { const mine = k => k === 'h:' + id || k === 'z ' + id || k.startsWith(id + ' '); for (const k of [...Object.keys(this.habitMap), ...this.habitWait.keys(), 'h:' + id]) if (mine(k)) this.habitWait.set(k, { now: null }); this.changed(); return this.saveHabits(); }
  saveHabits() { return this.run(() => this._habits()); }
  async _habits() {
    const list = [...this.habitWait]; if (!list.length) return;
    this.habitMap = await this.edit(Names.habits, d => Store.putHabits(d, list));
    for (const [k, w] of list) { if (this.habitWait.get(k) === w) this.habitWait.delete(k); if (w.now == null) this.habitSure.delete(k); else this.habitSure.set(k, { now: w.now, t: Date.now() }); } this.changed();
  }
  // 두 기기가 똑같은 순간에 적으면 먼저 적은 쪽이 통째로 덮일 수 있다. 방금 적은 것이 파일에서 사라졌으면 한 번 더 적는다
  habitSure = new Map();
  _lost() {
    let any = false; for (const [k, w] of this.habitSure) { const id = k.startsWith('h:') ? '' : k.startsWith('z ') ? k.slice(2) : k.split(' ')[0]; if (Date.now() - w.t > 6e5) this.habitSure.delete(k); else if (id && !(k in this.habitMap) && 'h:' + id in this.habitMap && !this.habitWait.has(k)) { this.habitWait.set(k, { now: w.now }); any = true; } }
    if (any) setTimeout(() => this.saveHabits().catch(() => { }));
  }
  // 지운 루틴은 그사이 다른 기기가 적은 체크까지 지우고, 다른 기기가 지운 루틴은 여기서 체크한 것 때문에 되살아나지 않게 한다
  static putHabits(d, list) {
    const gone = new Set(list.filter(([k, w]) => k.startsWith('h:') && w.now == null).map(([k]) => k.slice(2))); for (const [k, w] of list) if (w.now == null) delete d[k]; else d[k] = w.now;
    for (const k of Object.keys(d)) { const id = k.startsWith('h:') ? k.slice(2) : k.startsWith('z ') ? k.slice(2) : k.slice(0, k.indexOf(' ')); if (gone.has(id)) delete d[k]; }
  }
  // 카테고리의 색('/')이나 아이콘('/*icon'). 이름을 바꾸는 중이면 옛 이름에 적힌 것이 먼저다
  catLook(c, k) { const at = [c]; for (let i = pend.length; i--;) at.unshift(unmoved(pend[i], at[0])); return at.map(a => this.colors[a + k]).find(v => v); }
  catColor(c) { return c ? this.catLook(c, '/') || (topOf(c) ? this.catLook(topOf(c), '/') : null) || null : null; }
  colorOf(name, own) { return own && own !== 'cat' ? own : this.catColor(catOf(name)) || (isLoose(catOf(name)) ? 'gray' : 'yellow'); }
  icon(c) { const v = this.catLook(c, '/*icon'); try { return v ? String.fromCodePoint(...v.split('-').map(h => parseInt(h, 16))) + (v.includes('-') ? '' : '\uFE0F') : null; } catch { return null; } }
  seen() { return pend.length ? this.cats.map(seenAs) : this.cats; }   // 화면에 보일 카테고리. 드라이브에 있는 그대로는 cats
  tree() { return this._tree(this.seen()); }
  _tree(l = this.cats) { const tops = []; for (const c of l) { if (isLoose(c)) continue; const t = topOf(c) || c; if (!tops.includes(t)) tops.push(t); } return tops.flatMap(t => [t, ...l.filter(c => topOf(c) === t)]); }
  readOnly(n) { return n.locked && !n.key || n.todo; }

  // ---- 쓰기 ----
  async dirId(p) {
    if (this.dirs.has(p)) return this.dirs.get(p).id;
    const d = await this.drive.dir(this.realName(p), await this.dirId(catOf(p))); this.dirs.set(p, d); if ((p === VoiceCat || isLoose(p)) && !this.cats.includes(p)) this.cats.push(p);
    // PC용은 이 표시가 없는 images, files를 카테고리로 볼 수 있다
    if (p === 'images' || p === 'files') this.files.set(p + '/' + Names.mark, await this.drive.put('싱크메모가 문서에 붙인 그림과 파일을 모아 두는 폴더예요. 이 파일은 지우지 마세요.\r\n', { name: Names.mark, parent: d.id, type: 'application/octet-stream' }));
    return d.id;
  }
  async write(p, data, type) {
    const had = this.files.get(p), i = await this.drive.put(data, had ? { id: had.id, type } : { name: this.realName(p), parent: await this.dirId(catOf(p)), type });
    this.files.set(p, i); if (typeof data === 'string') this.texts.set(i.id, { md5: i.md5Checksum, text: Md.norm(data) }); return i;
  }
  // 여러 기기가 함께 쓰는 파일: 가장 새 내용을 받아 그 항목만 고친다. 읽지 못하면 덮어쓰지 않는다.
  async edit(p, change, empty = {}) {
    let had = this.files.get(p), d = empty; if (!had && p === leafOf(p) && this.drive.named) { const at = await this.dirId(''), now = Ours.includes(p) && newName(p); had = now && await this.drive.named(now, at); if (had) this.neu = true; else had = await this.drive.named(p, at); if (had) this.files.set(p, had); }   // 다른 기기가 방금 만들었을 수 있다. 두 벌이 되지 않게 새로 만들기 전에 물어본다
    if (had) {
      const now = await this.drive.find(had.id);
      if (now) { this.files.set(p, now); d = JSON.parse(await this.text(now)); } else this.files.delete(p);
    }
    const was = JSON.stringify(d); d = await change(d) || d;
    if (JSON.stringify(d) !== was) await this.write(p, JSON.stringify(d), 'application/json');
    return d;
  }
  async shift(from, to) {   // 파일을 옮긴다
    const i = this.files.get(from); if (!i) return;
    const old = this.files.get(to); if (old && old.id !== i.id) await this.drive.trash(old.id);
    const m = await this.drive.move(i, leafOf(to), await this.dirId(catOf(to))); this.files.delete(from); this.files.set(to, m); return m;
  }
  free(want, self) {
    const has = n => [...this.files.keys()].some(p => low(p) === low(n + '.md')) && low(n) !== low(self || '') || this.notes.some(o => !o.id && !o.dead && o.name !== self && low(o.name) === low(n));
    let n = want; for (let i = 2; has(n); i++) n = want + ' ' + i; return n;
  }
  // 아직 아무것도 적지 않은 새 문서. given: 고른 태그처럼 처음부터 넣어 준 글
  // 이 주소를 이미 저장한 문서. 여럿이면 가장 최근에 고친 것. 휴지통과 잠긴 문서는 보지 않는다
  savedAt(url, but) { const k = linkKey(url); return k ? this.notes.filter(n => n !== but && !n.locked && !n.dead && linksIn(n.text).some(u => linkKey(u) === k)).sort((a, b) => a.edited < b.edited ? 1 : -1)[0] || null : null; }
  blank(n) { return !n.id && (!n.text.trim() || n.text === n.given); }
  create(cat, text = '', name = '') {   // name: 첫 줄 대신 쓸 제목
    if (cat === VoiceCat && !isVoice({ text })) cat = '';
    const d = new Date(), two = x => String(x).padStart(2, '0');
    const base = name && Md.sanitize(name) || Md.title(text) || `메모 ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
    let at = d; while (this.notes.some(n => bornKey(n) === stamp(at))) at = new Date(+at + 1000);   // 만든 시각으로 알아보므로 겹치지 않게 한다
    const n = this.dress({ id: null, name: this.free(join(cat, base)), text, base: null, born: stamp(at), edited: d.toISOString() });
    this.notes.push(n); this.changed(); return n;
  }

  // 기본 템플릿을 폴더마다 한 번만 넣는다. 색상 파일의 표시가 없으면 제 이름표를 적고, 잠시 뒤에도 제 것이 남아 있을 때만 넣는다(여러 기기가 같은 때 열어도 하나만). 규칙은 docs-format.md
  // mem: 이 기기가 기억하는 것 { get, set }. 끝났으면 true
  async starters(mem, wait = 4000) {
    let my = mem.get(); const now = this.colors[StartKey]; if (now && (my.done || now !== my.tag)) { if (!my.done) mem.set({ tag: now, done: true }); return true; }
    if (!now) { if (!my.tag) mem.set(my = { tag: crypto.randomUUID().replace(/-/g, '').slice(0, 12) }); await this.run(async () => { this.colors = await this.edit(Names.color, d => { d[StartKey] ||= my.tag; }); }); if (my.done) return true; }
    await new Promise(k => setTimeout(k, wait));
    return this.run(async () => {
      this.colors = await this.edit(Names.color, () => { }); if (!this.colors[StartKey]) return false; if (this.colors[StartKey] !== my.tag) { mem.set({ tag: this.colors[StartKey], done: true }); return true; }
      mem.set({ ...my, done: true }); await this.dirId(TplCat); if (!this.cats.includes(TplCat)) { this.cats.push(TplCat); await this._order(); }
      const made = Starters.filter(([name]) => { const at = low(join(TplCat, name)); return !this.notes.some(n => low(n.name) === at) && !this.bin.some(t => low(t.from) === at); }).map(([name, born, text]) => { const n = this.create(TplCat, text, name); n.born = born; return n; });
      for (const n of made) await this._save(n); this.changed(); return true;
    });
  }
  save(n) { return this.run(() => this._save(n)); }
  async _save(n) {
    await this._seal(n); if (n.dead || n.text === n.base || n.todo) return;
    const text = n.text;
    if (n.id) {
      const now = await this.drive.find(n.id);
      if (!now) { n.id = null; n.base = null; this.files.delete(n.name + '.md'); }   // 다른 곳에서 지웠지만 여기서 고쳤으면 고친 쪽을 남긴다
      else if (now.md5Checksum !== n.md5) {
        const theirs = await this.text(now);
        if (n.locked) return this._saveLocked(n, now, theirs);
        if (Md.locked(theirs)) throw Object.assign(new Error('이 문서는 다른 기기에서 잠겼어요. 여기서 고친 내용은 올리지 않았어요.'), { stop: true });
        if (theirs.trim() && !Md.sameText(theirs, text) && !Md.sameText(theirs, n.base || '')) await this.copy(n, theirs);
      }
    }
    if (!n.id) {
      if (this.blank(n)) return;   // 빈 새 문서는 올리지 않는다
      const temp = Temp.test(leafOf(n.name)), t = temp && Md.title(text);
      const name = this.free(t ? join(catOf(n.name), t) : n.name, n.name); n.name = name;
      await this.edit(Names.born, d => { d[name] = n.born; });   // 만든 시각과 색을 먼저 적어, PC에 뜰 때 맞아 있게 한다
      if (n.own || n.look) await this._paint(name, n);
      const i = await this.write(name + '.md', text, 'text/markdown'); n.id = i.id; n.md5 = i.md5Checksum; n.edited = i.modifiedTime;
    } else {
      if (n.base != null && !n.kept) { await this.keep(n.name, n.base, n.edited); n.kept = true; }
      this.files.set(n.name + '.md', this.files.get(n.name + '.md') || { id: n.id });
      const i = await this.write(n.name + '.md', text, 'text/markdown'); n.md5 = i.md5Checksum; n.edited = i.modifiedTime;
    }
    n.follow ||= n.base != null && Md.title(n.base) !== Md.title(text) || Temp.test(leafOf(n.name));
    n.base = text; this.dress(n); this.changed(); this.findCards();
  }
  // ---- 할일 문서: 무엇을 보여 줄지는 구글할일 파일에 적고, 글은 구글에서 받은 것으로 다시 적는다(tasks.js) ----
  makeTodo(link, want, text) {
    return this.run(async () => {
      let t = Date.now(); while (stamp(new Date(t)) in this.tasks || this.notes.some(n => n.born === stamp(new Date(t)))) t += 1000;   // 만든 시각으로 알아보므로 겹치지 않게 한다
      const born = stamp(new Date(t)), name = this.free(want); this.tasks = await this.edit(Names.tasks, d => { d[born] = link; }); this.bornMap = await this.edit(Names.born, d => { d[name] = born; });
      const i = await this.write(name + '.md', text, 'text/markdown'), n = this.dress({ id: i.id, name, text, base: text, md5: i.md5Checksum, born, edited: i.modifiedTime }); this.notes.push(n); this.changed(); return n;
    });
  }
  linkTodo(n, link, want) { return this.run(async () => { this.tasks = await this.edit(Names.tasks, d => { d[n.born] = link; }); if (!n.dead && !Md.isTitle(leafOf(n.name), want)) await this._rename(n, join(catOf(n.name), want)); this.changed(); }); }
  unlinkTodo(n) { return this.run(async () => { this.tasks = await this.edit(Names.tasks, d => { delete d[n.born]; }); this.dress(n); this.changed(); }); }
  drawTodo(n, make) {
    return this.run(async () => {
      const now = !n.dead && n.id && await this.drive.find(n.id); if (!now) return; const had = await this.text(now), text = make(had); let i = now;
      if (text !== had) { this.files.set(n.name + '.md', now); i = await this.write(n.name + '.md', text, 'text/markdown'); } n.text = n.base = text; n.md5 = i.md5Checksum; n.edited = i.modifiedTime; this.dress(n); this.changed();
    });
  }
  async copy(n, text) {
    const name = this.free(n.name + ' (다른 기기 내용)'); await this.edit(Names.born, d => { d[name] = stamp(new Date()); });
    const i = await this.write(name + '.md', text, 'text/markdown'); this.notes.push(this.dress({ id: i.id, name, text, base: text, md5: i.md5Checksum, born: this.bornMap[name] || stamp(new Date()), edited: i.modifiedTime })); this.onstate('다른 기기에서도 고친 문서라 둘 다 남겼어요.');
  }
  // 고치기 전 내용을 수정기록에 남긴다 (문서마다 50개, PC용과 같은 파일)
  keep(name, text, time) {
    if (!text.trim()) return;
    return this.edit(Names.history + '/' + name + '.json', d => [{ Text: text, Time: stamp(new Date(time)) }, ...d].filter((o, i, a) => a.findIndex(x => x.Time === o.Time && x.Text === o.Text) === i).sort((a, b) => a.Time < b.Time ? 1 : -1).slice(0, 50), []);
  }
  async history(n) { const i = this.files.get(Names.history + '/' + n.name + '.json'); return i ? JSON.parse(await this.text(await this.drive.find(i.id) || i)) : []; }

  // 고치기를 마쳤을 때: 첫 줄을 고쳤으면 파일 이름도 따라 바꾼다
  finish(n) { return this.run(async () => { await this._save(n); n.kept = false; await this._follow(n); this.findCards(); }); }
  async _follow(n) {
    if (n.dead || !n.id || !n.follow) return;
    const t = Md.title(n.text); if (t && !Md.isTitle(leafOf(n.name), t)) await this._rename(n, join(catOf(n.name), t)); n.follow = false;
  }
  async _rename(n, want) {
    const old = n.name, name = this.free(want, old); if (name === old) return;
    const { own, star, look, important, every } = n;
    await this.shift(old + '.md', name + '.md'); n.name = name;
    if (n.key) n.plain = Md.fixLinks(n.plain, catOf(name));
    if (catOf(old) !== catOf(name) && !n.locked) {
      const t = Md.fixLinks(n.text, catOf(name)); if (t !== n.text) { n.text = n.base = t; const i = await this.write(name + '.md', t, 'text/markdown'); n.md5 = i.md5Checksum; }
    }
    await this.all(this.shift(`${Names.history}/${old}.json`, `${Names.history}/${name}.json`), this.edit(Names.born, d => { d[name] = d[old] || n.born; delete d[old]; }).then(d => { this.bornMap = d; }),
      (own || star || look || important || every) && this.edit(Names.color, d => { if (own) d[name] = own; if (star) d[name + '*star'] = String(star); if (look) d[name + '*look'] = look; if (important) d[name + '*important'] = '1'; if (every) d[name + '*every'] = '1'; for (const k of ['', '*star', '*look', '*important', '*every']) delete d[old + k]; }).then(d => { this.colors = d; }));
    this.dress(n); this.changed();
  }
  move(n, cat) {
    if (cat === VoiceCat && catOf(placeOf(n)) !== cat && !isVoice(n)) return Promise.reject(new Error(NotVoice));
    const going = join(cat, leafOf(n.name)), end = () => { if (n.going === going) delete n.going; };
    return this.quick(() => { if (!n.todo) n.going = going; }, async () => {
      if (n.todo || n.dead || catOf(n.name) === cat) return end();
      if (!n.id) { n.name = this.free(join(cat, leafOf(n.name))); this.dress(n); return end(); }
      await this._save(n); await this._follow(n);
      const follow = n.own && n.own !== 'cat' && this.catColor(cat) && !this.catColor(catOf(n.name));
      await this._rename(n, join(cat, leafOf(n.name)));
      if (follow) await this._color(n.name, 'cat');
      end(); this.notes.forEach(x => this.dress(x));
    }, end);
  }
  color(n, c) {
    const again = () => this.notes.forEach(x => this.dress(x));
    return this.quick(() => { n.own = c || undefined; }, async () => { if (!n.id) { n.own = c; this.colors[n.name] = c; } else await this._color(n.name, c); again(); }, again);
  }
  // 꾸미기(종이와 장식): 색상 파일의 "문서 이름*look". 아무것도 안 골랐으면 줄을 지운다
  look(n, v) {
    const again = () => this.notes.forEach(x => this.dress(x));
    return this.quick(() => { n.look = v || null; }, async () => { const v = n.look, k = n.name + '*look'; if (!n.id) { if (v) this.colors[k] = v; else delete this.colors[k]; } else await this._color(k, v); again(); }, again);
  }
  async _paint(name, n) { this.colors = await this.edit(Names.color, d => { if (n.own) d[name] = n.own; if (n.look) d[name + '*look'] = n.look; }); }
  async _color(key, c) { this.colors = await this.edit(Names.color, d => { if (c) d[key] = c; else delete d[key]; }); }
  star(some, on) {   // 문서 하나나 여럿. on이 없으면 지금과 반대로
    const l = [].concat(some).filter(n => n.id); if (!l.length) return; on ??= !l[0].star; const go = l.filter(n => !!n.star !== on); if (!go.length) return; const again = () => this.notes.forEach(x => this.dress(x));
    return this.quick(() => { for (const n of go) n.star = on ? Math.max(0, ...this.notes.map(x => x.star || 0)) + 1 : 0; }, async () => {
      const list = this.notes.filter(x => x.star && !go.includes(x)).sort((a, b) => a.star - b.star); if (on) list.push(...go);
      this.colors = await this.edit(Names.color, d => { for (const k of Object.keys(d)) if (k.endsWith('*star')) delete d[k]; list.forEach((x, i) => d[x.name + '*star'] = String(i + 1)); }); again();
    }, again);
  }

  // 중요 표시: 붉은 테두리. 별과 달리 차례는 바꾸지 않는다
  important(some, on) {
    const l = [].concat(some).filter(n => n.id); if (!l.length) return; on ??= !l[0].important; const again = () => this.notes.forEach(x => this.dress(x));
    return this.quick(() => { for (const n of l) n.important = on; }, async () => { this.colors = await this.edit(Names.color, d => { for (const n of l) if (!n.dead) if (on) d[n.name + '*important'] = '1'; else delete d[n.name + '*important']; }); again(); }, again);
  }

  // ---- 잠금: 파일과 수정기록에는 늘 암호문만 적는다. 열어 둔 문서에만 key(열쇠), ring, plain(풀린 글)이 있고 닫으면 지운다 ----
  // 비밀번호를 바꿨으면 폴더의 열쇠 파일에 적힌 것이 나중 것이다
  async keys() { const d = await this.map(Names.lock) || {}, r = {}; for (const [id, v] of Object.entries(d)) try { const k = JSON.parse(v); if (k.id === id) r[id] = k; } catch { } return r; }
  // 문서와 잠금 파일 가운데 한쪽에만 마스터 상자가 있으면 있는 것을 쓴다
  _late(r, all) { const late = all[r.id], box = Lock.boxOf(r); if (!late) return Lock.bare(r); if (!box || Lock.boxOf(late)) return Lock.bare(late); return Lock.bare({ ...late, ...(late.rk && !late.rk.startsWith('M1.') ? { mk: box } : { rk: box }) }); }
  async ringFor(n) { const r = Lock.ring(n.text); return r && this._late(r, await this.keys()); }
  // ---- 마스터: 이 기기가 믿는 것(비밀번호를 한 번 맞게 적은 것)과 그 항목의 사본을 vault에 기억한다. vault: { get(), set(v) } ----
  vault = { v: {}, get() { return this.v; }, set(v) { this.v = v; } };
  known(m) { const k = this.vault.get()[m.mid]; return k && k.n === m.pub ? { mid: m.mid, n: k.n } : null; }
  trust(who, m) { this.vault.set({ ...this.vault.get(), [who.mid]: { n: who.n, copy: m } }); }
  saveMaster(m) { return this.run(() => this.edit(Names.lock, d => { d['master:' + m.mid] = JSON.stringify(m); })); }
  // 잠금 파일의 마스터들. 앞의 것이 지금 것이다. 파일에서 없어졌거나 다른 것으로 바뀌었거나 예전 것으로 돌아갔으면 사본으로 다시 적는다
  async masters() {
    const all = Lock.masters(await this.map(Names.lock)), v = this.vault.get(), gone = Object.values(v).map(k => k.copy).filter(c => c && !all.some(m => m.mid === c.mid && m.pub === c.pub && !((m.t || '') < (c.t || '')))); if (gone.length) { for (const m of gone) await this.saveMaster(m); return Lock.masters(await this.map(Names.lock)); }
    for (const m of all) if (this.known(m) && JSON.stringify(v[m.mid].copy) !== JSON.stringify(m)) this.trust({ mid: m.mid, n: m.pub }, m); return all;
  }
  async _keepRing(r) { if (r.own !== 1) await this.edit(Names.lock, d => { d[r.id] = JSON.stringify(Lock.bare(r)); }); }
  async open(n, key) {   // 열쇠로 연다. 안 풀리면 false
    const text = n.text, t = await Lock.open(text, key); if (t == null) return false;
    n.ring = await this.ringFor(n); n.key = key; n.plain = Md.fixLinks(t, catOf(n.name)); n.fresh = false; n.shown = text; return true;
  }
  forget(n) { n.key?.fill(0); n.key = n.ring = n.plain = n.shown = null; n.fresh = false; }
  // 다른 기기가 고친 암호문을 받았으면 같은 열쇠로 풀어 둔다. 안 풀리면 다시 잠긴다
  async _reopen(n) { if (n.key && !n.fresh && n.text !== n.shown && !(n.locked && await this.open(n, n.key))) this.forget(n); }
  async _seal(n) {
    while (n.key && n.fresh) {
      const p = n.plain, t = await Lock.seal(p, n.ring, n.key, leafOf(n.name)); if (t.length > Lock.Most) throw new Error('잠긴 문서가 너무 길어서 저장하지 못했어요. 방금 적은 것을 다른 메모로 옮겨 주세요.');
      n.text = n.shown = t; n.fresh = n.plain !== p;
    }
  }
  // 다른 기기에서도 바뀐 잠긴 문서: 비밀번호만 바뀌었으면 그 열쇠로 다시 싸고, 글도 바뀌었으면 둘 다 남긴다
  async _saveLocked(n, now, theirs) {
    const r = Lock.ring(theirs), mine = Lock.ring(n.text), before = Lock.ring(n.base || '');
    if (r && mine && r.id === mine.id) { const late = this._late(r, await this.keys()); n.text = Lock.rewrap(n.text, late); if (n.key) { n.ring = Lock.bare(late); n.shown = n.text; } }
    if (!r || r.data !== before?.data) await this.copy(n, theirs);
    if (r) n.base = theirs; n.md5 = now.md5Checksum; return this._save(n);
  }
  // 아래 일은 드라이브의 문서가 우리가 아는 것과 같을 때만 한다. 다르면 다른 기기의 글을 잃을 수 있다
  async _still(n) { await this._save(n); await this._follow(n); const i = n.id && await this.drive.find(n.id); if (!i || i.md5Checksum !== n.md5) throw new Error('다른 기기에서 방금 고친 문서예요. 잠시 뒤에 다시 해 주세요.'); }
  async _swap(n, text) { const i = await this.write(n.name + '.md', text, 'text/markdown'); n.text = n.base = text; n.md5 = i.md5Checksum; n.edited = i.modifiedTime; n.kept = false; this.dress(n); }
  async _past(n, f) { const p = `${Names.history}/${n.name}.json`; if (this.files.has(p)) await this.edit(p, async d => { const o = []; for (const x of d) o.push({ ...x, Text: await f(x.Text) ?? x.Text }); return o; }, []); }
  // 버전 관리에 남은 잠그기 전 글도 지운다. 못 지웠으면 false
  async _wipe(n) { try { for (const p of [n.name + '.md', `${Names.history}/${n.name}.json`]) { const i = this.files.get(p); if (i) await this.drive.dropOld?.(i.id); } return true; } catch (e) { if (e instanceof NeedLogin) throw e; return false; } }
  lock(n, ring, key) {   // 버전 관리의 옛 글까지 지웠으면 true
    return this.run(async () => {
      await this._still(n); const was = n.text, leaf = leafOf(n.name); if (n.locked) return true; await this._keepRing(ring);
      await this._swap(n, await Lock.seal(was, ring, key, leaf)); await this._past(n, t => Md.locked(t) ? t : Lock.seal(t, ring, key, leaf, true));
      // 이 문서에만 있던 링크의 카드도 지운다. 어떤 사이트를 적어 두었는지 보이지 않게
      const other = new Set(this.notes.filter(x => x !== n && !x.locked).flatMap(x => [...Md.urls(x.text)]));
      for (const u of Md.urls(was)) if (!other.has(u)) { const p = await this.cardFile(u), f = this.files.get(p); this.cards.delete(u); if (f) { await this.drive.trash(f.id); this.files.delete(p); } }
      const clean = await this._wipe(n); this.changed(); return clean;
    });
  }
  // 연 문서를 살핀다: 예전 버전이나 다른 기기의 기록과 합쳐져 잠기지 않은 옛 글이 남아 있으면 잠근다. 열 때마다 살핀다
  async heal(n) {
    const { ring } = n, key = n.key.slice(), m = (await this.masters())[0], who = m && this.known(m);
    return this.run(async () => {
      if (n.locked && (await this.history(n)).some(x => !Md.locked(x.Text))) { await this._past(n, t => Md.locked(t) ? t : Lock.seal(t, ring, key, leafOf(n.name), true)); await this._wipe(n); }
      // 지금의 마스터에 이어지지 않은 문서면 잇는다. 글은 그대로다
      if (who && n.key && Lock.midOf(n.ring) !== who.mid) {
        await this._still(n); const r = n.key && Lock.ring(n.text)?.id === n.ring.id && await Lock.link(n.ring, key, who);
        if (r && n.key) { await this._keepRing(r); await this._swap(n, Lock.rewrap(n.text, r)); if (n.key) { n.ring = r; n.shown = n.text; } }
      }
      key.fill(0);
    });
  }
  unlock(n) {
    return this.run(async () => {
      await this._still(n); if (!n.key) throw new Error('문서를 다시 열어 주세요.'); const key = n.key.slice();
      await this._swap(n, n.plain); await this._past(n, t => Md.locked(t) ? Lock.open(t, key) : t); this.forget(n); key.fill(0); this.changed(); this.findCards();
    });
  }
  rekey(n, ring, key) {   // 연 문서를 다른 열쇠로 다시 잠근다
    return this.run(async () => {
      await this._still(n); if (!n.key) throw new Error('문서를 다시 열어 주세요.'); const from = n.key.slice(), leaf = leafOf(n.name); await this._keepRing(ring);
      await this._swap(n, await Lock.seal(n.plain, ring, key, leaf)); await this._past(n, async t => { const p = Md.locked(t) ? await Lock.open(t, from) : t; return p == null ? t : Lock.seal(p, ring, key, leaf, true); }); this.forget(n); from.fill(0); this.changed();
    });
  }
  // 새로 정한 비밀번호를 열쇠 파일과 잠긴 문서들에 적는다. 글은 그대로다. 공통 비밀번호는 열쇠 파일의 것이 나중 것이라 문서 몇 개를 못 고쳐도 열린다
  newPassword(ring) {
    return this.run(async () => {
      await this._keepRing(ring);
      for (const n of this.notes.filter(n => n.locked && n.id && Lock.ring(n.text)?.id === ring.id)) try {
        await this._still(n); const t = Lock.rewrap(n.text, ring); if (t !== n.text) await this._swap(n, t); if (n.key) { n.ring = Lock.bare(ring); n.shown = n.text; }
      } catch (e) { if (ring.own === 1 || e instanceof NeedLogin) throw e; }
      this.changed();
    });
  }

  // ---- 휴지통 ----
  // 구글에 여러 번 물어야 해서 몇 초가 걸린다. 화면은 먼저 바꾸고(show) 드라이브에는 뒤에서 적는다. 못 적었으면 화면을 되돌린다(undo)
  flux = new Map(); moving = 0;   // 드라이브에 아직 다 못 적은 것: 파일 ID → { note: 되살리는 문서, t: 휴지통에 넣는 것 }. 둘 다 없으면 완전히 지우는 것
  async quick(show, job, undo) {
    this.moving++; show(); this.changed();
    try { return await this.run(job); } catch (e) { undo(); throw e; } finally { this.moving--; this.changed(); }
  }
  // 드라이브를 새로 읽는 사이에도 먼저 바꾼 화면이 되돌아가지 않게 한다
  _flux() {
    for (const [id, f] of this.flux) {
      this.notes = this.notes.filter(n => n.id !== id || n === f.note); this.bin = this.bin.filter(t => t.item.id !== id);
      if (f.note && !this.notes.includes(f.note)) this.notes.push(f.note); if (f.t) this.bin.unshift(f.t);
    }
  }
  async all(...jobs) { const bad = (await Promise.allSettled(jobs)).find(r => r.status === 'rejected'); if (bad) throw bad.reason; }   // 서로 다른 파일이라 함께 보내도 되는 것
  throw(some) {   // 문서 하나나 여럿. 여럿이면 함께 쓰는 파일은 한 번만 고친다
    const l = [].concat(some).map(n => { const t = { leaf: leafOf(n.name), from: n.name, color: n.own || null, look: n.look || null, born: n.born, text: n.text, item: this.files.get(n.name + '.md') || { id: n.id }, path: null, old: n }; return { n, t, f: { t }, done: false }; });
    const end = x => { if (this.flux.get(x.n.id) === x.f) this.flux.delete(x.n.id); }, all = l.map(x => x.n);
    return this.quick(() => { this.notes = this.notes.filter(x => !all.includes(x)); for (const x of l) if (x.n.id) { this.flux.set(x.n.id, x.f); this.bin.unshift(x.t); } }, async () => {
      for (const { n } of l) if (n.id) await this._save(n);
      const go = l.filter(x => x.n.id && !x.n.dead), ids = new Set(go.map(x => x.n.id)), used = new Set([...this.files.keys()].map(low)); this.notes = this.notes.filter(x => !ids.has(x.id) || this.flux.get(x.id)?.note === x); if (!go.length) return;
      for (const x of go) {
        const leaf = leafOf(x.n.name), at = v => low(`${Names.trash}/${v}.md`); x.name = x.n.name; x.leaf = leaf; for (let i = 1; used.has(at(x.leaf)); i++) x.leaf = leaf + ' ' + stamp(new Date()).replace('T', ' ').replace(/[:Z]/g, '') + (i > 1 ? ' ' + i : ''); used.add(at(x.leaf));
      }
      this.trashInfo = await this.edit(Names.trashInfo, d => { for (const { n, leaf, name } of go) d[leaf] = [name, n.own || '', n.born, ...n.look ? [n.look] : []].join('\n'); }); await this.dirId(Names.trash);
      let bad; await this.each(go, async x => {
        const { n, t, leaf, name } = x; try {
          const i = await this.shift(name + '.md', `${Names.trash}/${leaf}.md`); x.done = true; n.dead = true;
          if (i) Object.assign(t, { leaf, from: name, color: n.own || null, text: n.text, path: `${Names.trash}/${leaf}.md`, item: i }); else this.bin = this.bin.filter(x => x !== t);   // 그사이 다른 기기가 지웠다
          end(x);
        } catch (e) { bad ||= e; }
      });
      const past = x => `${Names.history}/${x.name}.json`, old = go.filter(x => x.done && this.files.has(past(x))); if (old.length) await this.dirId(`${Names.history}/${Names.trash}`);
      await this.all(this.each(old, x => this.shift(past(x), `${Names.history}/${Names.trash}/${x.leaf}.json`)), this.edit(Names.born, d => { for (const x of go) if (x.done) delete d[x.name]; }).then(d => { this.bornMap = d; }), go.some(x => x.done && (x.n.look || x.n.every)) && this.edit(Names.color, d => { for (const x of go) if (x.done) { delete d[x.name + '*look']; delete d[x.name + '*every']; } }).then(d => { this.colors = d; }));
      if (bad) throw bad;
    }, () => { for (const x of l) if (!x.done && x.n.id) { end(x); this.bin = this.bin.filter(t => t !== x.t); if (!this.notes.includes(x.n)) this.notes.push(x.n); } }).then(() => { for (const { n } of l) n.dead = true; });
  }
  restore(t, to) {   // to: 되살릴 카테고리. 없으면 있던 곳. 아직 보내는 중이면(path 없음) 제 파일이 이름을 쓰고 있어, 빈 이름은 차례가 왔을 때 찾는다
    if (to === VoiceCat && !isVoice(t)) return Promise.reject(new Error(NotVoice));
    const was = catOf(t.from), lost = was.includes(BOX) && !boxOf(was) && !this.cats.includes(was) ? was.slice(was.indexOf(BOX) + BOX.length) : null;   // 그사이 없앤 서랍에 있던 문서는 첫 서랍으로
    if (lost != null) to ??= lost === LooseName ? '' : lost;
    const id = t.item.id, want = to == null ? t.from : join(to, leafOf(t.from)), name = t.path ? this.free(want) : want, text = Md.locked(t.text) ? t.text : Md.fixLinks(t.text, catOf(name));
    const n = this.dress({ id, name, text, base: text, md5: t.item.md5Checksum, born: t.born || t.item.createdTime, edited: t.item.modifiedTime }), f = { note: n }; n.own = t.color || n.own; n.look = t.look || null; let done = false;
    const end = () => { if (this.flux.get(id) === f) this.flux.delete(id); }, away = () => { this.notes = this.notes.filter(x => x !== n); };
    return this.quick(() => { this.bin = this.bin.filter(x => x.item.id !== id); this.notes.push(n); this.flux.set(id, f); }, async () => {
      if (!t.path) { end(); return away(); }   // 휴지통에 넣는 일이 안 되어 원래 문서가 돌아와 있다
      const name = n.name = this.free(n.name);
      if (t.born) this.bornMap = await this.edit(Names.born, d => { d[name] = t.born; });
      if (t.color || t.look) await this._paint(name, { own: t.color, look: t.look });
      const i = await this.shift(t.path, name + '.md'); if (!i) { end(); away(); throw new Error('휴지통에서 이 문서를 찾지 못했어요. 다른 기기에서 지웠을 수 있어요.'); } done = true; n.md5 = i.md5Checksum;
      if (text !== t.text) { const w = await this.write(name + '.md', text, 'text/markdown'); n.md5 = w.md5Checksum; }
      end(); this.dress(n);
      await this.all(this.shift(`${Names.history}/${Names.trash}/${t.leaf}.json`, `${Names.history}/${name}.json`), this.edit(Names.trashInfo, d => { delete d[t.leaf]; }).then(d => { this.trashInfo = d; }));
    }, () => { if (done || !this.notes.includes(n)) return end(); end(); this.bin.unshift(t); if (n.text === n.base) away(); else { n.id = null; n.base = null; } });   // 그사이 고친 글은 새 문서로 남긴다
  }
  purge(list) {
    const ids = list.map(t => t.item.id), f = {}, done = new Set(), end = () => { for (const id of ids) if (this.flux.get(id) === f) this.flux.delete(id); };
    return this.quick(() => { this.bin = this.bin.filter(t => !ids.includes(t.item.id)); for (const id of ids) this.flux.set(id, f); }, async () => {
      const l = list.filter(t => t.path); await this.each(l, async t => { await this.drive.trash(t.item.id); done.add(t); this.files.delete(t.path); const p = `${Names.history}/${Names.trash}/${t.leaf}.json`, h = this.files.get(p); if (h) { await this.drive.trash(h.id); this.files.delete(p); } });
      this.trashInfo = await this.edit(Names.trashInfo, d => { for (const t of l) delete d[t.leaf]; }); end();
    }, () => { end(); this.bin.unshift(...list.filter(t => t.path && !done.has(t))); });
  }

  // ---- 카테고리 ----
  async _order() { await this.edit(Names.order, () => this._tree().filter(c => this.cats.includes(c)), []); }
  addCat(name, top, box = '') {
    return this.run(async () => {
      const c = top ? top + SEP + name : inBox(box, name); if (!top && name === LooseName) throw new Error('이 이름은 싱크메모가 쓰고 있어요.'); if (c === VoiceCat) throw new Error('음성 메모 칸은 Google Tasks 아래에 이미 있어요.'); if (this.cats.some(x => low(x) === low(c))) throw new Error('같은 이름의 카테고리가 있어요.');
      await this.dirId(c); this.cats.push(c); await this._order(); this.changed(); return c;
    });
  }
  // 카테고리들의 이름을 바꾼다. to: 옛 이름 → 새 이름. 어디서 끊겨도 색과 아이콘이 남게: 먼저 새 이름에도 적고, 폴더를 바꾸고, 그다음에 옛 이름을 지운다. 다시 불러도 남은 것만 한다
  // 폴더가 없이 서브만 있는 위 카테고리도 색과 아이콘은 있어, 폴더가 아니라 적힌 이름을 보고 옮긴다
  async _moveCats(to, p = {}) {
    const go = this._tree().filter(c => to(c) !== c), H = Names.history + '/', had = k => k.includes('/') && to(catOf(k)) !== catOf(k), both = async f => this.all(this.edit(Names.born, f).then(d => { this.bornMap = d; }), this.edit(Names.color, f).then(d => { this.colors = d; }));
    if (this.cats.some(c => to(c) !== c && this.cats.some(x => !go.includes(x) && low(x) === low(to(c))))) throw new Error('같은 이름의 카테고리가 있어요.');
    await both(m => { for (const k of Object.keys(m)) if (had(k)) { const now = to(catOf(k)) + '/' + leafOf(k); if (!p.copied || !(now in m)) m[now] = m[k]; } }); if (p.old) { p.copied = true; this._note(); }
    const named = c => { for (const n of this.notes) if (catOf(n.name) === c) n.name = join(to(c), leafOf(n.name)); };
    const one = async (at, c) => {
      const d = this.dirs.get(at + c); this.dirs.set(at + to(c), await this.drive.move(d, to(c), d.parents[0])); this.dirs.delete(at + c);
      for (const m of [this.files, this.dirs]) for (const [k, v] of [...m]) if (k.startsWith(at + c + '/')) { m.delete(k); m.set(at + to(c) + k.slice((at + c).length), v); }
      if (!at) { this.cats = this.cats.map(x => x === c ? to(c) : x); named(c); }
    };
    const l = [...this.dirs.keys()].map(k => k.startsWith(H) ? [H, k.slice(H.length)] : ['', k]).filter(([, c]) => c && !c.includes('/') && to(c) !== c); while (l.length) await this.all(...l.splice(0, 6).map(x => one(...x)));
    for (const n of [...this.notes]) if (to(catOf(n.name)) !== catOf(n.name)) named(catOf(n.name));   // 열어만 두고 아직 적지 않은 새 문서. 옛 이름으로 두면 적을 때 옛 카테고리가 되살아난다
    await both(m => { for (const k of Object.keys(m)) if (had(k) && !this.dirs.has(catOf(k))) delete m[k]; });
    if (!p.old) for (const c of go) this.onmoved?.(c, to(c));
  }
  // 이름 바꾸기. 화면은 바로 바뀌고 드라이브에는 뒤에서 적는다. 끊기면 새 이름인 채로 두었다가 다시 이어질 때 마저 한다
  renameCat(old, name) {
    const now = topOf(old) ? topOf(old) + SEP + name : inBox(boxOf(old), name), no = t => Promise.reject(new Error(t)), all = this.tree(); if (now === old) return Promise.resolve();
    if (!topOf(old) && name === LooseName) return no('이 이름은 싱크메모가 쓰고 있어요.'); if (now === '템플릿') return no("'템플릿'은 싱크메모가 쓰는 이름이에요."); if (now === VoiceCat) return no('음성 메모 칸은 Google Tasks 아래에 이미 있어요.');
    if (all.some(x => low(x) === low(now) && x !== old)) return no('같은 이름의 카테고리가 있어요.');
    const p = { old, now, t: Date.now() }; pend.push(p); this.moving++; this._note(); for (const c of all) if (moved(p, c) !== c) this.onmoved?.(c, moved(p, c)); this.changed();
    return this.run(() => { }, p).finally(() => this.changed());
  }
  // diary: 앱이 꺼져도 남게 이 기기에 적어 두는 곳. 연습용에는 없다
  _note() { this.diary?.set(pend); }
  async _settle() {
    for (let p; (p = pend[0])?.due;) {
      let why = null;
      try {
        if (p.cut) { await this._scan(); p.cut = false; }   // 끊긴 사이에 다른 기기가 바꾼 것을 먼저 본다
        await this._moveCats(c => moved(p, c), p); await this._order(); }
      catch (e) {
        if (e instanceof NeedLogin || e instanceof DriveError && (!e.code || (e.code === 429 || e.code >= 500) && (p.tries = (p.tries || 0) + 1) < 20)) { p.cut = true; this._note(); throw e; }
        if (!p.again) { p.again = true; await this._scan(); continue; }   // 다른 기기에서 그사이 지웠거나 바꿨을 수 있다. 다시 읽고 한 번 더 해 본다
        why = e;
      }
      if (why) {   // 안 되는 것이면 옛 이름으로 돌아간다. 새 이름에 적어 둔 색은 치운다
        for (const c of this._tree()) if (moved(p, c) !== c) this.onmoved?.(moved(p, c), c);
        const has = this._tree(), tidy = m => { for (const k of Object.keys(m)) if (k.includes('/') && unmoved(p, catOf(k)) !== catOf(k) && !has.includes(catOf(k))) delete m[k]; };
        if (p.copied) try { this.bornMap = await this.edit(Names.born, tidy); this.colors = await this.edit(Names.color, tidy); } catch { }
        this.onstate(`'${shortOf(p.old)}' 카테고리의 이름을 바꾸지 못했어요. ${why.message}`);
      }
      pend.shift(); this.moving--; this._note(); this.notes.forEach(x => this.dress(x)); this.changed();
    }
  }
  // 카테고리를 top 안에(''이면 밖으로), before 앞에(없으면 맨 뒤에) 놓는다. 새 이름을 돌려준다
  putCat(cat, top, before) {
    return this.run(async () => {
      const now = top ? top + SEP + shortOf(cat) : inBox(boxOf(cat), shortOf(cat)), all = this._tree(), subs = c => all.filter(x => topOf(x) === c);
      if (top && (top === cat || topOf(top) || subs(cat).length)) throw new Error('서브 카테고리가 있는 카테고리는 다른 카테고리 안에 넣을 수 없어요.'); if (now !== cat && all.some(c => low(c) === low(now))) throw new Error('같은 이름의 카테고리가 있어요.');
      const mine = [cat, ...subs(cat)], l = all.filter(c => !mine.includes(c)); let at = before == null ? -1 : l.indexOf(before); if (at < 0) at = top && l.includes(top) ? l.indexOf(top) + 1 + subs(top).filter(c => c !== cat).length : l.length;
      l.splice(at, 0, ...mine); this.cats = [...l.filter(c => this.cats.includes(c)), ...this.cats.filter(isLoose)];   // 폴더가 없는 위 카테고리는 빼고
      if (now !== cat) { for (const n of this.notes) await this._save(n); await this._moveCats(c => c === cat ? now : topOf(c) === cat ? now + SEP + shortOf(c) : c); }
      await this._order(); if (now !== cat) await this._scan(); this.changed(); return now;
    });
  }
  // 카테고리를 없앤다. 안의 문서는 미분류로, 서브 카테고리는 밖으로 나온다.
  dropCat(cat) {
    return this.run(async () => {
      for (const n of this.notes) await this._save(n);
      const box = boxOf(cat); for (const c of this.cats.filter(c => topOf(c) === cat)) { let s = inBox(box, shortOf(c)), k = 2; while (this.cats.includes(s)) s = inBox(box, shortOf(c) + ' ' + k++); await this._moveCats(x => x === c ? s : x); }
      if (this.cats.includes(cat)) {
        for (const n of this.notes.filter(n => catOf(n.name) === cat)) await this._rename(n, join(inBox(box, ''), leafOf(n.name)));
        const left = [...this.files.keys(), ...this.dirs.keys()].some(p => p.startsWith(cat + '/')); if (left) throw new Error('카테고리 안에 다른 파일이 있어 없애지 않았어요. 문서는 미분류로 옮겼어요.');
        await this.drive.trash(this.dirs.get(cat).id); this.cats = this.cats.filter(c => c !== cat);
      }
      await this.edit(Names.color, d => { delete d[cat + '/']; delete d[cat + '/*icon']; });
      await this._order(); await this._scan();
    });
  }
  // ---- 서랍 ---- 파일: { 서랍: "보이는 이름\n색\n차례\n정렬" }. 첫 서랍은 ''
  _boxes(d) {
    this.boxes = Object.entries(d).filter(([, v]) => typeof v === 'string').map(([id, v]) => { const [name, color, at, sort] = v.split('\n'); return { id, name: name || id || '기본', color: color || 'blue', at: +at || 0, sort: [0, 1, 2].includes(+sort) ? +sort : 0 }; }).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    if (this.boxes.length && !this.boxes.some(b => !b.id)) this.boxes.unshift({ id: '', name: '기본', color: 'blue', at: -1, sort: 0 });
    knownBoxes.clear(); for (const b of this.boxes) if (b.id) knownBoxes.add(b.id);
  }
  _editBoxes(change) { return this.edit(Names.boxes, change).then(d => this._boxes(d)); }
  static boxLine(b) { return [b.name, b.color, b.at, b.sort || 0].join('\n'); }
  // 서랍을 새로 만드는 곳은 여기 하나다(유료화할 때 여기서 막는다). first: 처음 만들 때 지금 메모가 들어갈 서랍의 이름
  addBox(name, color, first) {
    return this.run(async () => {
      let id = name.replace(/[»›]/g, ' ').replace(/ +/g, ' ').trim(); const base = id; if (!id) throw new Error('서랍의 이름을 적어 주세요.');
      await this._editBoxes(d => {
        if (!d['']) d[''] = Store.boxLine({ name: first || '기본', color: 'blue', at: 0 });
        for (let i = 2; Object.keys(d).some(k => low(k) === low(id)) || this.cats.some(c => low(c).startsWith(low(id + BOX))); i++) id = base + ' ' + i;
        d[id] = Store.boxLine({ name, color, at: Math.max(...Object.values(d).map(v => +v.split('\n')[2] || 0)) + 1 });
      });
      this.changed(); return id;
    });
  }
  // 이름, 색, 차례, 정렬. 폴더는 그대로 두고 보이는 것만 바꾼다. list: [{ id, name?, color?, at?, sort? }]
  setBoxes(list) { return this.run(async () => { await this._editBoxes(d => { for (const b of list) if (d[b.id]) { const [name, color, at, sort] = d[b.id].split('\n'); d[b.id] = Store.boxLine({ name, color, at, sort, ...b }); } }); this.changed(); }); }
  // 서랍을 없앤다. 안의 것은 모두 첫 서랍으로. 이름이 같은 카테고리는 합친다
  dropBox(id) {
    return this.run(async () => {
      if (!id) throw new Error('첫 서랍은 없앨 수 없어요.'); for (const n of this.notes) await this._save(n);
      for (const c of this._tree().filter(c => boxOf(c) === id && !topOf(c))) await this._sendCat(c, '', true);
      const rest = inBox(id, ''); if (this.cats.includes(rest)) await this._pourCat(rest, '');
      if (this.cats.some(c => boxOf(c) === id)) { await this._order(); await this._scan(); throw new Error('서랍 안에 다른 파일이 있어 없애지 않았어요. 문서는 첫 서랍으로 옮겼어요.'); }
      await this._editBoxes(d => { delete d[id]; }); await this._order(); await this._scan();
    });
  }
  // 카테고리를 서브까지 통째로 다른 서랍에. 같은 이름이 있으면 { clash }로 알리고, merge면 합친다
  sendCat(cat, box, merge) {
    return this.run(async () => {
      for (const n of this.notes) await this._save(n); const r = await this._sendCat(cat, box, merge); if (r.clash) return r; await this._order(); await this._scan(); return r;
    });
  }
  async _sendCat(cat, box, merge) {
    const now = inBox(box, shortOf(cat)), mine = [cat, ...this.cats.filter(c => topOf(c) === cat)], there = this._tree(); if (low(now) === low(cat)) return { now };
    if (!merge && there.some(c => low(c) === low(now))) return { clash: shortOf(cat) };
    for (const c of mine) { const to = c === cat ? now : now + SEP + shortOf(c), had = this.cats.find(x => low(x) === low(to)), into = there.find(x => low(x) === low(to));
      // 합칠 때 색과 아이콘은 받는 쪽의 것. 받는 쪽에 없으면 가져간다
      if (into) this.colors = await this.edit(Names.color, d => { for (const k of ['/', '/*icon']) { if (d[c + k] && !d[into + k]) d[into + k] = d[c + k]; delete d[c + k]; } });
      if (had) await this._pourCat(c, had); else await this._moveCats(x => x === c ? to : x); }
    return { now };
  }
  // 한 카테고리의 문서를 모두 다른 카테고리로 옮기고 빈 폴더를 치운다. 남은 파일이 있으면 폴더를 둔다
  async _pourCat(from, to) {
    for (const n of this.notes.filter(n => catOf(n.name) === from)) if (n.id) await this._rename(n, join(to, leafOf(n.name))); else { n.name = this.free(join(to, leafOf(n.name))); this.dress(n); }
    if ([...this.files.keys(), ...this.dirs.keys()].some(p => p.startsWith(from + '/'))) return;
    const d = this.dirs.get(from); if (d) { await this.drive.trash(d.id); this.dirs.delete(from); } this.cats = this.cats.filter(c => c !== from); await this.edit(Names.color, d => { delete d[from + '/']; delete d[from + '/*icon']; });
  }
  // 문서를 복사한다. 만든 시각은 새로 정하고(문서를 알아보는 값), 알람과 별은 복사하지 않는다. 그림과 첨부파일은 같은 파일을 함께 가리킨다. 잠긴 문서는 잠긴 채로
  copyTo(some, cat) {
    return this.run(async () => {
      const made = []; for (const n of [].concat(some)) {
        if (n.todo || n.dead) continue; await this._save(n); if (!n.id) continue; if (cat === VoiceCat && !isVoice(n)) throw new Error(NotVoice);
        let at = new Date(); while (this.notes.some(x => bornKey(x) === stamp(at))) at = new Date(+at + 1000); const born = stamp(at), name = this.free(join(cat, leafOf(n.name))), text = n.locked ? n.text : Md.fixLinks(n.text, cat);
        this.bornMap = await this.edit(Names.born, d => { d[name] = born; }); if (n.own || n.look || n.important) this.colors = await this.edit(Names.color, d => { if (n.own) d[name] = n.own; if (n.look) d[name + '*look'] = n.look; if (n.important) d[name + '*important'] = '1'; });
        const i = await this.write(name + '.md', text, 'text/markdown'), c = this.dress({ id: i.id, name, text, base: text, md5: i.md5Checksum, born, edited: i.modifiedTime }); this.notes.push(c); made.push(c);
      }
      this.changed(); return made;
    });
  }
  // 모든 서랍에서 보이기: 메모는 한 장이고, 어느 서랍을 보든 나온다
  every(n, on) { if (!n.id) return Promise.resolve(); const again = () => this.notes.forEach(x => this.dress(x)); return this.quick(() => { n.every = on; }, async () => { await this._color(n.name + '*every', on ? '1' : null); again(); }, again); }
  // 서랍 box를 볼 때 이 문서가 나오는지. '*'는 모두 보기. 할일, 음성 메모, 템플릿은 서랍이 함께 쓴다
  inView(n, box) { if (this.unused(n)) return false; const c = catOf(placeOf(n)); return box === '*' || n.every || n.todo || c === VoiceCat || topOf(c) === VoiceCat || c === TplCat || boxOf(c) === box; }
  catIcon(cat, name) { return this.run(async () => { await this._color(cat + '/*icon', name); this.changed(); }); }
  catColorSet(cat, c) { return this.run(async () => { await this._color(cat + '/', c); this.notes.forEach(x => this.dress(x)); this.changed(); }); }

  // 화면 설정: { 이름: { v: 값, t: 바꾼 시각 } }. 이름마다 늦게 바꾼 쪽이 이기고, 모르는 이름은 그대로 둔다
  savePrefs(some) { return this.run(async () => { this.prefs = await this.edit(Names.prefs, d => { for (const [k, p] of Object.entries(some)) if (!d[k] || p.t > d[k].t) d[k] = p; }); }); }

  // ---- 링크 카드: 주소마다 파일 하나(.싱크메모 링크/주소의 SHA1.json). PC용이나 스크랩 단추가 적어 둔 것을 읽는다 ----
  cards = new Map(); oncards = () => { };
  async cardFile(url) { const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(url.replaceAll('%28', '(').replaceAll('%29', ')'))); return `${Names.links}/${[...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')}.json`; }
  async findCards() {
    if (this.finding) return; this.finding = true; let any = false;
    try {
      const want = new Set(); for (const n of this.notes) if (!n.locked) for (const u of Md.urls(n.text)) if (!this.cards.has(u)) want.add(u);
      await this.each([...want], async u => {
        const f = this.files.get(await this.cardFile(u)); if (!f) return;
        try { const i = JSON.parse(await this.text(f)); if (i?.Title) { this.cards.set(u, i); any = true; } } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
      });
    } catch { } finally { this.finding = false; }   // 못 읽은 것은 다음에 맞출 때 다시 읽는다
    if (any) this.oncards(); this.nameScraps();   // 이미 아는 주소를 또 붙였을 수 있으니 늘 본다
  }
  saveCard(url, i) { this.cards.set(url, i); return this.run(async () => { await this.write(await this.cardFile(url), JSON.stringify({ Image: i.Image || null, Text: i.Text || '', Title: i.Title }), 'application/json'); }); }
  // 주소만 넣은 문서는 첫 줄이 사이트 이름이나 주소이다. 카드로 제목을 알게 되면 바꾼다. 사람이 적은 제목은 그대로 두고, 고치는 중이면 다음에 한다.
  static named(text, cardOf) {
    const ls = text.split('\n'), at = ls.findIndex(l => l.trim()); if (at < 0) return text;
    const [, pre, first] = /^(#{1,6} +)?(.*)$/.exec(ls[at].trim()), bare = l => { const k = Md.lone(l), i = k && (!k.label || /^\s*https?:/i.test(k.label)) && cardOf(k.url); return i && i.Title && !/^https?:/i.test(i.Title) ? { t: i.Title, url: k.url } : null; };
    const top = bare(first); if (top) { ls[at] = (pre || '') + Store.link(top.t, top.url); return ls.join('\n'); }
    if (!pre) return text; const site = first.replace(/\\/g, '');
    for (const u of Md.urls(text)) {
      const i = cardOf(u); let host; try { host = new URL(u).hostname; } catch { } if (host !== site || !i?.Title || /^https?:/i.test(i.Title)) continue;
      ls[at] = Md.write([{ kind: 'head', pre, segs: [{ t: i.Title }] }]); return ls.map(l => { const k = l.includes(u) && bare(l); return k && k.url === u ? Store.link(k.t, u) : l; }).join('\n');
    }
    return text;
  }
  nameScraps() {
    for (const n of this.notes) {
      if (n.locked || n.todo || !n.id || n.text !== n.base || this.busy(n) || !n.text.includes('://')) continue;
      const t = Store.named(n.text, u => this.cards.get(u)); if (t !== n.text) { n.text = t; this.finish(n).catch(() => { }); }
    }
  }
  busy = () => false;
  static link(t, u) { return t ? `[${t.replace(/\[/g, '(').replace(/\]/g, ')').replace(/\s+/g, ' ')}](${u.replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/\s/g, '%20')})` : u; }

  // ---- 그림과 첨부파일 ----
  fileOf(p) { return this.files.get(p) || this.files.get(p.replace(/^images/, '포스트잇_이미지').replace(/^files/, '싱크메모_첨부파일')) || this.files.get(p.replace(/^포스트잇_이미지/, 'images').replace(/^싱크메모_첨부파일/, 'files')); }
  async blobOf(p) {
    const i = this.fileOf(p);
    return i ? this.drive.blob(i.id) : null;
  }
  thumbs = new Map();   // 빠른보기의 작은 그림
  async thumb(p) {
    if (this.thumbs.has(p)) return this.thumbs.get(p); const b = await this.blobOf(p); if (!b) return null; let out = new Blob([b], { type: b.type?.startsWith('image/') ? b.type : /\.png$/i.test(p) ? 'image/png' : 'image/jpeg' });
    try { const i = await createImageBitmap(out), k = Math.min(1, 360 / Math.min(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.min(i.width * k, 1200)); c.height = Math.max(1, Math.min(i.height * k, 1200)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, i.width * k, i.height * k); i.close(); out = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .82)) || out; } catch { return null; }
    const u = URL.createObjectURL(out); this.thumbs.set(p, u); return u;
  }
  async pic(p) {
    if (!/\.(png|jpe?g|gif|bmp|webp)$/i.test(p)) return null;
    if (this.pics.has(p)) return this.pics.get(p);
    const b = await this.blobOf(p); if (!b) return null;
    const type = { png: 'image/png', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' }[p.split('.').pop().toLowerCase()] || 'image/jpeg';
    const u = URL.createObjectURL(new Blob([b], { type })); this.pics.set(p, u); return u;
  }
  attach(file) {   // 올리고 문서에 적을 글을 돌려준다. 앞의 ../ 는 넣는 쪽에서 맞춘다
    return this.run(async () => {
      const ext0 = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/bmp': '.bmp' }[file.type], pic = !!ext0, e = ext0 || (/\.[^.]+$/.exec(file.name) || [''])[0];
      const two = x => String(x).padStart(2, '0'), d = new Date(), dir = pic ? 'images' : 'files';
      const base = pic ? `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`
        : file.name.slice(0, file.name.length - e.length).replace(/[\x00-\x1f\\/:*?"<>|]/g, ' ').slice(0, 80).trim() || '파일';
      let n = base + e; for (let k = 2; [...this.files.keys()].some(p => low(p) === low(dir + '/' + n)); k++) n = base + (pic ? '-' + k : ' (' + k + ')') + e;
      await this.write(dir + '/' + n, file, file.type || 'application/octet-stream');
      return pic ? `![이미지](images/${n})` : `[📎 ${n.replace(/\[/g, '(').replace(/\]/g, ')')}](files/${Md.escFile(n)})`;
    });
  }
}
