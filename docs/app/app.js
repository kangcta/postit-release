// 화면: 로그인, 전체보기, 문서 칸, 스크랩. 저장은 store.js, 글은 md.js와 editor.js가 맡는다.
{
const $ = document.getElementById('app'), esc = Md.esc;
const svg = (n, s = 20) => `<svg viewBox="0 0 ${n === 'AddBold' || n === 'ClipSmall' ? 16 : 20} ${n === 'AddBold' || n === 'ClipSmall' ? 16 : 20}" style="width:${s}px;height:${s}px" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
const h = (tag, a = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (k in e && k !== 'style' && k !== 'list') e[k] = v; else if (v != null && v !== false) e.setAttribute(k, v);
  e.append(...kids.flat().filter(k => k != null && k !== false)); return e;
};
// 달력의 화살표 사이에 두는 "오늘" 단추: 이번 달로 돌아온다
const toNow = click => h('button', { className: 'toNow', title: '오늘로 가기', type: 'button', onclick: click }, '오늘');
const ib = (icon, tip, click, cls = '') => h('button', { className: 'ib ' + cls, title: tip, ariaLabel: tip, type: 'button', onclick: click, html: svg(icon) });

// 화면을 켜자마자 카드를 그릴 수 있어 여기에 둔다. 줄이 있는 종이에서는 모든 줄이 한 줄 높이(ROW)의 배수다(style.css의 .ruled). 그림, 표, 카드가 든 줄은 아래를 비워 배수로 맞춘다
const ROW = 27, fitRow = new ResizeObserver(l => { for (const l1 of new Set(l.map(x => x.target.closest('.ruled .l')))) if (l1) { const row = l1.closest('.v') ? CardRow : ROW; l1.style.marginBottom = ''; const over = l1.getBoundingClientRect().height % row; if (over > .5 && over < row - .5) l1.style.marginBottom = row - over + 'px'; } });
const CardRow = 20, papers1 = new Map(), paperCss = (p, c, row) => { const k = p + c[0]; if (!papers1.has(k)) papers1.set(k, Paper.css(p, c, row)); return papers1.get(k); };

// 화면 설정(Prefs)은 저장 폴더의 "싱크메모 설정.json"에 PC용과 함께 두어 어느 기기에서나 같게 하고(docs-format.md), 이 브라우저에도 남겨 로그인하기 전부터 쓴다.
// email, whose(누구의 설정인지), wait(드라이브에 아직 못 적은 것과 바꾼 시각)는 이 브라우저에만 둔다. 메모 내용은 남기지 않는다.
const SKey = 'thync-view', Prefs = { dark: false, rows: false, sort: 0, raw: false, fold: false, side: true, days: true, quiet: false, noPreview: false, noDup: false, noTasks: false, noHabits: false, scrapCat: '', tagsShut: false, catsHid: false, catsShut: [], folds: [], spellSkip: [], habitShut: '', month: false, monthHide: '' }, set = { ...Prefs, email: '', whose: '', wait: {}, last: {}, spell: false, spellLive: false };   // spell, spellLive: 맞춤법 검사를 쓰는지. 자료를 받은 기기에서만 되므로 이 브라우저에만 둔다
const PrefName = { dark: 'dark', rows: 'titles', sort: 'sort', raw: 'mdEdit', fold: 'menuShut', side: 'side', days: 'daysFold', quiet: 'alarmQuiet', noPreview: 'noPreview', noDup: 'noDupCheck', noTasks: 'noTasks', noHabits: 'noHabits', scrapCat: 'webScrapCat', tagsShut: 'tagsShut', catsHid: 'catListShut', catsShut: 'catsShut', folds: 'folds', spellSkip: 'spellSkip', habitShut: 'habitShut', month: 'calendar', monthHide: 'calendarHide' }, turn = (k, v) => k === 'days' ? !v : v;   // 파일에는 PC용의 이름과 뜻으로 적는다
try { Object.assign(set, JSON.parse(localStorage.getItem(SKey))); } catch { }
const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);   // catsShut과 folds는 배열이라 늘 새로 만들어 바꾼다
let last = { ...set }, prefTimer = 0;
const hold = () => { try { localStorage.setItem(SKey, JSON.stringify(set)); } catch { } };
const keep = () => {
  if (store && !demo) for (const k in Prefs) if (!alike(set[k], last[k])) {   // 시계가 늦은 기기에서 바꾼 것도 이기게, 알고 있는 시각보다는 뒤로 적는다
    const was = Date.parse(store.prefs[PrefName[k]]?.t) || 0; set.wait[k] = stamp(new Date(Math.max(Date.now(), was + 1000, (Date.parse(set.wait[k]) || 0) + 1000))); clearTimeout(prefTimer); prefTimer = setTimeout(pushPrefs, 1500);
  }
  last = { ...set }; hold();
};
async function pushPrefs() {
  clearTimeout(prefTimer); const w = { ...set.wait }, keys = Object.keys(w); if (!store || demo || !keys.length || state === 'login') return;
  try { await store.savePrefs(Object.fromEntries(keys.map(k => [PrefName[k], { v: turn(k, set[k]), t: w[k] }]))); for (const k of keys) if (set.wait[k] === w[k]) delete set.wait[k]; hold(); if (store && takePrefs(store)) { wear(); draw(); } if (CONFIG.app) store?.rings(); } catch { }   // 못 적은 것은 wait에 남아 다음에 다시 적는다
}
// 드라이브의 설정을 이 화면에 맞춘다. 바뀐 것이 있으면 true
function takePrefs(s) {
  if (set.whose !== set.email) {   // 이 아이디로 처음: 다른 사람이 쓰던 설정은 버리고, 이 브라우저에서 바꿔 둔 설정은 드라이브에 없는 것만 올린다
    if (set.whose) Object.assign(set, Prefs, { wait: {} }); else for (const k in Prefs) if (!alike(set[k], Prefs[k]) && !s.prefs[PrefName[k]]) set.wait[k] ||= '2000-01-01T00:00:00Z';
    set.whose = set.email; if (Object.keys(set.wait).length) prefTimer = setTimeout(pushPrefs, 1500);
  }
  let any = false;
  for (const k in Prefs) {
    const p = s.prefs[PrefName[k]]; if (!p || typeof p.v !== typeof Prefs[k] || Array.isArray(p.v) !== Array.isArray(Prefs[k]) || p.v === null || k === 'sort' && ![0, 1, 2].includes(p.v) || set.wait[k] > p.t) continue;
    delete set.wait[k]; const v = turn(k, p.v); if (!alike(v, set[k])) { set[k] = v; any = true; }
  }
  last = { ...set }; hold(); return any;
}
// 문서 칸을 다시 그린다. 글을 고치는 중이거나 표 창, 링크 창이 떠 있으면 그대로 둔다(창에 적던 것이 갈 곳을 잃는다)
const again = () => { if (open && !document.querySelector('.veil') && !document.querySelector('.pane').contains(document.activeElement)) pane(); };
function wear() {   // 다른 기기에서 바꾼 설정을 화면에 입힌다
  theme(); document.querySelector('.shell')?.classList.toggle('fold', set.fold); sided(); const b = document.querySelector('.sun'); if (b) b.innerHTML = svg(set.dark ? 'MoonOn' : 'SunOn');
  if (set.quiet) hush(); again();
}

let tasks = null, todoView = null;   // Google Tasks (tasks.js). 구글에 등록한 할일용 ID가 없거나 연습 중이면 없다
let spellView = null;   // 맞춤법 검사(spell.js)
let store = null, demo = false, sel = '*', query = '', picks = [], day = null, month = new Date(), open = null, editor = null, state = '', scrap = null, saveTimer = 0, failed = false; const TagKey = '?#';   // 왼쪽 메뉴에서 태그를 고르면 sel이 '?#태그'가 된다
const colorOf = c => COLORS.find(x => x[0] === c) || COLORS[0];

// ---- 작은 창, 메뉴, 알림 ----
function box(title, body, acts, wide) {
  return new Promise(ok => {
    const was = document.activeElement, done = v => { veil.remove(); was?.focus?.(); ok(v); };
    const b = h('div', { className: 'box', role: 'dialog', ariaModal: 'true', ariaLabel: title }, h('h2', {}, title), body, h('div', { className: 'acts' }, acts.map(([t, v, main]) => h('button', { className: 'btn' + (main ? ' main1' : ''), type: 'button', onclick: async () => { const r = typeof v === 'function' ? await v(b) : v; if (r !== undefined) done(r); } }, t))));
    b.done = done; if (wide === 'opts') { b.classList.add('opts'); b.querySelector('h2').prepend(ib('Left', '뒤로', () => done(null), 'optBack')); } else if (wide) b.style.width = 'min(720px,100%)';
    const veil = h('div', { className: 'veil', onpointerdown: e => { if (e.target === veil && !b.querySelector('textarea')) { spend(); done(null); } }, onkeydown: e => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.isComposing) { e.preventDefault(); b.querySelector('.main1')?.click(); } } }, b);
    document.body.append(veil); (b.querySelector('[data-first]') || b.querySelector('input,textarea,select') || b.querySelector('.main1') || b.querySelector('button')).focus();
  });
}
const sure = (t, p, yes) => box(t, h('p', {}, p), [['취소', null], [yes, true, 1]]);
const askText = (t, p, v = '', type = 'text') => box(t, h('div', {}, p ? h('p', {}, p) : null, h('input', { value: v, type, maxLength: 120, ariaLabel: t, autocomplete: 'off' })), [['취소', null], ['확인', b => b.querySelector('input').value.trim() || undefined, 1]]);
let toastEl, toastT;
function toast(text, act, go, act2, go2) { toastEl?.remove(); clearTimeout(toastT); toastEl = h('div', { className: 'toast', role: 'status' }, text, act ? h('button', { onclick: () => { toastEl.remove(); go(); } }, act) : null, act2 ? h('button', { onclick: () => { toastEl.remove(); go2(); } }, act2) : null); document.body.append(toastEl); toastT = setTimeout(() => toastEl.remove(), act2 ? 12000 : act ? 7000 : 4000); }
let menuEl; const shut = () => { const m = menuEl; menuEl = null; m?.remove(); m?.gone?.(); };
function menu(e, items, still) {
  shut(); e.preventDefault(); e.stopPropagation();
  menuEl = h('div', { className: 'menu', role: 'menu' }, items.filter(Boolean).filter((x, i, a) => x !== '-' || i && a[i - 1] !== '-' && i < a.length - 1).map(i => i === '-' ? h('hr') : i instanceof Node ? i : h('button', { role: 'menuitem', onclick: () => { shut(); i[1](); } }, i[0])));
  document.body.append(menuEl); const r = e.type === 'contextmenu' ? { left: e.clientX, bottom: e.clientY } : e.currentTarget.getBoundingClientRect();
  menuEl.style.left = Math.max(8, Math.min(r.left, innerWidth - menuEl.offsetWidth - 8)) + 'px'; const tall = menuEl.offsetHeight, up = r.top - 4 - tall;   // 아래에 자리가 없으면 단추를 가리지 않게 위로 편다
  menuEl.style.top = (r.bottom + 4 + tall > innerHeight - 8 && up >= 8 ? up : Math.max(8, Math.min(r.bottom + 4, innerHeight - tall - 8))) + 'px'; if (!still) menuEl.querySelector('button')?.focus();
}
// 바깥을 눌러 무엇을 닫았으면, 그 누름이 뒤에 있던 문서나 단추까지 누르지 않게 한다. 새로 누르면 풀린다
let spent = false; const spend = () => { spent = true; }; addEventListener('pointerdown', () => { spent = false; }, true);
for (const t of ['mousedown', 'click', 'contextmenu']) addEventListener(t, e => { if (!spent || !e.isTrusted || (t === 'click' && !e.detail)) return; e.preventDefault(); e.stopImmediatePropagation(); if (t === 'click') spent = false; }, true);
document.addEventListener('pointerdown', e => { if (menuEl && !menuEl.contains(e.target)) { const on = menuEl.matches('.mPop') && e.target.closest('.mGrid'); shut(); if (e.pointerType === 'touch' && !on) spend(); } });   // 달력에서는 다른 날을 바로 이어서 누를 수 있게
document.addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });
const palette = (now, go) => h('div', { className: 'pals' }, COLORS.map(c => h('button', { title: c[1], ariaLabel: c[1], className: c[0] === now ? 'on' : '', style: `background:${c[3]}`, onclick: () => { shut(); go(c[0]); } })));
const { tableSize, tableBox, emojiBox, linkBox } = sheets({ h, box, menu, shut, toast, sure }), locks = lockBoxes({ h, svg, keep: { known: m => store.known(m), trust: (who, m) => store.trust(who, m), save: m => store.saveMaster(m) } }), todo = todoScreen({ h, ib, svg, box, menu, shut, toast, work: (...a) => work(...a), pictures: e => pictures(e) }, () => tasks), share = sharing({ h, sure, toast, work: (...a) => work(...a), blobOf: p => store.blobOf(p) });
const backup = backups({ h, box, sure, toast, work, flush: () => flush(), store: () => store });

// 구글과 주고받는 일을 감싼다: 로그인이 풀리면 위쪽에 "다시 연결"이 나온다
async function work(job, say) {
  try { if (say) status(say); const r = await job(); failed = false; status(''); return r; }
  catch (e) {
    const known = failed && e.code === 0; failed = true; if (e instanceof NeedLogin) status('login'); else { status('bad'); if (!known) toast(e.nofolder ? '구글드라이브에서 싱크메모 폴더를 찾지 못했어요.' : e.code === 0 ? '인터넷 연결이 끊겼어요. 적은 글은 이 화면에 남아 있어요.' : e.message); if (!(e instanceof DriveError)) console.error(e); }
    return null;
  }
}
function status(s) { state = s; const b = document.querySelector('.again'); if (b) b.hidden = s !== 'login'; const f = document.querySelector('.sync'); if (f) f.textContent = line(); }
const two = x => String(x).padStart(2, '0'), when = t => { const d = new Date(t); return `${d.getMonth() + 1}.${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };
let synced = 0;
const dirty = () => store ? tasks?.dirty() || store.waiting.size > 0 || store.habitWait.size > 0 || store.moving > 0 || store.notes.some(n => n.fresh || n.text !== n.base && !store.blank(n)) : false;
const line = () => demo ? '연습용 메모예요. 저장되지 않아요.' : state === 'login' ? '다시 연결해야 해요' : state === 'bad' ? '아직 동기화하지 못했어요' : state || (dirty() ? '저장하는 중' : synced ? '동기화 완료 ' + when(synced).split(' ')[1] : '');

// ---- 첫 화면 ----
function hello(err) {
  todoView?.leave(); todoView = null; tasks?.stop(); tasks = null; store = null; open = null; ring();
  $.replaceChildren(h('main', { className: 'hello' }, h('div', {},
    h('img', { src: 'icons/192.png', alt: '' }), h('h1', {}, '싱크메모'), h('p', {}, '생각(Think)을 어디서나 싱크(Sync)하다'),
    err ? h('div', { className: 'err', role: 'alert' }, err) : null,
    CONFIG.clientId ? h('button', { className: 'btn main1', onclick: signIn }, '구글 아이디로 로그인') : h('div', { className: 'err' }, '구글 로그인은 준비하는 중이에요.'),
    h('button', { className: 'btn', onclick: startDemo }, '연습용 메모로 둘러보기'),
    h('small', {}, '처음이어도 바로 쓸 수 있어요. PC용 싱크메모를 쓰고 있다면 같은 구글 아이디로 로그인하세요. 메모는 내 구글드라이브에만 저장되고, 싱크메모가 만든 파일만 볼 수 있어요. ', h('a', { href: 'https://memo.officeapplab.com/privacy.html', target: '_blank', rel: 'noopener' }, '개인정보처리방침'), CONFIG.mail ? [' · ', h('button', { className: 'tellus', type: 'button', onclick: feedback }, '의견 보내기')] : null), maker('-yellow'))));
}
// 만든 곳의 로고. on: 바탕에 맞춘 것 ('' 밝은 바탕, '-dark' 어두운 바탕, '-yellow' 노란 바탕)
const maker = on => h('div', { className: 'maker' }, h('img', { src: `icons/office${on}.png`, alt: 'Office App Lab' }));
async function signIn() { try { await Login.ask(set.email); } catch (e) { return hello(e.message); } start(); }
async function reconnect() { try { await Login.ask(set.email); } catch (e) { return toast(e.message); } if (await work(() => flush(), '맞추는 중') !== null) sync(); }
const waiting = t => $.replaceChildren(h('main', { className: 'hello' }, h('div', {}, h('img', { src: 'icons/192.png', alt: '' }), h('p', { role: 'status' }, t))));
async function start() {
  demo = false; waiting('메모를 가져오는 중이에요');
  const s = new Store(new GoogleDrive());
  try { set.email = await s.drive.email(); keep(); s.diary = diaryOf(set.email); await s.scan(); }
  catch (e) {
    if (!(e instanceof DriveError || e instanceof NeedLogin || e.nofolder)) console.error(e);
    return e.nofolder ? first(s, await s.drive.binned().catch(() => false)) : hello(e.message);
  }
  enter(s);
}
// 드라이브에 아직 다 못 적은 카테고리 이름 바꾸기를 이 기기에 적어 둔다
const diaryOf = mail => { if (window.phoneDiary) return window.phoneDiary(mail); const k = 'thync-names:' + mail; return { get: () => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } }, set: l => l.length ? localStorage.setItem(k, JSON.stringify(l)) : localStorage.removeItem(k) }; };
// 드라이브에 싱크메모 폴더가 없다. 처음 온 사람이면 만들어 시작하고, PC용을 쓰던 사람이면 만들지 않고 까닭을 알려 준다. 어느 쪽인지는 사람이 고른다
function first(s, binned) {
  $.replaceChildren(h('main', { className: 'hello first' }, h('div', {},
    h('img', { src: 'icons/192.png', alt: '' }), h('h1', {}, '반가워요!'), h('p', {}, B(set.email), '에는 아직 메모가 없어요. 처음이라면 바로 시작하세요.'),
    h('button', { className: 'btn main1', type: 'button', onclick: async () => {
      waiting('메모를 담을 곳을 만드는 중이에요');
      try { await s.begin([firstNote(), 'blue']); } catch (e) { if (!(e instanceof DriveError || e instanceof NeedLogin)) console.error(e); return hello(e.message); }
      enter(s);
    } }, '처음이에요, 바로 시작하기'),
    h('small', {}, "내 구글드라이브에 '싱크메모' 폴더를 만들고 메모를 거기에 저장해요."),
    h('section', { className: 'used' }, h('h2', {}, '싱크메모를 쓰고 있었나요?'),
      h('p', {}, binned ? "구글드라이브의 휴지통에 '싱크메모' 폴더가 있어요. 그 메모를 계속 쓰려면 드라이브의 휴지통에서 폴더를 복원한 뒤 다시 찾아보세요." : 'PC용 전체보기에서 왼쪽 맨 위의 사람 아이콘을 누르고 이 아이디로 먼저 로그인하세요. PC의 메모가 여기에도 나와요.'),
      h('button', { className: 'btn', type: 'button', onclick: start }, '다시 찾아보기'),
      h('button', { className: 'btn', type: 'button', onclick: () => { (Login.leave || Login.forget)(); set.email = ''; keep(); hello(); } }, '다른 아이디로 로그인')))));
}
async function startDemo() { demo = true; const s = new Store(new DemoDrive(demoFiles())); await s.scan(); enter(s); }
function enter(s) {
  // 이 기기가 믿는 마스터(공개키와 항목의 사본). 비밀번호나 풀린 열쇠는 담지 않는다
  if (!demo) { const k = 'thync-master:' + set.email; s.vault = { get: () => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } }, set: v => localStorage.setItem(k, JSON.stringify(v)) }; }
  store = s; synced = Date.now(); s.onchange = () => { synced = Date.now(); if (!demo && takePrefs(s)) { wear(); if (CONFIG.app) s.rings(); } draw(); ring(); }; s.unused = n => !!n.todo && set.noTasks; if (!demo) { takePrefs(s); theme(); } s.onstate = t => toast(t); s.busy = n => n === open && !!(document.querySelector('.pane').contains(document.activeElement) || document.querySelector('.veil')); Md.look.cardOf = u => set.noPreview ? null : s.cards.get(u); Md.look.docOf = (d, t) => titleOf(s.docAt(d, t));
  s.onmoved = (old, now) => {   // 이름이 바뀐 카테고리를 보고 있었으면 따라간다. 접어 둔 것과 스크랩할 곳도
    if (store !== s) return; if (sel === old) sel = now; if (set.scrapCat !== old && !set.catsShut.includes(old)) return; if (set.scrapCat === old) set.scrapCat = now; if (set.catsShut.includes(old)) set.catsShut = set.catsShut.map(c => c === old ? now : c); keep();
  };
  if (!demo && s.moving) work(() => flush());   // 지난번에 못 마친 카테고리 이름 바꾸기
  s.oncards = () => { if (store !== s) return; draw(); again(); };
  if (!demo && CONFIG.tasksId) { const t = tasks = new TaskSync(s, set.email); t.rest = () => set.noTasks; t.onsay = toast; s.todoIn = (a, n) => t.todoIn(a, n); t.onchange = () => { if (tasks !== t) return; if (s.ringing?.some(a => a.todo != null)) { s.rings(); ring(); } todoView?.refresh(); if (sel === '?tasks' || monthly()) main(); status(state); }; }
  reader?.stop(); reader = null; if (!demo) { const r = reader = new Reader(s); let t = 0; r.idle = () => Date.now() - touchedAt > 3000; r.onread = () => { if (reader === r && query.trim() && !t) t = setTimeout(() => { t = 0; if (reader === r && sel !== '?trash') list(); }, 1500); }; setTimeout(() => r.tick(), 8000); }
  shell(); draw(); ring(); tasks?.tick(); setTimeout(starters, 3000);
  if (scrap) { const x = scrap; scrap = null; scrapBox(x); } else if (location.hash === '#new') { history.replaceState(null, '', location.pathname); fresh(); }
}
async function signOut() {
  if (dirty() && !await sure('아직 저장하지 못한 글이 있어요', '로그아웃하면 그 글은 사라져요.', '그래도 로그아웃')) return;
  if (Object.keys(set.wait).length) await pushPrefs(); todoView?.leave(); todoView = null; tasks?.clear(); tasks = null; reader?.stop(); reader = null; (Login.leave || Login.forget)(); set.email = ''; keep(); for (const u of [...store.pics.values(), ...store.thumbs.values()]) if (u) URL.revokeObjectURL(u); store = null; hello();
}

// ---- 맞추기 ----
// 기본 템플릿 넣기. 인터넷이 없거나 로그인이 풀렸으면 다음에 맞출 때 다시 한다
let starting = null;
async function starters() {
  const s = store; if (!s || demo || !CONFIG.starters || !s.ready || starting === s || s.started || state) return; starting = s; const k = 'thync-start:' + set.email;
  try { s.started = await s.starters({ get: () => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } }, set: v => localStorage.setItem(k, JSON.stringify(v)) }); } catch (e) { if (!(e instanceof DriveError || e instanceof NeedLogin)) console.error(e); }
  starting = null; if (store === s) { draw(); if (open) pullShow(open); }
}
async function sync(full) { if (!store || !store.ready) return; await work(() => full ? store.scan() : store.poll(), full ? '맞추는 중' : ''); if (state === '' && store.habitWait.size) await work(() => store.saveHabits()); if (state === '') { synced = Date.now(); starters(); } status(state); if (full && tasks) { tasks.fresh(); tasks.tick(); } }
setInterval(() => { if (document.visibilityState === 'visible') { tasks?.tick(); if (state !== 'login') reader?.tick(); } if (store && !demo && document.visibilityState === 'visible' && state !== 'login') { pushPrefs(); if (failed && dirty()) work(() => flush()); else sync(); } }, 20000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') todoView?.leave(); else tasks?.tick(); if (!store || demo || state === 'login') return; if (document.visibilityState === 'hidden') { pushPrefs(); if (dirty()) work(() => flush()); } else sync(); });
let leaving = false; addEventListener('beforeunload', e => { if (!demo && !leaving && dirty()) e.preventDefault(); });
async function flush() { clearTimeout(saveTimer); for (const n of [...store.notes]) if ((n.fresh || n.text !== n.base) && !n.todo) await store.save(n); await store.saveAlarms(); await store.saveHabits(); }
const bodyOf = n => n.key ? n.plain : n.text, kindOf = n => String([n.locked, !!n.key, n.todo]);   // 잠긴 문서를 열었으면 풀린 글
function edited(n, t) { if (n.key) { n.plain = t; n.fresh = true; } else n.text = t; pullShow(n); status(''); clearTimeout(saveTimer); saveTimer = setTimeout(() => work(() => store.save(n)), 1500); }

// ---- 새 버전 알리기 ----
// 열어 둔 화면은 새로고침해야 새것이 된다. 우리 파일의 내용이 처음 연 때와 달라지면 아래쪽에 알리고, 적던 글을 저장한 뒤 새로고침한다
let mark = null, askedAt = 0, renewing = false;
async function printOf(cache) {
  const all = ['./', ...[...document.querySelectorAll('script[src],link[rel=stylesheet]')].map(e => e.src || e.href).filter(u => new URL(u).origin === location.origin)];
  const text = await Promise.all(all.map(async u => { const r = await fetch(u, { cache }); if (!r.ok) throw Error(r.status); return r.text(); }));
  return String(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text.join('\n')))));
}
async function lookNew() {
  askedAt = Date.now(); let now; try { now = await printOf(mark ? 'no-cache' : 'force-cache'); } catch { return; }
  if (!mark) { mark = now; return; } if (now === mark) return; mark = now; document.querySelector('.newer')?.remove();
  const el = h('div', { className: 'newer', role: 'status' }, h('span', {}, '새 버전이 있어요.'), h('button', { className: 'go1', type: 'button', onclick: renew }, '새로고침'), ib('Close', '나중에', () => el.remove())); document.body.append(el);
}
async function renew() {
  if (renewing) return; renewing = true; document.activeElement?.blur(); todoView?.leave();
  const left = () => store && !demo && (store.waiting.size > 0 || store.habitWait.size > 0 || store.moving > 0 || store.notes.some(n => n.fresh || n.text !== n.base && !store.blank(n)));
  try {
    if (store && !demo && dirty()) { await work(() => flush(), '저장하는 중'); for (let i = 0; i < 40 && dirty() && state !== 'login' && !failed; i++) await new Promise(k => setTimeout(k, 250)); }
    if (left()) return toast(state === 'login' ? '구글에 다시 연결해 글을 저장한 뒤 새로고침해 주세요.' : '아직 저장하지 못한 글이 있어요. 잠시 뒤 다시 눌러 주세요.');
    leaving = true; location.reload();   // 못 보낸 할일은 이 기기에 간직되어 있어 다시 열면 이어서 보낸다
  } finally { renewing = false; }
}
if (!CONFIG.app && !CONFIG.demo && location.protocol !== 'file:') {
  addEventListener('load', lookNew); addEventListener('online', lookNew); setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - askedAt > 10 * 60e3) lookNew(); }, 60e3);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - askedAt > 2 * 60e3) lookNew(); });
}

// ---- 전체보기 틀 ----
function shell() {
  const root = h('div', { className: 'shell' + (set.fold ? ' fold' : '') + (set.side ? '' : ' noside') },
    h('nav', { className: 'rail', ariaLabel: '메뉴' },
      ib('Bullets', '메뉴 열기', () => document.querySelector('.shell').classList.add('open'), 'menuBtn'),   // 폰에서만. 사람 단추의 자리에 있고, 사람 단추가 하던 일은 옵션 창의 맨 위에 있다
      ib('PersonOn', demo ? '연습용' : set.email, e => menu(e, demo ? [['연습 끝내기', () => hello()]] : [h('div', { style: 'padding:8px 12px;font-size:13.5px' }, set.email), ['로그아웃', signOut]]), 'who1'),
      ib('AddBold', '새 문서', fresh, 'new'), ib('Link', '스크랩', () => scrapBox({ clip: true })), CONFIG.app && window.voiceMemo ? ib('Mic', '음성 메모', () => window.voiceMemo(), 'mic1') : null, 
      ib('Bell', '알람', () => pick('?alarm'), 'wide railBell'), ib('Import', '문서 불러오기 (싱크메모로 받은 파일이나 md, txt 파일. 이 창에 끌어다 놓아도 돼요)', importPick, 'wide'), ib('Form', '템플릿', () => pick(TplCat), 'wide tpl1'), h('button', { className: 'ib boxBtn', type: 'button', onclick: nextBox, oncontextmenu: boxMenu }), ib('Trash', '휴지통', () => pick('?trash'), 'wide bin1'), h('div', { className: 'gap' }),
      ib(set.dark ? 'MoonOn' : 'SunOn', '블랙모드', dark, 'wide sun'), ib('Sync', '지금 바로 동기화', () => sync(true), 'wide'), ib('Gear', '옵션', options)),
    h('aside', { className: 'side', ariaLabel: '카테고리' }), menuGrip(), h('main', { className: 'main' }), h('section', { className: 'pane empty', ariaLabel: '문서' }), gripOf());
  for (const [c, key] of [['.railBell', '?alarm'], ['.tpl1', TplCat], ['.bin1', '?trash']]) root.querySelector(c).dataset.key = key; dragging(root); holding(root);
  root.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files') && !e.defaultPrevented) { e.preventDefault(); if (e.target.closest('.pane') && !editor) e.dataTransfer.dropEffect = 'none'; } });
  // 글 바깥(윗줄, 서식 줄)에 놓아도 브라우저가 그 파일을 열어 화면을 떠나지 않게 한다
  root.addEventListener('drop', e => { const l = [...e.dataTransfer.files]; if (!l.length || e.defaultPrevented) return; e.preventDefault(); if (!e.target.closest('.pane')) importFiles(l); else editor?.files(l); });
  $.replaceChildren(root); glowWatch(); wideTo(set.wide); menuTo(set.menu); pane();
}
// 오른쪽 문서 칸의 왼쪽 가장자리를 끌어 너비 바꾸기. 화면 크기가 기기마다 달라 이 브라우저에만 남긴다(PC용도 그 PC에만). 너무 좁거나 넓지 않게 막는 것은 style.css의 --pw가 한다
const wideTo = w => { const s = document.querySelector('.shell'); if (w > 0) s?.style.setProperty('--pw', w + 'px'); else s?.style.removeProperty('--pw'); };
function gripOf() {
  let at = null; const wide = () => Math.round(document.querySelector('.pane').getBoundingClientRect().width), put = w => { wideTo(w); set.wide = w ? wide() : 0; hold(); };
  const end = () => { if (at === null) return; at = null; g.classList.remove('on'); document.documentElement.classList.remove('pulling'); put(wide()); };
  const g = h('div', { className: 'grip', role: 'separator', tabIndex: 0, title: '끌어서 너비 바꾸기 (두 번 누르면 처음 너비로)', ariaLabel: '문서 칸 너비 바꾸기', ariaOrientation: 'vertical',
    onmousedown: e => e.preventDefault(),   // 고치던 글의 커서를 빼앗지 않는다
    onpointerdown: e => { if (e.button) return; at = document.querySelector('.pane').getBoundingClientRect().left - e.clientX; g.setPointerCapture(e.pointerId); g.classList.add('on'); document.documentElement.classList.add('pulling'); },
    onpointermove: e => { if (at !== null) wideTo(Math.max(1, Math.round(innerWidth - e.clientX - at))); },
    onpointerup: end, onpointercancel: end, onlostpointercapture: end, ondblclick: () => put(0),
    onkeydown: e => { const d = { ArrowLeft: 24, ArrowRight: -24 }[e.key]; if (d) { e.preventDefault(); put(wide() + d); } } });
  return g;
}
// 왼쪽 메뉴의 오른쪽 가장자리를 끌어 너비 바꾸기. 이것도 이 브라우저에만 남긴다. 너비의 한계는 style.css의 --sw.
// 아주 좁게 끌면 접히고(PC용과 같은 menuShut), 그때만 펴기 단추가 나온다. 폰에서는 메뉴가 화면을 꽉 채워서 손잡이가 없다
const menuTo = w => { const s = document.querySelector('.shell'); if (w > 0) s?.style.setProperty('--mw', w + 'px'); else s?.style.removeProperty('--mw'); };
const foldTo = v => { if (set.fold === v) return; set.fold = v; keep(); document.querySelector('.shell').classList.toggle('fold', v); main(); };
function menuGrip() {
  let at = null, from = 0, moved = false; const el = () => document.querySelector('.side'), wide = () => set.fold ? 0 : Math.round(el().getBoundingClientRect().width);
  const pull = w => { foldTo(w < 105); if (!set.fold) menuTo(Math.max(1, Math.round(w))); }, save = () => { if (wide()) { set.menu = wide(); menuTo(set.menu); } hold(); };
  const end = () => { if (at === null) return; at = null; g.classList.remove('on'); document.documentElement.classList.remove('pulling'); if (moved) save(); };
  const g = h('div', { className: 'grip2', role: 'separator', tabIndex: 0, title: '끌어서 너비 바꾸기 (두 번 누르면 처음 너비로)', ariaLabel: '왼쪽 메뉴 너비 바꾸기', ariaOrientation: 'vertical',
    onmousedown: e => e.preventDefault(),
    onpointerdown: e => { if (e.button) return; from = e.clientX; at = from - wide(); moved = false; g.setPointerCapture(e.pointerId); g.classList.add('on'); document.documentElement.classList.add('pulling'); },
    onpointermove: e => { if (at === null || !moved && Math.abs(e.clientX - from) < 3) return; moved = true; pull(e.clientX - at); },
    onpointerup: end, onpointercancel: end, onlostpointercapture: end, ondblclick: () => { foldTo(false); menuTo(set.menu = 0); hold(); },
    onkeydown: e => { const d = { ArrowLeft: -24, ArrowRight: 24 }[e.key]; if (!d) return; e.preventDefault(); const w = wide(); pull(!w && d > 0 ? 210 : w <= 210 && d < 0 ? 0 : w + d); save(); } });
  return g;
}
// 오른쪽 문서 칸 켜고 끄기. 끄면 문서는 누를 때만 옆에서 나온다
function sided() {
  document.querySelector('.shell')?.classList.toggle('noside', !set.side); const b = document.querySelector('.sideBtn'); if (!b) return;
  b.classList.toggle('on', set.side); b.ariaChecked = String(set.side); b.title = b.ariaLabel = set.side ? '오른쪽 문서 칸 끄기 (목록을 넓게 보고, 문서를 누르면 옆에서 나와요)' : '오른쪽 문서 칸 켜기 (문서를 누르면 목록 옆에서 통째로 보고 고쳐요)';
}
function dark() { set.dark = !set.dark; keep(); theme(); const b = document.querySelector('.sun'); if (b) b.innerHTML = svg(set.dark ? 'MoonOn' : 'SunOn'); }
// 접는 폰을 접거나 펼쳐 폰 화면과 넓은 화면이 바뀌면, 열어 둔 메뉴는 닫고 시작한다(너비는 style.css와 같게). 펼친 달력은 그대로 두며, 넓은 화면에서는 왼쪽 달력만 보인다
matchMedia('(max-width:599px)').addEventListener('change', () => { document.querySelector('.shell')?.classList.remove('open'); });
const theme = () => document.documentElement.classList.toggle('dark', set.dark);
// 연 문서가 목록을 가리고 있는지(폰, 펼친 폴드, 세운 태블릿). 그때 왼쪽 메뉴나 달력에서 고르면 문서를 닫고 목록을 보여 준다
const covers = () => { const p = document.querySelector('.pane'); return (!!open || !!habits.who && sel === '?habit') && !!p && (getComputedStyle(p).position === 'fixed' || p.getBoundingClientRect().left <= document.querySelector('.main').getBoundingClientRect().left + 1); }, uncover = () => { if (covers()) close(false), pane(); };
function pick(k) { uncover(); habits.who = null; if (k === '?habit' && open) close(false); const turn = (sel === '?habit') !== (k === '?habit'); if (k !== sel) lookKind = ''; sel = k; chosen = null; picks = []; tagWide = false; document.querySelector('.shell').classList.remove('open'); draw(); if (turn) pane(); document.querySelector('.list').scrollTop = 0; }
const inCat = n => store.inView(n, view()) && inSel(n), inSel = n => sel.startsWith(TagKey) ? catOf(placeOf(n)) !== TplCat && tagsOf(n).some(t => low(t) === low(sel.slice(2))) : sel === '?tasks' ? n.todo : sel === '*' ? catOf(placeOf(n)) !== TplCat : sel[0] === '?' ? true : sel === '' ? isLoose(catOf(placeOf(n))) && !n.todo && (view() === '*' || boxOf(catOf(placeOf(n))) === view()) : catOf(placeOf(n)) === sel || topOf(catOf(placeOf(n))) === sel;
const dayKey = t => { const d = new Date(t); return d.getFullYear() * 1e4 + d.getMonth() * 100 + d.getDate(); };
const tags1 = new WeakMap(), tagsOf = n => { const t = seen(n); let k = tags1.get(n); if (k?.t !== t) tags1.set(n, k = { t, l: Md.tags(t) }); return k.l; };   // 글이 그대로면 다시 찾지 않는다
const seen = n => n.locked ? leafOf(n.name) : n.text;

const Names1 = new Intl.Collator('ko', { numeric: true }), nameless = n => /^메모 \d{4}-\d\d-\d\d \d{6}( \d+)?$/.test(leafOf(n.name));   // 2월이 10월보다 앞에 오고, 제목 없는 메모가 맨 앞이다
const by = () => [(a, b) => a.edited < b.edited ? 1 : -1, (a, b) => a.born < b.born ? 1 : -1, (a, b) => { const [x, y] = [a, b].map(n => nameless(n) ? '' : leafOf(n.name)); return Names1.compare(x, y); }][sortNow()];
// ---- 서랍(docs-format.md): 어느 서랍을 보는지는 이 기기에만 남긴다. 서랍이 없으면 늘 '*'(모두)이고 예전 화면 그대로다 ----
const boxed = () => !!store && store.boxes.length > 1, view = () => !boxed() || set.box === '*' ? '*' : store.boxes.some(b => b.id === set.box) ? set.box : store.boxes[0].id;
const boxAt = id => store.boxes.find(b => b.id === id), looseHere = () => view() === '*' ? '' : inBox(view(), ''), boxInk = b => colorOf(b.color)[4];
// 화면에 적는 자리 이름. 지금 보는 서랍의 것이 아니면 서랍 이름도 붙인다
const whereOf = (c, loose = '미분류') => { const s = isLoose(c) ? loose : plainOf(c), b = boxed() && c !== VoiceCat && c !== TplCat && boxOf(c) !== view() && boxAt(boxOf(c)); return b ? s ? b.name + ' · ' + s : b.name : s; };
const sortNow = () => view() === '*' || !view() ? set.sort : boxAt(view()).sort;
function sortTo(i) { if (view() === '*' || !view()) { set.sort = i; keep(); } else { boxAt(view()).sort = i; const id = view(); work(() => store.setBoxes([{ id, sort: i }])); } main(); }
function toBox(id) {
  set.box = id; hold(); if (sel !== '?look' && sel !== '?alarm' && sel !== '?habit') sel = '*'; picks = []; day = null; chosen = null; tagWide = false; if (open && (covers() || !store.inView(open, view()))) close(); document.querySelector('.shell').classList.remove('open'); store.changed(); draw(); const l = document.querySelector('.list'); if (l) l.scrollTop = 0;
}
// 단추: 둘이면 바로 바꾸고, 셋부터는 고르기. 아직 없으면 만들기
function nextBox(e) { if (!boxed()) return makeBox(); const l = store.boxes; if (l.length > 2) return boxMenu(e); toBox(view() === '*' ? l[0].id : l.find(b => b.id !== view()).id); }
const cabinet = (c, z = 20) => `<svg viewBox="0 0 24 24" style="width:${z}px;height:${z}px;fill:none;stroke:${c || 'currentColor'};stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round" aria-hidden="true"><rect x="4" y="3.5" width="16" height="17" rx="2.5"/><path d="M4 12h16M10 7.8h4M10 16.2h4"/></svg>`;
function boxMenu(e) {
  if (!boxed()) return menu(e, [['서랍 만들기', makeBox]]); const count = id => store.notes.filter(n => catOf(placeOf(n)) !== TplCat && store.inView(n, id)).length;
  const line = (icon, name, n, on, go) => h('button', { role: 'menuitem', className: 'boxLine' + (on ? ' on' : ''), onclick: () => { shut(); go(); } }, h('span', { html: icon }), h('span', { className: 'n' }, name), h('small', {}, n));
  menu(e, [...store.boxes.map(b => line(cabinet(boxInk(b)), b.name, count(b.id), view() === b.id, () => toBox(b.id))), line(svg('Stack'), '모두 보기', count('*'), view() === '*', () => toBox('*')), '-', ['새 서랍 만들기', makeBox], ['서랍 이름, 색, 차례 바꾸기', editBoxes]]);
}
const boxColors = ['blue', 'green', 'pink', 'purple', 'orange', 'teal', 'red', 'brown'], boxName = v => v.replace(/\s+/g, ' ').trim().slice(0, 20);
async function makeBox() {
  const first = !boxed(), a = h('input', { maxLength: 20, autocomplete: 'off', placeholder: '예: 업무', value: first && store.boxes[0]?.name !== '기본' && store.boxes[0]?.name || '' }), b = h('input', { maxLength: 20, autocomplete: 'off', placeholder: '예: 개인' });
  const r = await box('서랍 만들기', h('div', { className: 'form' }, h('p', {}, first ? '메모를 둘 이상의 서랍으로 나눠요. 고른 서랍의 카테고리와 메모만 보이고, 언제든 서로 옮길 수 있어요.' : '카테고리와 정렬을 따로 쓰는 새 서랍을 만들어요.'), first ? h('label', {}, '지금 있는 메모가 들어갈 서랍의 이름', a) : null, h('label', {}, '새로 만들 서랍의 이름', b), first ? h('p', { className: 'tip' }, '지금 메모는 그대로 있어요. 음성 메모, Google Tasks, 템플릿, 휴지통, 루틴은 모든 서랍이 함께 써요.') : null),
    [['취소', null], ['만들기', () => { const x = boxName(a.value), y = boxName(b.value); if (first && !x) { toast('지금 메모가 들어갈 서랍의 이름을 적어 주세요.'); a.focus(); return; } if (!y) { toast('새 서랍의 이름을 적어 주세요.'); b.focus(); return; } if ((first ? [x] : store.boxes.map(k => k.name)).some(k => low(k) === low(y))) { toast('같은 이름의 서랍이 있어요.'); b.focus(); return; } return { x, y }; }, 1]]);
  if (!r) return; const used = store.boxes.map(k => k.color), id = await work(async () => { if (first && store.boxes.length) await store.setBoxes([{ id: '', name: r.x }]); return store.addBox(r.y, boxColors.find(c => c !== 'blue' && !used.includes(c)) || 'gray', r.x); }, '서랍을 만드는 중');
  if (id) { toBox(id); toast(`'${r.y}' 서랍을 만들었어요. 카테고리나 문서의 점 세 개 메뉴로 옮겨 넣을 수 있어요.`); }
}
async function editBoxes() {
  const l = store.boxes.map(b => ({ ...b })), el = h('div', { className: 'boxes1' }), swap = (i, d) => { [l[i], l[i + d]] = [l[i + d], l[i]]; draw1(); };
  const draw1 = () => el.replaceChildren(...l.map((b, i) => h('div', { className: 'boxRow' }, h('button', { type: 'button', className: 'ib', title: '색 바꾸기', ariaLabel: b.name + ' 색 바꾸기', html: cabinet(boxInk(b), 24), onclick: e => menu(e, [palette(b.color, c => { b.color = c; draw1(); })]) }), h('input', { value: b.name, maxLength: 20, ariaLabel: '서랍 이름', autocomplete: 'off', oninput: e => { b.name = e.target.value; } }),
    h('button', { type: 'button', className: 'ib', title: '위로', ariaLabel: b.name + ' 위로', disabled: !i, onclick: () => swap(i, -1) }, '↑'), h('button', { type: 'button', className: 'ib', title: '아래로', ariaLabel: b.name + ' 아래로', disabled: i === l.length - 1, onclick: () => swap(i, 1) }, '↓'), b.id ? h('button', { type: 'button', className: 'ib', title: '서랍 없애기', ariaLabel: b.name + ' 서랍 없애기', html: svg('Trash', 18), onclick: () => { el.gone = b.id; el.closest('.box').querySelector('.main1').click(); } }) : h('span', { className: 'ib' }))));
  draw1(); const r = await box('서랍 이름, 색, 차례', el, [['취소', null], ['저장', () => { if (el.gone) return { gone: el.gone }; const names = l.map(b => boxName(b.name)); if (names.some(n => !n)) return void toast('서랍의 이름을 적어 주세요.'); if (new Set(names.map(low)).size < names.length) return void toast('같은 이름의 서랍이 있어요.'); return { list: l.map((b, at) => ({ id: b.id, name: boxName(b.name), color: b.color, at })) }; }, 1]]);
  if (!r) return; if (r.list) return work(() => store.setBoxes(r.list)); const b = boxAt(r.gone), home = boxAt('').name;
  if (!b || !await sure(`'${b.name}' 서랍을 없앨까요?`, `안에 있는 카테고리와 문서는 지워지지 않고 '${home}' 서랍으로 옮겨져요. 이름이 같은 카테고리는 하나로 합쳐져요.`, '없애기')) return;
  await work(() => store.dropBox(b.id), '옮기는 중'); if (set.box === b.id) set.box = ''; toBox(view());
}
async function catToBox(c) {
  const s = h('select', { ariaLabel: '옮길 서랍' }, store.boxes.filter(b => b.id !== boxOf(c)).map(b => h('option', { value: b.id }, b.name))), to = await box(`'${shortOf(c)}' 카테고리 옮기기`, h('div', {}, h('p', {}, '어느 서랍으로 옮길까요? 안의 문서와 서브 카테고리도 함께 가요.'), s), [['취소', null], ['옮기기', () => ({ id: s.value }), 1]]); if (!to) return;
  let r = await work(() => store.sendCat(c, to.id), '옮기는 중'); if (r?.clash) { if (!await sure(`'${boxAt(to.id).name}' 서랍에 '${r.clash}' 카테고리가 이미 있어요`, '하나로 합칠까요? 문서는 모두 남아요. 이름이 같은 문서에는 번호를 붙여요.', '합치기')) return; r = await work(() => store.sendCat(c, to.id, true), '옮기는 중'); }
  if (!r) return; if (sel === c || topOf(sel) === c) sel = '*'; draw(); toast(`'${boxAt(to.id).name}' 서랍으로 옮겼어요.`, '서랍 열기', () => toBox(to.id));
}
// 문서의 글에 없는 말을 붙인 그림과 PDF의 글자에서 찾는다. 모두 있으면 처음 찾은 자리를 돌려준다
let reader = null, hits = new Map();
function inPics(n, words) { if (!reader) return null; const all = reader.all(n), z = words.map(Letters.flat); if (!all || !z.every(w => Letters.spot(all, w) >= 0)) return null; const t = reader.parts(n).find(t => reader.flat(t.at).includes(z[0])) || reader.parts(n).find(t => Letters.spot(reader.flat(t.at), z[0]) >= 0); return t && { ...t, n, many: reader.parts(n).filter(t => { const f = reader.flat(t.at); return f && z.every(w => Letters.spot(f, w) >= 0); }).length, say: Letters.near(reader.text(t.at), words[0]) }; }
const hitLine = n => { const t = hits.get(n); return t ? h('button', { className: 'hit', type: 'button', title: '이 글자가 있는 자리로 가기', onclick: e => { e.stopPropagation(); if (picked(e, n)) return; if (chosen) return choose(n); goTo(t); } }, h('b', {}, (Letters.kind(t.at) === 'pdf' ? 'PDF 속 글자' : '그림 속 글자') + (t.many > 1 ? ` (${t.many}곳)` : '')), ' ', h('span', { className: 'say' }, t.say)) : ''; };
function shown() {
  let l = store.notes.filter(inCat); const q = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const has = t => q.every(w => t.toLowerCase().includes(w));
  if (sel === '?trash') return store.bin.filter(t => has(t.from + '\n' + (Md.locked(t.text) ? '' : t.text)));
  hits = new Map(); if (q.length) l = l.filter(n => { const t = (n.name + '\n' + seen(n)).toLowerCase(), no = q.filter(w => !t.includes(w)), at = inPics(n, no.length ? no : q); if (at) hits.set(n, at); return !no.length || !!at; });   // 글에 있는 말이어도 그림 속에 또 있으면 함께 알린다
  if (sel === '?alarm') return l.filter(n => n.alarm).sort((a, b) => Alarm.at(a.alarm) - Alarm.at(b.alarm));
  if (picks.length) l = l.filter(n => { const t = tagsOf(n).map(low); return picks.every(p => t.includes(low(p))); });
  if (day) l = l.filter(n => dayKey(n.born) === day);
  return l.sort((a, b) => (a.star || 1e9) - (b.star || 1e9) || by()(a, b));
}
// ---- 찾은 글자에 색 입히기(found.js). 화면이 바뀌면 다음 그림 전에 바뀐 쪽만 다시 칠한다 ----
const GlowAt = { found: ['.list', '.t>b,.row .t,.v,.br,.cn,.say,.looks .w>b,.looks .w>small,.pic1>b,.pic1>small'], foundin: ['.pane', '.head>b,.doc,.tt,.nt,.backs button>b'] }; let glowOld = '';
function glow(name) {
  const words = Glow.wordsOf(query), [at, what] = GlowAt[name], root = document.querySelector(at), l = Glow.paint(name, root && words.length ? [...root.querySelectorAll(what)].filter(e => !e.parentElement.closest('.doc,.v')) : [], words); if (name === 'found' && root) aimCards(root, l, words.join(' ')); return l;
}
// 긴 줄의 뒤쪽에 있어 카드 밖으로 밀린 말은 보이는 데까지 내린다. 사용자가 내려 보던 카드는 건드리지 않는다
function aimCards(root, l, q) {
  const back = q !== glowOld ? [...root.querySelectorAll('.v')].filter(v => v.aim != null) : []; glowOld = q; for (const v of back) { v.aim = null; v.scrollTop = 0; }
  aims = new Map(); for (const r of l) { const v = r.startContainer.parentElement.closest('.v'); if (v && !aims.has(v)) aims.set(v, r); } aimNear();
}
// 자리를 재는 일은 느려서 화면 가까이 있는 카드만 하고, 나머지는 목록을 내릴 때 한다
let aims = new Map(), aimSoon = 0;
function aimNear() {
  aimSoon = 0; const list = document.querySelector('.list')?.getBoundingClientRect(), to = []; if (!list) return;
  const near = [...aims].filter(([v]) => { const b = v.closest('.card')?.getBoundingClientRect(); return b && v.isConnected && b.bottom > list.top - 300 && b.top < list.bottom + 600; }).map(([v, r]) => [v, r, v.getBoundingClientRect()]);   // 카드 속(content-visibility)을 재면 그 카드를 그리게 되므로 카드의 자리부터 본다
  for (const [v, r, b] of near) { aims.delete(v); if (v.scrollTop) continue; const a = r.getBoundingClientRect(); if (a.height && a.bottom > b.bottom - 4) to.push([v, a.top - b.top - b.height / 3]); }
  for (const [v, y] of to) { v.scrollTop = y; v.aim = v.scrollTop; }
}
function unfold() { const w = Glow.wordsOf(query); editor?.seek(w.length ? t => { t = t.toLowerCase(); return w.some(x => t.includes(x)); } : null); }   // 접어 둔 줄 안에서 찾았으면 찾는 동안만 펴 보인다
// 찾아서 연 문서는 찾은 글자가 보이는 자리부터
function goGlow() {
  const body = document.querySelector('.pane .body'), r = body && glow('foundin').find(r => body.contains(r.startContainer) && r.getClientRects().length); if (!r) return;
  const a = r.getBoundingClientRect(), b = body.getBoundingClientRect(); if (a.bottom > b.bottom - 8 || a.top < b.top) body.scrollTop += a.top - b.top - b.height / 3;
}
const glowSoon = new Set(), glowEye = Glow.can && new MutationObserver(l => { for (const m of l) glowSoonAt(m.target.parentElement?.closest('.pane') || m.target.closest?.('.pane') ? 'foundin' : 'found'); });
function glowSoonAt(name) { if (!glowSoon.size) requestAnimationFrame(() => { const l = [...glowSoon]; glowSoon.clear(); for (const n of l) glow(n); }); glowSoon.add(name); }
function glowWatch() { if (!Glow.can) return; document.querySelector('.main').addEventListener('scroll', () => { if (aims.size && !aimSoon) aimSoon = requestAnimationFrame(aimNear); }, true); glowEye.disconnect(); for (const s of ['.main', '.pane']) { const e = document.querySelector(s); if (e) glowEye.observe(e, { childList: true, subtree: true, characterData: true }); } }
function draw() { if (!store || !document.querySelector('.shell')) return; if (set.noTasks && sel === '?tasks' || set.noHabits && sel === '?habit') { sel = '*'; habits.who = null; if (!open) pane(); } side(); main(); head(); }

// 태그마다 문서 수, 가나다순 (왼쪽 메뉴)
function allTags() { const m = new Map(); for (const n of store.notes) if (catOf(placeOf(n)) !== TplCat && store.inView(n, view())) for (const t of tagsOf(n)) { const k = low(t); m.has(k) ? m.get(k)[1]++ : m.set(k, [t, 1]); } return [...m.values()].sort((a, b) => Names1.compare(a[0], b[0])); }
const habits = habitScreen({ h, svg, ib, toNow, box, sure, menu, palette, toast, emojiBox, work: (...a) => work(...a), store: () => store, mail: () => set.email, shut: v => { if (v !== undefined) { set.habitShut = v; keep(); } return set.habitShut; }, redraw: () => { if (sel === '?habit') main(); }, pane: () => { if (!open) pane(); } });
// ---- 달력으로 보기(month.js) ----
const monthly = () => set.month && !['?trash', '?alarm', '?look', '?habit'].includes(sel);
// 할일 문서에 담긴 할일들. 구글에서 받은 것이 없으면 문서의 글을 본다. 같은 목록을 두 문서가 보여 주면 한 번만
function monthTodos(from, to) {
  if (set.noTasks || picks.length) return []; const o = [], ids = new Set(), names = new Set(), texts = [];
  for (const n of store.notes.filter(n => n.todo && inCat(n))) {
    const v = tasks?.view(n); if (!v?.todos) { if (!n.locked) texts.push(n); continue; }
    for (const t of [...[...v.todos.values()].flat(), ...v.out ? [] : tasks.ended(v.link.email, v.parts.map(s => s.list), from, to)]) if (!ids.has(t.id)) { ids.add(t.id); names.add(t.title + '|' + t.due); o.push(jobOf(t, n, v.link.email)); }
  }
  for (const n of texts) for (const t of TodoText.parse(n.text, []).todos) { const k = t.title + '|' + (t.due || null); if (!names.has(k)) { names.add(k); o.push(jobOf(t, n)); } }
  return o.filter(x => fits(true, x.title, x.notes));
}
const jobOf = (t, n, email) => ({ n, email, id: t.id, title: t.title, notes: t.notes || '', due: t.due, dead: t.dead, done: !!t.done });
const months = monthScreen({ h, svg, ib, toNow, shut, colorOf: k => colorOf(k), pop: (at, el, gone) => { const e = { type: '', currentTarget: at, preventDefault() { }, stopPropagation() { } }; menu(e, [el], true); menuEl.classList.add('mPop'); menuEl.role = 'dialog'; menuEl.gone = gone; if (innerWidth >= 600) { const r = at.getBoundingClientRect(), b = menuEl.getBoundingClientRect(); menuEl.style.left = Math.max(8, r.right + 6 + b.width < innerWidth ? r.right + 6 : r.left - b.width - 6) + 'px'; menuEl.style.top = Math.max(8, Math.min(r.top, innerHeight - b.height - 8)) + 'px'; } }, c: {
  month: () => month, go: d => { month = d; side(); main(); }, hide: v => { if (v !== undefined) { set.monthHide = v; keep(); main(); } return set.monthHide; }, narrow: () => innerWidth < 600, useTodos: () => !set.noTasks && ((!!tasks || demo) || store.notes.some(n => n.todo)),
  notes: () => shown().filter(n => !n.todo), todos: monthTodos, rings: () => picks.length ? [] : todoRings(true).filter(x => inCat(x.n)), job: (t, n) => jobOf(t, n), title: n => n.locked && nameless(n) ? '잠긴 문서' : titleOf(n), color: n => store.colorOf(placeOf(n), n.own), show: n => show(n),
  tick: e => e.email && e.id && TaskLogin.has(e.email) && tasks?.find(e.email, e.id) ? on => tasks.edit(e.email, e.id, { done: on }) : null } });
const habitCount = () => { const [k, n] = habits.left(); return n ? k + '/' + n : ''; };
function side() {
  const now = view(), here = n => store.inView(n, now), bb = document.querySelector('.boxBtn'), bx = now !== '*' && boxAt(now); if (sel && !/^[?*]/.test(sel) && isLoose(sel)) sel = '';   // 미분류는 어느 서랍이든 ''로 본다
  bb.style.cssText = bx ? `color:${boxInk(bx)};background:${boxInk(bx)}22` : ''; bb.innerHTML = cabinet('', boxed() ? 20 : 20); if (boxed()) bb.append(h('span', {}, bx ? bx.name : '모두')); bb.title = bb.ariaLabel = !boxed() ? '서랍 (메모를 개인과 업무처럼 나눠 보기)' : `서랍: ${bx ? bx.name : '모두 보기'} (눌러서 바꾸기)`; bb.classList.toggle('named', boxed());
  if (now !== '*' && sel && sel !== VoiceCat && sel !== TplCat && topOf(sel) !== VoiceCat && !/^[?*]/.test(sel) && boxOf(sel) !== now) { sel = '*'; picks = []; }
  if (sel && sel !== VoiceCat && sel !== TplCat && !/^[?*]/.test(sel) && !store.tree().includes(sel)) { sel = '*'; picks = []; }   // 보던 카테고리가 없어졌으면 전체로
  const el = document.querySelector('.side'), top = el.querySelector('.cats')?.scrollTop || 0, count = c => store.notes.filter(n => catOf(placeOf(n)) === c || c && topOf(catOf(placeOf(n))) === c).length;
  const own = key => key && key !== VoiceCat && key !== TplCat && !/^[?*]/.test(key), cat = (key, icon, name, n, dot, cls = '') => { const b = h('button', { className: 'cat ' + cls + (sel === key ? ' on' : ''), onclick: () => pick(key), oncontextmenu: e => { if (own(key)) catMenu(e, key); } }, icon, h('span', { className: 'n' }, name), dot ? h('span', { className: 'd', style: 'background:' + dot }) : null, h('span', { className: 'c' }, n || '')); b.dataset.key = key; if (!own(key)) return b; b.draggable = true; b.drag = { cat: key }; const par = store.seen().some(c => topOf(c) === key), hid = set.catsShut.includes(key); return h('div', { className: 'catw' + (par ? ' par' : '') }, b, par ? ib(hid ? 'Right' : 'Down', hid ? '서브 카테고리 펼치기' : '접기', () => { set.catsShut = hid ? set.catsShut.filter(c => c !== key) : [...set.catsShut, key]; keep(); if (!hid && topOf(sel) === key) pick(key); else side(); }, 'foldc') : null, ib('More', shortOf(key) + ' 메뉴', e => catMenu(e, key))); };
  const fold = (t, k, more) => h('div', { className: 'lab' + (k === 'tagsShut' ? ' tags1' : ' cats1') }, h('button', { type: 'button', ariaExpanded: String(!set[k]), title: t + (set[k] ? ' 펼치기' : ' 접기'), onclick: () => { set[k] = !set[k]; keep(); side(); } }, h('span', {}, t), more ? null : h('span', { html: svg(set[k] ? 'Right' : 'Down', 14) })), more, more ? ib(set[k] ? 'Right' : 'Down', t + (set[k] ? ' 펼치기' : ' 접기'), () => { set[k] = !set[k]; keep(); side(); }, 'foldl') : null);
  const tpls = sel === TplCat || store.notes.some(n => catOf(placeOf(n)) === TplCat); document.querySelector('.rail .tpl1').hidden = !tpls;   // 템플릿은 카테고리 목록이 아니라 휴지통 위에. 등록한 것이 있을 때만
  const rings = store.notes.filter(n => n.alarm && here(n)).length + todoRings().length + habitRings().length, bell = document.querySelector('.rail .railBell'); bell.querySelector('.num1')?.remove(); if (rings) bell.append(h('span', { className: 'num1' }, rings > 99 ? '99+' : rings)); bell.ariaLabel = '알람' + (rings ? ' ' + rings + '개' : '');
  for (const b of document.querySelectorAll('.rail [data-key]')) { b.classList.toggle('on', b.dataset.key === sel); b.ariaCurrent = b.dataset.key === sel ? 'page' : null; }
  const tags = allTags(); if (sel.startsWith(TagKey) && !tags.some(([t]) => low(t) === low(sel.slice(2)))) { sel = '*'; picks = []; }
  const ic = (n, c) => h('span', { html: svg(n), style: c ? 'color:' + c : '' });
  const one = c => { const k = store.catColor(c), e = store.icon(c); return cat(c, e ? h('span', { className: 'e' }, e) : ic('FolderOn', colorOf(k || 'yellow')[4]), shortOf(c), count(c), colorOf(k || 'yellow')[4], topOf(c) ? 'sub' : ''); };
  const cats = h('div', { className: 'cats', role: 'group' }, boxed() ? h('button', { className: 'boxTop', type: 'button', ariaHasPopup: 'menu', title: '서랍 고르기', style: bx ? `color:${boxInk(bx)};background:${boxInk(bx)}22` : '', onclick: boxMenu }, h('span', { html: cabinet('') }), h('b', {}, bx ? bx.name : '모두 보기'), h('span', { html: svg('Down', 16) })) : null, cat('*', ic('Stack'), '전체', store.notes.filter(n => catOf(placeOf(n)) !== TplCat && here(n)).length), cat('', ic('Tray'), '미분류', store.notes.filter(n => isLoose(catOf(placeOf(n))) && !n.todo && (now === '*' || boxOf(catOf(placeOf(n))) === now)).length, colorOf('gray')[4]),
    cat(VoiceCat, ic('Mic', '#D9534F'), VoiceCat, count(VoiceCat), store.catColor(VoiceCat) ? colorOf(store.catColor(VoiceCat))[4] : null), store.tree().filter(c => topOf(c) === VoiceCat).map(one), cat('?look', ic('Picture'), '빠른보기'), (tasks || demo) && !set.noTasks ? cat('?tasks', ic('Task', 'var(--sat)'), 'Google Tasks', store.notes.filter(n => n.todo).length) : null, set.noHabits ? null : cat('?habit', ic('Habit', 'var(--teal)'), '루틴', habitCount()), cat('?alarm', ic('Bell'), '알람', rings, null, 'phone1'), tpls ? cat(TplCat, ic('Form'), TplCat, count(TplCat), null, 'phone1') : null, cat('?trash', ic('Trash'), '휴지통', store.bin.length, null, 'phone1'),   // 이 셋은 아이콘 줄에도 있어서 그 줄이 보이는 넓은 화면에서는 숨긴다(사용자 결정)
    fold('카테고리', 'catsHid', ib('Add', '카테고리 만들기', () => newCat(''))),
    set.catsHid ? null : (now === '*' && boxed() ? store.boxes : [null]).flatMap(b => { const l = store.tree().filter(c => c !== VoiceCat && c !== TplCat && topOf(c) !== VoiceCat && !set.catsShut.includes(topOf(c)) && (b ? boxOf(c) === b.id : now === '*' || boxOf(c) === now)).map(one); return b && l.length ? [h('div', { className: 'boxLab', style: 'color:' + boxInk(b) }, b.name), ...l] : l; }),
    fold('태그', 'tagsShut'), set.tagsShut ? null : tags.length ? tags.map(([t, n]) => cat(TagKey + t, ic('TagOn', '#12AFC4'), t, n)) : h('p', { className: 'tip1' }, '본문에 #부가세 처럼 붙여 쓰면 여기에 모여요.'));
  el.replaceChildren(h('header', { className: 'sideTop' }, h('b', {}, '메뉴'), ib('Close', '메뉴 닫기', () => document.querySelector('.shell').classList.remove('open'))), cats, days(), h('div', { className: 'sync', style: 'font-size:13px;color:var(--dim);padding:6px 4px 0' }, line())); cats.scrollTop = top;
}
// 달력. 왼쪽 메뉴의 아래에 있고, 폰에서는 좁아서 정렬 단추 옆의 단추를 누르면 아래로 펼쳐진다(down)
function days() {
  const y = month.getFullYear(), m = month.getMonth(), first = new Date(y, m, 1), has = new Set(store.notes.filter(inCat).map(n => dayKey(n.born))), now = dayKey(new Date());
  const choose1 = k => { uncover(); day = day === k ? null : k; if (sel === '?trash' || sel === '?alarm' || sel === '?habit') { const was = sel; sel = '*'; if (was === '?habit') { habits.who = null; if (!open) pane(); } } if (monthly()) { const d = new Date(Math.floor(k / 1e4), Math.floor(k / 100) % 100, k % 100); day = null; month = d; draw(); return months.open(d); } draw(); };
  // "오늘": 이번 달로. 고른 날짜가 있거나 이미 이번 달이면 오늘을 고른다(다른 날을 고른 뒤 눌러도 반응이 있게, 사용자 요청). PC는 Overview.cs의 GoToday
  const go = d => () => { const t = new Date(), here = y === t.getFullYear() && m === t.getMonth(); month = d ? new Date(y, m + d, 1) : t; if (!d && !monthly() && !['?trash', '?alarm', '?habit'].includes(sel) && (day || here)) { if (day !== now) return choose1(now); } side(); if (monthly()) list(); };
  // 접어 두면 오늘 날짜와 요일을 보여 준다. 날짜를 골라 두었으면 그 날짜를 보여 준다
  const t = new Date(), full = set.days, name = full ? `${y}년 ${m + 1}월` : day ? `<span class="held">${Math.floor(day / 100) % 100 + 1}월 ${day % 100}일만 보는 중</span>` : `${t.getFullYear()}년 ${t.getMonth() + 1}월 ${t.getDate()}일 <span class="${['sun', , , , , , 'sat'][t.getDay()] || ''}">(${'일월화수목금토'[t.getDay()]})</span>`;
  const head = h('header', {}, h('button', { style: 'flex:1 0 auto;display:flex;align-items:center;min-height:32px', title: set.days ? '달력 접기' : '달력 펼치기', onclick: () => { set.days = !set.days; keep(); side(); }, html: svg(set.days ? 'Down' : 'Right', 14) + `<b>${name}</b>` }), full ? [ib('Left', '이전 달', go(-1)), toNow(go(0)), ib('Right', '다음 달', go(1))] : null);
  if (!full) return h('div', { className: 'days' }, head);
  const g = h('div', { className: 'grid7' }, [...'일월화수목금토'].map((d, i) => h('span', { className: ['sun', , , , , , 'sat'][i] || '' }, d)));
  for (let i = 0; i < 42; i++) { const d = new Date(y, m, 1 - first.getDay() + i), k = dayKey(d); if (i > 27 && i % 7 === 0 && d.getMonth() !== m) break; g.append(h('button', { className: [d.getMonth() !== m && 'out', ['sun', , , , , , 'sat'][d.getDay()], has.has(k) && 'has', k === now && 'now', k === day && 'sel'].filter(Boolean).join(' '), ariaLabel: `${d.getMonth() + 1}월 ${d.getDate()}일`, onclick: () => choose1(k) }, d.getDate())); }
  return h('div', { className: 'days' }, head, g);
}
// ---- 끌어서 옮기기: 문서를 카테고리나 휴지통으로, 휴지통의 문서를 카테고리로, 카테고리를 다른 자리나 다른 카테고리 안으로 ----
let drag = null, aim = null;
const movable = (el, d) => { el.draggable = true; el.drag = d; return el; };
function unaim() { document.querySelectorAll('.aim,.aimTop,.aimEnd').forEach(x => x.classList.remove('aim', 'aimTop', 'aimEnd')); aim = null; }
// 놓을 곳을 정해 aim에 담는다. 놓을 수 없는 자리면 null
function aimAt(e) {
  unaim(); const b = e.target.closest?.('.cat,.rail .bin1'); if (!b) return; const key = b.dataset.key; if (key === TplCat) return;
  if (!drag.cat) { if (key === '*' || key[0] === '?' && key !== '?trash' || drag.bin && key === '?trash' || drag.all?.every(n => n.todo) && key !== '?trash') return; if (key === VoiceCat && !(drag.bin ? [drag.bin] : drag.all.filter(n => !n.todo)).every(isVoice)) return; if (drag.all && key !== '?trash' && drag.all.every(n => n.todo || (key ? key === catOf(placeOf(n)) : isLoose(catOf(placeOf(n))) && (view() === '*' || boxOf(catOf(placeOf(n))) === view())))) return; b.classList.add('aim'); aim = { key }; return; }
  if (!key || /^[?*]/.test(key) || key === VoiceCat || topOf(key) === VoiceCat || key === drag.cat || topOf(key) === drag.cat || boxOf(key) !== boxOf(drag.cat)) return; const all = store.tree().filter(c => boxOf(c) === boxOf(key)), r = b.getBoundingClientRect(), y = (e.clientY - r.top) / r.height, whole = all.some(c => topOf(c) === drag.cat);
  if (!whole && !topOf(key) && key !== topOf(drag.cat) && y > .27 && y < .73) { b.classList.add('aim'); aim = { top: key, before: null }; return; }   // 줄 가운데는 그 안으로, 줄 사이는 그 자리로
  let after = y >= .5, top = topOf(key); if (after && !top && all.some(c => topOf(c) === key && c !== drag.cat)) { if (whole) return; top = key; } if (whole && top) return;
  const next = all.filter(c => c !== drag.cat && topOf(c) === top); aim = { top, before: after ? top === key ? next[0] : next[next.indexOf(key) + 1] ?? null : key }; b.classList.add(after ? 'aimEnd' : 'aimTop');
}
function dropped() {
  const d = drag, a = aim; drag = null; unaim(); if (!a) return;
  if (d.cat) return work(async () => { const now = await store.putCat(d.cat, a.top, a.before); if (sel === d.cat) sel = now; draw(); }, '옮기는 중');
  if (a.key === '') a.key = looseHere(); if (d.bin) return work(() => store.restore(d.bin, a.key)); const l = d.all; if (a.key === '?trash') { if (l.length > 1) chosen = null; toss(l); return main(); } if (l.length < 2) return work(() => store.move(d.note, a.key));
  const go = l.filter(n => !n.todo); sendMany(go, a.key); if (go.length < l.length) toast(`${go.length}개를 옮겼어요. 할일 문서 ${l.length - go.length}개는 그대로 뒀어요.`);
}
// 손가락으로 길게 누르면 오른쪽 단추처럼 메뉴가 나온다. 끌 수 있는 것을 길게 누르면 폰이 끌기로 알기 때문에, 손가락일 때는 끌기를 끄고 직접 잰다
function holding(root) {
  let timer = 0, at = null, mine = false; const stop = () => { clearTimeout(timer); at = null; };
  root.addEventListener('pointerdown', e => {
    stop(); const el = e.target.closest('.cat,.card,.row,.boxBtn'); if (!el) return; const touch = e.pointerType === 'touch'; if (el.drag) el.draggable = !touch; if (!touch || !e.isPrimary) return;
    at = [e.clientX, e.clientY]; let to = e.target; timer = setTimeout(() => { const [clientX, clientY] = at; at = null; if (!to.isConnected) to = document.elementFromPoint(clientX, clientY); if (!to || !root.contains(to)) return;   // 누르는 사이 목록이 새로 그려졌으면 그 자리의 새것으로
      mine = !to.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX, clientY })); }, 550);
  });
  root.addEventListener('pointermove', e => { if (at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 10) stop(); });
  for (const t of ['pointerup', 'pointercancel']) root.addEventListener(t, stop);
  root.addEventListener('contextmenu', e => { if (!e.isTrusted) return; stop(); if (mine) { e.preventDefault(); e.stopPropagation(); } }, true);   // 폰이 먼저 알려 주면 그것을 쓰고, 늦게 오면 버린다
  addEventListener('pointerdown', () => { mine = false; }, true);
  addEventListener('click', e => { if (mine && e.detail) { e.preventDefault(); e.stopPropagation(); } }, true);   // 손을 뗄 때 문서가 열리거나, 손가락 밑에 나온 메뉴가 눌리지 않게
}
function dragging(root) {
  root.addEventListener('dragstart', e => {
    const el = e.target.closest?.('[draggable=true]'); if (!el?.drag) return; drag = el.drag; if (drag.note) drag = { note: drag.note, all: chosen?.has(drag.note) ? picking() : [drag.note] }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.clearData(); e.dataTransfer.setData('text/x-thync', '1');
    const g = h('div', { className: 'ghost' }, drag.cat ? shortOf(drag.cat) : drag.all?.length > 1 ? `문서 ${drag.all.length}개` : leafOf(drag.note?.name ?? drag.bin.from)); document.body.append(g); e.dataTransfer.setDragImage(g, -12, -8); setTimeout(() => g.remove());
  });
  root.addEventListener('dragover', e => { if (!drag) return; aimAt(e); if (aim) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } });
  root.addEventListener('drop', e => { if (drag) { e.preventDefault(); e.stopPropagation(); dropped(); } }, true); document.addEventListener('dragend', () => { drag = null; unaim(); });
}
const putCat = (c, top, before) => { drag = { cat: c }; aim = { top, before }; dropped(); };
async function putBox(c) {   // 끌 수 없는 폰에서도 옮길 수 있게 메뉴로도 둔다
  const s = h('select', { ariaLabel: '옮길 곳' }, store.tree().filter(x => !topOf(x) && x !== VoiceCat && x !== TplCat && x !== c && x !== topOf(c) && boxOf(x) === boxOf(c)).map(x => h('option', { value: x }, plainOf(x)))), to = await box(`'${shortOf(c)}' 옮기기`, h('div', {}, h('p', {}, '어느 카테고리 안에 넣을까요?'), s), [['취소', null], ['옮기기', () => s.value, 1]]); if (to) putCat(c, to, null);
}
async function newCat(top) { const n = await askText(top ? '서브 카테고리 만들기' : '카테고리 만들기', top ? `'${plainOf(top)}' 안에 만들어요.` : boxed() ? `'${boxAt(view() === '*' ? '' : view()).name}' 서랍에 만들어요.` : ''); const s = n && Md.sanitize(n.replace(/›/g, ' ')); if (s === TplCat && !top) return toast(NotTpl); if (s && await work(async () => { await store.addCat(s, top, view() === '*' ? '' : view()); return true; }) && (set.catsHid || set.catsShut.includes(top))) { set.catsHid = false; set.catsShut = set.catsShut.filter(c => c !== top); keep(); side(); } }
function catMenu(e, c) {
  menu(e, [!topOf(c) && ['서브 카테고리 만들기', () => newCat(c)],
    ['이름 바꾸기', async () => { const n = await askText('카테고리 이름 바꾸기', '', shortOf(c)), s = n && Md.sanitize(n.replace(/›/g, ' ')); if (s === TplCat && !topOf(c)) return toast(NotTpl); if (s) await work(() => store.renameCat(c, s)); }],
    !store.tree().some(x => topOf(x) === c) && store.tree().some(x => !topOf(x) && x !== VoiceCat && x !== TplCat && x !== c && x !== topOf(c) && boxOf(x) === boxOf(c)) && ['다른 카테고리 안으로 옮기기', () => putBox(c)], boxed() && ['다른 서랍으로 옮기기', () => catToBox(c)], topOf(c) && ['밖으로 꺼내기', () => putCat(c, '', null)],
    ['아이콘 변경', () => emojiBox(`'${shortOf(c)}' 아이콘 변경`, f => work(() => store.catIcon(c, f?.name)), true, store.catLook(c, '/*icon'))],
    h('div', { style: 'padding:4px 12px;font-size:13.5px' }, '카테고리 색'), palette(store.catLook(c, '/'), k => work(() => store.catColorSet(c, k))), store.catLook(c, '/') && [topOf(c) ? '위 카테고리 색 따르기' : '색 없음', () => work(() => store.catColorSet(c, null))], '-',
    ['카테고리 삭제 (문서는 미분류로)', async () => { if (await sure(`'${shortOf(c)}' 카테고리를 삭제할까요?`, "안에 있는 문서는 지워지지 않고 '미분류'로 옮겨져요." + (store.tree().some(x => topOf(x) === c) ? ' 서브 카테고리와 그 안의 문서는 그대로 남고, 밖으로 나와요.' : ''), '삭제')) { await work(() => store.dropCat(c), '옮기는 중'); if (sel === c) pick('*'); } }]]);
}

// ---- 문서 목록 위의 태그 줄: 평소에는 한 줄, "더보기"로 펼쳐도 세 줄까지만 보이고 나머지는 그 안에서 내려 본다. PC용 Overview.cs의 FitPills와 같다 ----
let tagWide = false, tagWord = null; const tagSize = new ResizeObserver(() => fitTags());
const tagFind = h('div', { className: 'find tagFind', html: svg('Search', 16) });
function setWide(on) { tagWide = on; tagWord.value = ''; fitTags(); const p = document.querySelector('.pills'); if (p) p.scrollTop = p.scrollLeft = 0; if (on && matchMedia('(hover:hover)').matches) tagWord.focus(); }
// 넓은 화면에서는 PC처럼 검색 칸 위, 제목 오른쪽에 둔다. 제목 옆에 자리가 모자라면 제목 아랫줄에, 폰에서는 검색 칸 아래에 둔다
let tagBeside = false;
function putTags(bar) {
  const top = document.querySelector('.main>.top'), row = bar.querySelector('.pills'), find = document.querySelector('.main>.find'); if (!top || !row || !find) return;
  const mine = bar.contains(document.activeElement), move = (ok, go) => { if (!ok) { go(); if (mine) tagWord.focus(); } }, wide = innerWidth >= 600;
  if (!wide) return move(find.nextSibling === bar, () => find.after(bar));
  // 문서를 고르는 동안에는 PC처럼 제목 옆의 태그를 숨긴다. 줄이 따로 있었으면 그대로 두어 목록이 움직이지 않는다
  if (top.matches('.pickBar')) { bar.hidden = tagBeside && !tagWide; return move(find.previousSibling === bar, () => find.before(bar)); }
  move(bar.parentNode === top, () => top.querySelector('h1').after(bar));
  const r = document.createRange(), w = e => e.getBoundingClientRect().width, css = getComputedStyle(top); r.selectNodeContents(top.querySelector('h1'));
  const room = top.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - Math.min(w(r), 320) - [...top.children].filter(e => e !== bar && e.tagName !== 'H1' && e.offsetWidth).reduce((n, e) => n + w(e) + 8, 16);
  tagBeside = room >= Math.min(200, [...row.children].reduce((n, e) => n + w(e) + 6, 0)); top.classList.toggle('tagged', tagBeside); top.classList.toggle('spread', !tagBeside);
}
function fitTags() {
  const bar = document.querySelector('.bar'), box = bar?.querySelector('.pills'); if (!box) return; const more = bar.querySelector('.moreTags'), all = [...box.children], q = tagWord.value.trim().replace(/^#/, '');
  const at = [box.scrollTop, box.scrollLeft]; for (const b of all) b.hidden = false; bar.classList.remove('wide', 'beside'); more.hidden = true; putTags(bar); const over = box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1, wide = over && tagWide;
  more.hidden = !over; bar.classList.toggle('wide', wide); if (wide && bar.parentNode.matches('.top')) bar.parentNode.classList.replace('tagged', 'spread'); bar.classList.toggle('beside', wide && bar.clientWidth >= 560); let none = false;
  if (wide && q) { for (const b of all) b.hidden = b.dataset.tag != null && TagFind.fit(b.dataset.tag, q) < 0; none = !all.some(b => b.dataset.tag != null && !b.hidden); }
  tagFind.classList.toggle('none1', none); [box.scrollTop, box.scrollLeft] = at;
  // 접혀서 안 보이는 고른 태그는 단추에 이름을 적어 준다
  const r = box.getBoundingClientRect(), hid = over && !wide ? all.filter(b => { const x = b.getBoundingClientRect(); return b.classList.contains('on') && b.dataset.tag != null && (x.top > r.bottom - 5 || x.right > r.right + 5 || x.left < r.left - 5); }) : [];
  more.textContent = wide ? '접기' : hid.length ? `더보기 (#${hid[0].dataset.tag}${hid.length > 1 ? ' 외 ' + (hid.length - 1) : ''})` : '더보기'; more.ariaExpanded = String(wide);
}
tagWord = h('input', { type: 'search', ariaLabel: '태그 찾기', placeholder: '태그 찾기', enterKeyHint: 'search', oninput: () => { fitTags(); document.querySelector('.pills').scrollTop = 0; }, onkeydown: e => {
  if (e.isComposing) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (tagWord.value) { tagWord.value = ''; fitTags(); } else setWide(false); }
  if (e.key === 'Enter' && tagWord.value.trim().replace(/^#/, '')) { e.preventDefault(); document.querySelector('.pills [data-tag]:not([hidden]):not(.on)')?.click(); tagWord.select(); }
} });
tagFind.append(tagWord, h('span', { className: 'no1' }, '없는 태그예요'), h('button', { type: 'button', className: 'wipe', title: '지우기', ariaLabel: '지우기', onclick: () => { tagWord.value = ''; fitTags(); tagWord.focus(); } }, '×'));

function main() {
  if (day && monthly()) { month = new Date(Math.floor(day / 1e4), Math.floor(day / 100) % 100, 1); day = null; }   // 달력은 날짜로 거르지 않는다(다른 기기에서 달력으로 바꿨을 때)
  const el = document.querySelector('.main'), was = el.querySelector('.list')?.scrollTop || 0, input = el.querySelector('.find:not(.tagFind) input'), focus = input && document.activeElement === input, tagIn = document.activeElement === tagWord, pillsWas = el.querySelector('.pills'), pillsAt = [pillsWas?.scrollTop || 0, pillsWas?.scrollLeft || 0];
  const again = h('div', { className: 'again', hidden: state !== 'login' }, h('span', {}, '구글 연결 시간이 끝났어요.'), h('button', { onclick: reconnect }, '다시 연결')), sideBtn = h('button', { className: 'sideBtn', type: 'button', role: 'switch', onclick: () => { set.side = !set.side; keep(); if (!set.side && open) close(); sided(); }, html: svg('Side', 20) + '<i></i>' }), menuBack = set.fold ? ib('MenuOpen', '왼쪽 메뉴 펴기', () => foldTo(false), 'foldBtn') : null;
  if (sel === '?habit') { if (habits.moving) return; habits.main(el, [again, h('header', { className: 'top' }, menuBack || '', h('h1', {}, '루틴'), sideBtn)]); return sided(); }
  const trash = sel === '?trash', name = sel === '*' ? '전체' : sel === '' ? '미분류' : trash ? '휴지통' : sel === '?alarm' ? '알람' : sel === '?look' ? '빠른보기' : sel === '?tasks' ? 'Google Tasks' : sel.startsWith(TagKey) ? '#' + sel.slice(2) : plainOf(sel), bx = view() !== '*' && boxAt(view());
  const top = chosen ? pickBar() : h('header', { className: 'top' }, menuBack, h('h1', {}, bx && !trash && sel !== TplCat && sel !== '?tasks' && sel !== VoiceCat ? h('span', { className: 'boxHead', style: 'color:' + boxInk(bx) }, bx.name, h('i', {}, ' · ')) : null, name),
    trash ? store.bin.length ? h('button', { className: 'pill red1', onclick: async () => { if (await sure(`휴지통의 문서 ${store.bin.length}개를 모두 비울까요?`, '비운 문서는 구글드라이브의 휴지통에 30일 동안 남아 있어요.', '비우기')) work(() => store.purge(store.bin), '비우는 중'); } }, '휴지통 비우기') : null
      : [...sel === '?alarm' || monthly() ? [] : [ib('Sort', '정렬', e => menu(e, ['최근 수정순', '최근 작성순', '제목 가나다순'].map((t, i) => [(sortNow() === i ? '✓ ' : '') + t, () => sortTo(i)])))], sel === '?look' ? null : viewSwitch()],
    trash ? viewSwitch() : null,
    sideBtn);
  const tags = new Map(); if (!trash && sel !== '?alarm' && sel !== '?look') for (const n of store.notes.filter(inCat)) for (const t of tagsOf(n)) { const k = low(t); tags.has(k) ? tags.get(k)[1]++ : tags.set(k, [t, 1]); }
  const voices = sel === VoiceCat ? store.notes.filter(voiceLoose) : [];
  const pills = h('div', { className: 'pills' }, sel === '?tasks' && tasks ? [h('button', { className: 'pill new2', onclick: newTodo }, '+ 할일 문서 만들기'), ...tasks.accounts.map(e => h('button', { className: 'pill', onclick: v => menu(v, [[TaskLogin.has(e) ? '다시 로그인' : '다시 연결', () => todo.signIn(e)], ['이 아이디 로그아웃', async () => { if (!tasks.ops.some(o => o.email === e) || await sure('아직 구글에 보내지 못한 할일이 있어요', '로그아웃하면 그 내용은 사라져요.', '그래도 로그아웃')) tasks?.signOut(e); }]]) }, e + (TaskLogin.has(e) ? '' : ' (연결 끊김)')))] : null, sel === VoiceCat && voices.length ? h('button', { className: 'pill new2', title: '미분류에 있는 음성 메모를 이 칸으로 옮겨요', onclick: () => sendMany(voices, VoiceCat) }, `미분류의 음성 메모 ${voices.length}개 가져오기`) : null, day ? h('button', { className: 'pill day', onclick: () => { day = null; draw(); } }, `${Math.floor(day / 100) % 100 + 1}월 ${day % 100}일 ×`) : null,
    [...tags.values()].filter(t => !sel.startsWith(TagKey) || low(t[0]) !== low(sel.slice(2))).sort((a, b) => b[1] - a[1] || Names1.compare(a[0], b[0])).map(([t, n]) => { const on = picks.some(p => low(p) === low(t)); return h('button', { className: 'pill' + (on ? ' on' : ''), ariaPressed: String(on), 'data-tag': t, onclick: () => { picks = on ? picks.filter(p => low(p) !== low(t)) : [...picks, t]; main(); } }, '#' + t + ' ', h('b', { className: 'num' }, n)); }));
  const bar = h('div', { className: 'bar' }, pills.children.length ? [tagFind, h('button', { type: 'button', className: 'moreTags', onclick: () => setWide(!tagWide) }), pills] : null);
  // 검색 칸은 늘 보인다(사용자 결정). 다시 그려도 치던 칸을 그대로 쓴다
  const word = input || h('input', { type: 'search', ariaLabel: '검색', value: query, enterKeyHint: 'search', oninput: e => { query = e.target.value; list(); unfold(); if (Glow.can) glowSoonAt('foundin'); }, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); } });
  if (word.value !== query) word.value = query;
  word.placeholder = (sel === '?look' ? '이름, 링크, 그림, PDF' : '제목, 내용, 태그, 그림, PDF') + (innerWidth < 480 ? ' 찾기' : ' 속 글자 찾기');
  const find = h('div', { className: 'find', html: svg('Search', 18) }); find.append(word, h('button', { type: 'button', className: 'wipe', title: '지우기', ariaLabel: '지우기', onclick: () => { word.value = query = ''; list(); unfold(); if (Glow.can) glowSoonAt('foundin'); } }, '×'));
  const box1 = h('div', { className: 'list' });
  el.replaceChildren(again, top, find, bar, box1); sided(); list(); box1.scrollTop = was; if (focus) input.focus(); tagSize.disconnect(); if (pills.isConnected) { [pills.scrollTop, pills.scrollLeft] = pillsAt; fitTags(); [pills.scrollTop, pills.scrollLeft] = pillsAt; tagSize.observe(bar); tagSize.observe(top); if (tagIn && bar.classList.contains('wide')) tagWord.focus(); }
}
// 찾는 말이 다른 서랍에도 있으면 알려 준다
function elsewhere() {
  const q = query.trim(); if (!q || view() === '*' || sel === '?alarm' || sel === '?look') return ''; const words = q.toLowerCase().split(/\s+/), k = store.notes.filter(n => !store.inView(n, view()) && !store.unused(n) && catOf(placeOf(n)) !== TplCat && (t => words.every(w => t.includes(w)))((n.name + '\n' + seen(n)).toLowerCase())).length;
  return k ? h('button', { type: 'button', className: 'far1', onclick: () => { const q = query; toBox('*'); query = q; main(); } }, `다른 서랍에도 ${k}개 있어요. 모두 보기`) : '';
}
// 알람 묶음의 제목. 누르면 접히고 다시 누르면 펴진다. 접은 것은 앱을 켜 둔 동안만 기억한다(PC의 RingHead)
const RingHabit = -1, shutRings = new Set();
function ringHead(k, name, count) {
  const shut = shutRings.has(k);
  return h('h2', { className: 'grp' + (k ? '' : ' late') }, h('button', { type: 'button', className: shut ? 'shut' : '', ariaExpanded: String(!shut), title: shut ? '펼치기' : '접기', onclick: () => { shutRings.delete(k) || shutRings.add(k); const i = [...document.querySelectorAll('.grp button')].indexOf(document.activeElement); list(); document.querySelectorAll('.grp button')[i]?.focus(); } }, h('span', { className: 'ar', html: svg('Down', 14) }), name, h('small', {}, String(count))));
}
// 보기 단추: 미리보기, 제목, 달력을 어느 화면에서나 따로 꺼내 둔다(사용자 결정 2027-01-03, 폰도 같음). 휴지통과 알람은 날짜로 늘어놓을 것이 아니라서 달력이 없다
function viewSwitch() {
  const now = monthly() ? 2 : set.rows ? 1 : 0, all = [['Grid', '미리보기'], ['Bullets', '제목보기'], ['Cal', '달력']].slice(0, sel === '?trash' || sel === '?alarm' ? 2 : 3);
  return h('div', { className: 'views', role: 'group', ariaLabel: '보기' }, all.map(([i, t], k) => h('button', { type: 'button', title: t, ariaLabel: t, ariaPressed: String(k === now), className: k === now ? 'on' : '', html: svg(i, 20), onclick: () => { if (k !== now) { viewTo(k); document.querySelectorAll('.views button')[k]?.focus({ preventScroll: true }); } } })));
}
function viewTo(k) { if (k < 2) set.rows = k === 1; if (k === 2) { set.month = true; month = day ? new Date(Math.floor(day / 1e4), Math.floor(day / 100) % 100, 1) : month; day = null; chosen = null; } else if (sel !== '?trash' && sel !== '?alarm') set.month = false; keep(); draw(); }
function list() {
  if (sel === '?habit') return; if (sel === '?look') return looks(); if (monthly()) return months.draw(document.querySelector('.list'));
  const el = document.querySelector('.list'), trash = sel === '?trash', l = shown(), far = trash ? '' : elsewhere(), jobs = sel === '?alarm' ? todoRings(true) : [], rings = sel === '?alarm' ? habitRings(true) : []; el.className = 'list' + (set.rows ? '' : ' cards');
  const wait = !trash && query.trim() && reader?.left().length, more = wait ? h('p', { className: 'unread' }, `아직 글자를 읽지 않은 그림과 PDF가 ${wait}개 있어요. 싱크메모를 켜 두면 차례대로 읽어요.`) : '', tail = [far, more].filter(Boolean);
  if (!l.length && !jobs.length && !rings.length) return el.replaceChildren(h('div', { className: 'none' }, trash && !store.bin.length ? '휴지통이 비어 있어요.' : query.trim() || picks.length || day ? '찾는 문서가 없어요.' : sel === '?tasks' && !tasks ? '구글 할일(Google Tasks)을 불러와서 여기서도 보고 끝낼 수 있어요. 연습용에서는 연결할 수 없고, 구글 아이디로 로그인하면 쓸 수 있어요.' : sel === '?tasks' ? '아직 할일 문서가 없어요. 위의 단추를 누르면 구글 할일을 불러와요.' : sel === '?alarm' ? '맞춰 둔 알람이 없어요. 문서를 열고 종을 눌러 맞춰 보세요. 할일과 루틴에 맞춘 알람도 여기에 모여요.' : sel === VoiceCat ? '아직 음성 메모가 없어요. 폰 앱에서 녹음하면 여기에 모여요.' : sel === TplCat ? "아직 템플릿이 없어요. 자주 쓰는 문서의 점 세 개 메뉴에서 '템플릿 등록'을 누르면 여기에 모여요." : '아직 문서가 없어요. 노란 단추를 눌러 새 문서를 만들어 보세요.'), ...tail);
  if (sel === '?alarm') {
    const now = new Date(), by = new Map(); for (const x of [...l.map(n => ({ n, a: n.alarm })), ...jobs].sort((x, y) => Alarm.at(x.a) - Alarm.at(y.a))) { const k = Alarm.group(x.a, now); by.has(k) ? by.get(k).push(x) : by.set(k, [x]); }
    el.replaceChildren(...rings.length ? [ringHead(RingHabit, '루틴', rings.length), shutRings.has(RingHabit) ? '' : ringBand(rings)] : [], ...[...by].flatMap(([k, xs]) => [ringHead(k, Alarm.groups[k], xs.length), ...shutRings.has(k) ? [] : xs.map(x => x.t ? jobTile(x) : tile(x.n))]), ...tail); fitBand();
  } else el.replaceChildren(...l.map(trash ? set.rows ? binRow : binCard : tile), ...tail); held = fresh1; fresh1 = new Map(); pictures(el); unroll(el);
}
// 알람 메뉴에 메모와 함께 나오는 것들. 끈 기능은 빠지고, 할일과 루틴은 모든 서랍이 함께 쓰므로 서랍을 가리지 않는다. found: 찾는 말에 맞는 것만
const fits = (found, ...t) => !found || query.trim().toLowerCase().split(/\s+/).every(w => t.join('\n').toLowerCase().includes(w));
const todoRings = found => set.noTasks ? [] : (store.ringing || []).filter(a => a.todo != null).map(a => store.todoOf(a)).filter(x => x?.n && !store.unused(x.n) && fits(found, x.t.title, x.t.notes || '', x.n.name));
// 오늘 남은 것이 시각 차례로 앞에 오고, 이미 했거나 쉬는 날인 것은 뒤로(사용자 결정). PC는 HabitRings
const habitLeft = x => Habit.plan(x, Habit.day()) && !Habit.did(x, Habit.day());
const habitRings = found => set.noHabits ? [] : store.habits.filter(x => x.alarm && !Habit.ended(x) && fits(found, x.name)).sort((a, b) => habitLeft(b) - habitLeft(a) || (a.alarm < b.alarm ? -1 : a.alarm > b.alarm ? 1 : 0));
let bandAll = false;   // 루틴이 두 줄을 넘을 때 모두 펼쳤는지
function ringBand(l) {
  return h('div', { className: 'rts' }, l.map(x => { const c = colorOf(x.color), did = Habit.did(x, Habit.day()); return h('button', { type: 'button', className: 'rt' + (habitLeft(x) ? '' : ' did'), style: `background:${c[2]};border-color:${c[3]}`, title: `${x.name}, ${Habit.days(Habit.now(x))} ${Habit.clock(x.alarm)}`, onclick: () => { pick('?habit'); habits.tab = 'today'; habits.who = x.id; draw(); pane(); } },
    h('span', { className: 'hFace' }, Habit.face(x.icon) || '✔'), h('span', { className: 'rn' }, h('b', {}, x.name), h('small', {}, did ? '오늘 했어요' : Habit.days(Habit.now(x)))), h('span', { className: 'rc' }, x.alarm)); }),
    h('button', { type: 'button', className: 'rmore', hidden: true, onclick: () => { bandAll = !bandAll; fitBand(); } }));
}
// 두 줄까지만 보이고 나머지는 "N개 더 보기"로 접는다. 한 줄에 몇 개인지는 칸 너비가 정한다
function fitBand() {
  const el = document.querySelector('.rts'); if (!el) return; const l = [...el.querySelectorAll('.rt')], most = 2 * getComputedStyle(el).gridTemplateColumns.split(' ').length, rest = l.length - most, b = el.lastChild;
  l.forEach((x, i) => x.hidden = !bandAll && i >= most); b.hidden = rest <= 0; b.textContent = bandAll ? '접기' : rest + '개 더 보기'; if (bandWas !== el) { bandSize.disconnect(); bandSize.observe(bandWas = el); }
}
let bandWas = null; const bandSize = new ResizeObserver(() => fitBand());
// 할일 하나: 메모의 카드와 줄과 같은 모양이고 제목 앞에 할일 아이콘. 누르면 그 할일이 든 문서가 열린다. 알람을 바꾸는 것은 PC에서만 된다
function jobTile({ n, t, a }) {
  const c = colorOf(store.colorOf(placeOf(n), n.own)), at = '알람 ' + Alarm.short(a), bell = h('span', { className: 'mk bell1 keep ring', title: `${Alarm.text(a)}에 알려요. 바꾸는 것은 PC용에서 할 수 있어요.`, html: svg('BellOn', 18) }), icon = h('span', { className: 'job', html: svg('Task', 18) });
  const own = { tabIndex: 0, role: 'button', ariaLabel: '할일, ' + t.title, onclick: () => show(n), onkeydown: e => { if (e.key === 'Enter') show(n); } }, slot = k => h('span', { className: 'mk slot ' + k }), doc = leafOf(n.name);
  return set.rows ? h('article', { ...own, className: 'row todo1' + (open === n ? ' on' : ''), style: `border-left-color:${c[4]}` }, h('div', { className: 'w' }, h('span', { className: 't' }, icon, t.title), t.notes ? h('small', { className: 'br' }, t.notes.split('\n')[0]) : null, h('small', { className: 'cn' }, doc), h('small', { className: 'at' }, at)), slot('star1'), bell, slot('latch1'), slot(''), slot('more'), h('small', { className: 'when' }, at))
    : h('article', { ...own, className: 'card todo1' + (open === n ? ' on' : ''), style: `background:${c[2]}` }, h('div', { className: 't', style: `background:${c[3]}` }, icon, h('b', {}, t.title), bell, slot('more')), h('div', { className: 'v' }, t.notes ? t.notes.split('\n').map(s => h('div', { className: 'l text' }, s || h('br'))) : h('div', { className: 'l text' }, t.title)), h('div', { className: 'f' }, h('span', {}, at, ' · ', h('span', { className: 'cn' }, doc))));
}
// 모습이 그대로인 카드는 다시 만들지 않는다. 저장할 때마다 수백 장을 새로 그리면 글을 치다가 멈칫한다. 카드에 새로 보이는 것이 생기면 여기에도 넣을 것
let held = new Map(), fresh1 = new Map();
const urls1 = new WeakMap(), urlsOf = n => { let k = urls1.get(n); if (k?.text !== n.text) urls1.set(n, k = { text: n.text, l: n.locked ? [] : [...Md.urls(n.text)] }); return k.l; };
function tile(n) {
  const at = placeOf(n), cat = catOf(at), hit = hits.get(n), a = n.alarm, look = [set.rows, sel === '?alarm', sortNow() === 1 || !!day, view(), boxed() && store.boxes, n.every, set.noPreview, n.locked ? 0 : set.rows ? lineOf(n.text, n.name) : nearText(n).length, new Date().toDateString(), chosen ? chosen.has(n) : null, open === n, n.name, at, store.colorOf(at, n.own), Paper.split(n.look)[0], cat && store.icon(cat), n.text, n.star, n.important, a && Alarm.put(Alarm.at(a)) + JSON.stringify(a), n.todo, n.locked, n.edited, n.born, hit?.at, hit?.say, hit?.many, ...docsOf(n).map(d => Md.look.docOf(d, d.label)), ...urlsOf(n).map(u => store.cards.get(u))];
  let k = held.get(n); if (!k || k.look.length !== look.length || k.look.some((x, i) => x !== look[i])) k = { look, el: (set.rows ? row : card)(n) }; fresh1.set(n, k); return k.el;
}
// ---- 빠른보기: 문서에 든 이미지, 링크, 첨부파일을 모아 본다. 누르면 그것이 든 문서가 그 자리에서 열린다. 잠긴 문서는 열어 둔 동안에도 뺀다 ----
const LookKinds = { pic: '이미지', film: '영상', link: '링크', file: '첨부파일' }, LookIcon = { pic: 'Picture', file: 'Clip', link: 'Link' };
let lookKind = '', lookMost = 200;
function things() {
  const q = query.trim().toLowerCase().split(/\s+/).filter(Boolean), o = [];
  for (const n of store.notes.filter(n => !n.locked && store.inView(n, view()) && (!day || dayKey(n.born) === day)).sort(by())) {
    for (const t of partsOf(n)) {
      const i = t.kind === 'link' && !set.noPreview ? store.cards.get(t.at) : null, x = { ...t, n, pic: i?.Image, by: i?.Text || '', name: t.name || i?.Title || '' }; if (t.kind === 'link' && filmOf(t.at)) x.kind = 'film';
      if (q.length) { const s = [x.name, x.at, n.name].join('\n').toLowerCase(), f = isLink(t) ? '' : reader?.flat(t.at) || ''; if (!q.every(w => s.includes(w) || Letters.spot(f, Letters.flat(w)) >= 0)) continue; } o.push(x);
    }
  }
  return o;
}
function looks() {
  const el = document.querySelector('.list'), was = el.scrollTop, side = el.querySelector('.tabs1')?.scrollLeft || 0, all = things(), of = k => all.filter(t => t.kind === k), kind = lookKind || Object.keys(LookKinds).find(k => of(k).length) || 'pic'; el.className = 'list looks'; seeing?.disconnect(); seeing = null;
  const tabs = h('div', { className: 'tabs1', role: 'group', ariaLabel: '모아 볼 것' }, Object.entries(LookKinds).map(([k, t]) => h('button', { className: 'tab1 of-' + k + (kind === k ? ' on' : ''), type: 'button', ariaPressed: String(kind === k), ariaLabel: `${t} ${of(k).length}개`, onclick: () => { lookKind = k; lookMost = 200; list(); document.querySelector('.list').scrollTop = 0; } }, h('span', {}, t), h('b', {}, String(of(k).length)))));
  const l = of(kind), more = l.length - lookMost;
  el.replaceChildren(tabs, l.length ? h('div', { className: kind === 'pic' ? 'pics1' : kind === 'film' ? 'films1' : 'rows1' }, l.slice(0, lookMost).map(kind === 'pic' ? picThing : kind === 'film' ? filmThing : rowThing)) : h('div', { className: 'none' }, query.trim() || day ? '찾는 것이 없어요.' : `문서에 ${LookKinds[kind]}${kind === 'file' || kind === 'film' ? '을' : '를'} 넣으면 여기에 모여요.`),
    more > 0 ? h('button', { className: 'btn more2', type: 'button', onclick: () => { lookMost += 200; list(); } }, `더 보기 (${more}개 남음)`) : '');
  el.scrollTop = was; slide(tabs, side);
}
// 칸 단추가 한 줄에 다 안 들어가면 옆으로 민다: 손가락, 마우스로 끌기, 휠. 더 있는 쪽은 흐리게 보이고, 고른 칸은 늘 보이는 자리로 온다
function slide(t, at) {
  const edge = () => { const most = t.scrollWidth - t.clientWidth; t.classList.toggle('moreL', t.scrollLeft > 2); t.classList.toggle('moreR', t.scrollLeft < most - 2); }; t.onscroll = edge; t.scrollLeft = at;
  const on = t.querySelector('.on'); if (on) { const a = on.offsetLeft - t.offsetLeft, pad = 34; if (a - pad < t.scrollLeft) t.scrollLeft = a - pad; else if (a + on.offsetWidth + pad > t.scrollLeft + t.clientWidth) t.scrollLeft = a + on.offsetWidth + pad - t.clientWidth; } edge();
  t.addEventListener('wheel', e => { if (t.scrollWidth > t.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); t.scrollLeft += e.deltaY; } }, { passive: false });
  let from = null, moved = false; t.onpointerdown = e => { moved = false; if (e.pointerType === 'mouse' && !e.button) from = { x: e.clientX, l: t.scrollLeft }; }; t.onpointermove = e => { if (!from) return; if (!(e.buttons & 1)) return void (from = null); const d = e.clientX - from.x; if (Math.abs(d) > 5) moved = true; if (moved) t.scrollLeft = from.l - d; }; t.onpointerup = t.onpointerleave = () => { from = null; };
  t.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
}
const opener = (t, say) => ({ type: 'button', ariaLabel: `${say}, ${leafOf(t.n.name)} 문서 열기`, onclick: () => goTo(t) });
function picThing(t) {
  const b = h('button', { ...opener(t, '이미지'), className: 'pic1' + (open === t.n ? ' on' : '') }, h('span', { className: 'th' }), h('span', { className: 'cap' }, leafOf(t.n.name)));
  const s = b.firstChild, u = store.thumbs.get(t.at); if (u) s.append(h('img', { src: u, alt: '' })); else { s.dataset.thumb = t.at; (seeing ||= new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { seeing?.unobserve(e.target); thumbQ.push(e.target); thumbGo(); } }), { root: document.querySelector('.list'), rootMargin: '300px' })).observe(s); } return b;
}
// 영상: 그림을 누르면 바로 보고, 제목을 누르면 그것이 든 문서가 열린다
function filmThing(t) {
  const name = t.name || t.at, pic = t.pic && /^[A-Za-z0-9+/=]+$/.test(t.pic);
  return h('div', { className: 'film1' + (open === t.n ? ' on' : '') }, h('a', { className: 'th', href: t.at, target: '_blank', rel: 'noopener noreferrer', title: '영상 보기', ariaLabel: name + ', 영상 보기' }, pic ? h('img', { src: 'data:image/jpeg;base64,' + t.pic, alt: '' }) : '', h('span', { className: 'play1' }), h('span', { className: 'from1' }, filmOf(t.at))),
    h('button', opener(t, name), h('b', {}, name), h('small', {}, leafOf(t.n.name))));
}
function rowThing(t) {
  let host = ''; if (t.kind === 'link') try { host = new URL(t.at).hostname.replace(/^(www|m)\./, ''); } catch { } const f = t.kind === 'file' && store.fileOf(t.at), name = t.name || t.at;
  return h('div', { className: 'thing' + (open === t.n ? ' on' : '') }, h('button', opener(t, name), t.pic && /^[A-Za-z0-9+/=]+$/.test(t.pic) ? h('img', { src: 'data:image/jpeg;base64,' + t.pic, alt: '' }) : h('span', { className: 'ic1', html: svg(LookIcon[t.kind], 22) }),
    h('span', { className: 'w' }, h('b', {}, name), h('small', {}, [host || (f?.size ? sizeOf(+f.size) : ''), leafOf(t.n.name)].filter(Boolean).join(' · ')))),
    t.kind === 'link' ? h('a', { className: 'pill', href: t.at, target: '_blank', rel: 'noopener noreferrer', title: '사이트 바로 열기', ariaLabel: '사이트 바로 열기' }, '열기') : h('button', { className: 'pill', type: 'button', title: '파일 받기', ariaLabel: '파일 받기', onclick: () => getFile(t.at) }, '받기'));
}
// 작은 그림은 보이는 것만, 한 번에 세 장씩 만든다. 큰 사진을 그대로 들고 있지 않는다
let seeing = null, thumbQ = [], thumbN = 0;
async function thumbGo() {
  if (thumbN >= 3) return; const s = thumbQ.pop(); if (!s) return; if (!s.isConnected || !s.dataset.thumb) return thumbGo(); thumbN++;   // 같은 그림이 이미 채워졌으면 넘어간다
  const at = s.dataset.thumb, mine = store;
  try { const u = await mine.thumb(at); if (store === mine) for (const x of document.querySelectorAll('.th[data-thumb]')) if (x.dataset.thumb === at) { delete x.dataset.thumb; x.replaceChildren(u ? h('img', { src: u, alt: '' }) : '그림을 찾지 못했어요'); } }
  catch { if (s.isConnected) s.textContent = '불러오지 못했어요'; } finally { thumbN--; thumbGo(); }
}
// 문서를 열고 그것이 있는 자리로 간다
const isLink = t => t.kind === 'link' || t.kind === 'film';
function goTo(t) {
  show(t.n); const p = document.querySelector('.pane'), k = isLink(t) ? linkKey(t.at) : t.at, find = () => isLink(t) ? [...p.querySelectorAll('.doc a[href],.todo a[href]')].find(a => linkKey(a.href) === k) : [...p.querySelectorAll('[data-pic],[data-file]')].find(e => (e.dataset.pic || e.dataset.file) === k);
  const go = () => { const e = open === t.n && find(); if (e) e.scrollIntoView({ block: 'center' }); return e; }, e = go(); if (!e) return; e.classList.add('here1'); setTimeout(() => e.classList.remove('here1'), 2200);
  for (const i of p.querySelectorAll('[data-pic]')) if (!i.querySelector('img')) { const o = new MutationObserver(() => { const g = i.querySelector('img'); if (g) { o.disconnect(); g.addEventListener('load', () => { if (Date.now() < until) go(); }); } }); o.observe(i, { childList: true }); setTimeout(() => o.disconnect(), 6000); }   // 위쪽 그림이 늦게 나오면 자리가 밀린다
  let until = Date.now() + 6000; for (const v of ['pointerdown', 'wheel', 'keydown']) p.addEventListener(v, () => { until = 0; }, { once: true, passive: true });
}
// ---- 여러 개 고르기: 웹은 Ctrl이나 Shift를 누른 채 누르거나 점 세 개 메뉴로, 폰 앱은 문서를 길게 눌러 켠다. 켜진 동안은 그냥 눌러도 더하고 뺀다 ----
let chosen = null, pinned = null;   // 고른 문서들, Shift로 이어 고를 때의 처음 문서
const quit = () => { chosen = pinned = null; main(); };
// 처음 누른 문서(없으면 열어 둔 문서)부터 여기까지, 지금 보이는 차례대로 모두 더한다
function chooseTo(n) {
  const l = shown(), from = l.indexOf(chosen && pinned ? pinned : open), to = l.indexOf(n); if (from < 0 || to < 0) return choose(n);
  chosen ||= new Set(); pinned = l[from]; for (const x of l.slice(Math.min(from, to), Math.max(from, to) + 1)) chosen.add(x); main();
}
// 누를 때 Ctrl(맥은 Command)이나 Shift를 누르고 있었으면 고르기로 받는다
const picked = (e, n) => { const add = e.ctrlKey || e.metaKey; if (!add && !e.shiftKey) return false; e.preventDefault(); e.shiftKey ? chooseTo(n) : choose(n); return true; };
const manyMenu = e => { const l = picking(); menu(e, [h('div', { style: 'padding:6px 12px;font-size:13.5px' }, `고른 문서 ${l.length}개`), ['카테고리 옮기기', () => moveMany(l)], [impTip(l), () => { const on = !l.every(n => n.important); chosen = null; work(() => store.important(l, on)); main(); }], [l.every(n => n.star) ? '목록 맨 위 고정 풀기' : '목록 맨 위에 고정하기', () => starMany(l)], ['휴지통으로 보내기', () => { chosen = null; toss(l); main(); }], '-', ['고르기 그만두기', quit]]); };
document.addEventListener('keydown', e => {
  if (!chosen || e.defaultPrevented || e.isComposing || document.querySelector('.veil') || e.target.closest?.('input,textarea,select,[contenteditable=true]')) return;
  if (e.key === 'Escape' && !menuEl) quit(); else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyA') { e.preventDefault(); chosen = new Set([...chosen, ...shown()]); main(); }
}, true);
const picking = () => { chosen = new Set([...chosen].filter(n => store.notes.includes(n))); return [...chosen]; };
function choose(n) { chosen ||= new Set(); pinned = n; chosen.has(n) ? chosen.delete(n) : chosen.add(n); if (!chosen.size) chosen = null; main(); }
function pickBar() {
  const l = picking(), all = shown(), whole = all.length && all.every(n => chosen.has(n)), stop = quit, some = f => () => l.length ? f(l) : toast('문서를 하나 이상 골라 주세요.');
  return h('header', { className: 'top pickBar' }, ib('Close', '고르기 그만두기', stop, 'stop'), h('h1', { ariaLive: 'polite' }, l.length + '개'), h('button', { className: 'pill', type: 'button', onclick: () => { chosen = new Set(whole ? [] : all); main(); } }, whole ? '모두 풀기' : '모두'),
    h('button', { className: 'pill', type: 'button', title: '카테고리 옮기기', onclick: some(moveMany) }, '옮기기'), ib(l.length && l.every(n => n.star) ? 'StarOn' : 'Star', l.length && l.every(n => n.star) ? '별 빼기' : '별 넣기', some(starMany), 'star3'), h('button', { className: 'pill toss3', type: 'button', title: '휴지통으로 보내기', ariaLabel: '휴지통으로 보내기', onclick: some(l => { chosen = null; toss(l); main(); }), html: svg('Trash', 20) + '<span>지우기</span>' }));
}
function starMany(l) { const on = !l.every(n => n.star); chosen = null; work(() => store.star(l, on)); main(); starHead(); toast(on ? `${l.length}개에 별을 넣었어요. 맨 위에 모여요.` : `${l.length}개의 별을 뺐어요.`); }
async function moveMany(l) {
  const go = l.filter(n => !n.todo), rest = l.length - go.length; if (!go.length) return toast('할일 문서는 카테고리를 옮길 수 없어요.');
  const at = new Set(go.map(n => catOf(placeOf(n)))), s = catSelect(at.size === 1 ? [...at][0] : '', go.every(isVoice)), r = await box(`문서 ${go.length}개 옮기기`, h('div', {}, s, rest ? h('p', { className: 'tip' }, `할일 문서 ${rest}개는 옮기지 않고 그대로 둬요.`) : null), [['취소', null], ...boxed() ? [['복사하기', () => ({ copy: s.value })]] : [], ['옮기기', () => s.value || '\0', 1]]);
  if (!r) return; if (r.copy != null) { chosen = null; main(); return copyBox(go, r.copy); } sendMany(go, r === '\0' ? '' : r);
}
async function sendMany(go, to) {
  const now = go.filter(n => store.notes.includes(n)); chosen = null; const done = work(() => Promise.all(now.map(n => store.move(n, to)))); main(); toast(`${now.length}개를 ${boxed() ? whereOf(to) : to ? shortOf(to) : '미분류'}(으)로 옮겼어요.`); await done; leave(now); if (now.includes(open)) pane();
}
// 별: 맨 위에 고정한다. 열어 둔 문서의 별 단추도 함께 바꾼다
const starTip = n => n.star ? '목록 맨 위 고정 풀기' : '목록 맨 위에 고정하기';
async function starred(n) {
  if (!n.id) { if (store.blank(n)) return toast('글을 적은 뒤에 별을 눌러 주세요.'); if (!await work(async () => { await store.save(n); return true; }) || !n.id) return; }
  const p = work(() => store.star(n)); starHead(); await p; starHead();
}
// 중요 표시: 목록에서 붉은 테두리로 보인다. 차례는 그대로다
const impTip = l => [].concat(l).every(n => n.important) ? '중요 표시 빼기' : '중요 표시하기';
async function important(n) {
  if (!n.id) { if (store.blank(n)) return toast('글을 적은 뒤에 중요 표시를 해 주세요.'); if (!await work(async () => { await store.save(n); return true; }) || !n.id) return; }
  const on = !n.important; work(() => store.important(n, on)); if (!document.querySelector('.list')?.offsetWidth) toast(on ? '중요 표시를 했어요. 목록에서 붉은 테두리로 보여요.' : '중요 표시를 뺐어요.');
}
function starHead() { const b = document.querySelector('.pane .star2'); if (b && open) { b.innerHTML = svg(open.star ? 'StarOn' : 'Star', 20); b.classList.toggle('on2', !!open.star); b.title = b.ariaLabel = starTip(open); } }
function marks(n) {
  if (chosen) return [h('span', { className: 'chk' + (chosen.has(n) ? ' yes' : ''), html: chosen.has(n) ? svg('Check', 18) : '' })];
  const stop = f => e => { e.stopPropagation(); f(); };
  return [   // PC용의 카드와 같은 차례: 별, 종, 자물쇠, 휴지통
    h('button', { className: 'mk star1' + (n.star ? ' keep star' : ''), title: n.star ? '목록 맨 위 고정 풀기' : '목록 맨 위에 고정하기', ariaLabel: n.star ? '목록 맨 위 고정 풀기' : '목록 맨 위에 고정하기', onclick: stop(() => starred(n)), html: svg(n.star ? 'StarOn' : 'Star', 18) }),
    n.todo && !n.alarm ? h('span', { className: 'mk slot bell1' }) : h('button', { className: 'mk bell1' + (n.alarm ? ' keep ring' : ''), title: bellTip(n), ariaLabel: bellTip(n), onclick: stop(() => alarmBox(n)), html: svg(n.alarm ? 'BellOn' : 'Bell', 18) }),
    n.todo ? h('span', { className: 'mk slot latch1' }) : h('button', { className: 'mk latch1' + (n.locked ? ' keep' : ''), title: n.locked ? '잠금 없애기' : '문서 잠그기', ariaLabel: n.locked ? '잠금 없애기' : '문서 잠그기', onclick: stop(() => n.locked ? unlockNote(n) : lockNote(n)), html: svg(n.locked ? 'LockClosed' : 'LockOpen', 18) }),
    h('button', { className: 'mk', title: '휴지통으로 보내기', ariaLabel: '휴지통으로 보내기', onclick: stop(() => toss(n)), html: svg('Trash', 18) }), h('button', { className: 'mk more', title: '더 보기', ariaLabel: '더 보기', onclick: e => noteMenu(e, n), html: svg('More', 18) })];
}
const act = n => ({ tabIndex: 0, role: 'button', ariaLabel: (n.important ? '중요 문서, ' : '') + leafOf(n.name), ariaPressed: chosen ? String(chosen.has(n)) : null, onmousedown: e => { if (e.shiftKey) e.preventDefault(); }, onclick: e => picked(e, n) || (chosen ? choose(n) : e.target.closest('.v a[href],.v [data-file],.v [data-doc]') ? tap(e) : show(n)), oncontextmenu: e => { if (!CONFIG.app) return chosen?.has(n) ? manyMenu(e) : noteMenu(e, n); e.preventDefault(); choose(n); }, onkeydown: e => { if (e.key === 'Enter' && e.target === e.currentTarget) chosen ? choose(n) : show(n); } });
const dateText = n => sel === '?alarm' ? '알람 ' + Alarm.short(n.alarm) : sortNow() === 1 || day ? '작성 ' + when(n.born) : '수정 ' + when(n.edited);
// 카드 안의 글. 마우스로는 카드 안에서 휠로 내려 본다(PC용의 Paper처럼 긴 글은 처음 24줄만 그리고, 마우스를 올려 두거나 굴리면 500줄까지). 손가락으로는 카드가 아니라 목록이 넘어간다(style.css의 .v)
let rolled = null;   // 내려 보던 카드. 그 사이 목록을 새로 그려도 자리를 지킨다
const lineOf = (text, name) => Glow.brief(text, Glow.wordsOf(query), s => Md.brief(s, leafOf(name)));   // 제목으로 보기의 본문 한 줄
const nearText = n => Glow.near(n.text, Glow.wordsOf(query));
function peek(n) {
  const text = nearText(n); let more = text.split('\n').length > 24, timer = 0; const v = h('div', { className: 'v', tabIndex: -1, html: Md.render(text, 24) });
  v.whole = () => { clearTimeout(timer); if (!more) return; more = false; const top = v.scrollTop; v.innerHTML = Md.render(text, 500); v.scrollTop = top; pictures(v); };
  v.addEventListener('mouseenter', () => { if (more) timer = setTimeout(v.whole, 150); }); v.addEventListener('mouseleave', () => clearTimeout(timer)); v.addEventListener('wheel', () => v.whole(), { passive: true });
  v.addEventListener('scroll', () => { if (v.isConnected && Math.abs(v.scrollTop - (v.aim ?? -9)) > 1) rolled = v.scrollTop ? { n, top: v.scrollTop, at: Date.now() } : null; }); v.note = n; return v;
}
function unroll(el) { if (!rolled || Date.now() - rolled.at > 60e3) return; const r = rolled, v = [...el.querySelectorAll('.card .v')].find(x => x.note === r.n); if (v) { v.whole(); v.scrollTop = r.top; } }
const catName = n => { const c = catOf(placeOf(n)); return n.todo ? 'Tasks' : c === VoiceCat ? '음성' : whereOf(c, ''); };   // 카드와 줄에 언제나 보이는 카테고리 이름(PC의 CatName)
// 카드의 종이. 장식은 그리지 않는다. 무늬는 종이와 색마다 한 번만 만든다(paperCss)
function onPaper(v, p, c, plain) {
  if (p === 'plain' || Paper.RULED[p] && plain) return v; v.style.setProperty('--paper', Paper.base(p, c));
  if (!Paper.RULED[p]) v.style.background = paperCss(p, c); else { v.style.setProperty('--rule', paperCss(p, c, CardRow)); v.classList.add('ruled'); if (p === 'legal') v.classList.add('legal'); if (v.querySelector('.atom,.pic')) snap(v); }
  return v;
}
function card(n) {
  const c = colorOf(store.colorOf(placeOf(n), n.own)), cat = catName(n), p = Paper.split(n.look)[0];
  return movable(h('article', { ...act(n), className: 'card' + (n.important ? ' imp' : '') + (chosen ? chosen.has(n) ? ' on' : '' : open === n ? ' on' : ''), style: `background:${Paper.base(p, c)}` }, h('div', { className: 't', style: `background:${Paper.strip(p, c)}` }, h('b', {}, leafOf(n.name)), marks(n)),
    n.locked ? h('div', { className: 'big', html: svg('LockClosed', 46) }) : onPaper(peek(n), p, c, n.todo), hitLine(n), h('div', { className: 'f' }, h('span', {}, dateText(n), cat ? [' · ', h('span', { className: 'cn' }, topOf(cat) ? cat.slice(0, cat.lastIndexOf(' · ') + 1 && cat.lastIndexOf(' · ') + 3) + cat.slice(cat.indexOf(SEP) + SEP.length) : cat)] : null))), { note: n });
}
function row(n) {
  const c = colorOf(store.colorOf(placeOf(n), n.own)), cat = catName(n);
  return movable(h('article', { ...act(n), className: 'row' + (n.important ? ' imp' : '') + (chosen ? chosen.has(n) ? ' on' : '' : open === n ? ' on' : ''), style: `border-left-color:${c[4]}` }, h('div', { className: 'w' }, h('span', { className: 't' }, leafOf(n.name)), h('small', { className: n.locked ? 'shut2' : 'br' }, n.locked ? [h('span', { html: svg('LockClosed', 14) }), '잠긴 문서'] : lineOf(n.text, n.name)), hitLine(n), cat ? h('small', { className: 'cn' }, (!n.todo && store.icon(catOf(placeOf(n))) || '') + ' ' + cat) : null, sel === '?alarm' ? h('small', { className: 'at' }, dateText(n)) : null), marks(n), h('small', { className: 'when' }, dateText(n))), { note: n });
}
// 휴지통의 줄과 카드. 단추의 말과 색은 PC의 TrashCard와 같다
const binKeys = t => [h('button', { className: 'pill blue1', onclick: () => work(() => store.restore(t)) }, '되살리기'), h('button', { className: 'pill', onclick: async () => { if (await sure('완전히 삭제할까요?', '구글드라이브의 휴지통에는 30일 동안 남아 있어요.', '완전히 삭제')) work(() => store.purge([t])); } }, '완전 삭제')];
const binRow = t => movable(h('article', { className: 'row', style: `border-left-color:${colorOf(store.colorOf(t.from, t.color))[4]};cursor:default` }, h('div', { className: 'w' }, h('span', { className: 't' }, leafOf(t.from)), h('small', { className: Md.locked(t.text) ? '' : 'br' }, Md.locked(t.text) ? '잠긴 문서' : lineOf(t.text, t.from)), h('small', { className: 'cn' }, whereOf(catOf(t.from)))), ...binKeys(t)), { bin: t });
function binCard(t) {
  const c = colorOf(store.colorOf(t.from, t.color)), p = Paper.split(t.look)[0];
  return movable(h('article', { className: 'card bin1', style: `background:${Paper.base(p, c)}` }, h('div', { className: 't', style: `background:${Paper.strip(p, c)}` }, h('b', {}, leafOf(t.from))), Md.locked(t.text) ? h('div', { className: 'big', html: svg('LockClosed', 46) }) : onPaper(peek(t), p, c), h('div', { className: 'bb' }, binKeys(t))), { bin: t });
}
function toss(some) {   // 문서 하나나 여럿
  const l = [].concat(some); if (l.includes(open)) close(); work(() => store.throw(l)); const ts = store.bin.filter(b => l.includes(b.old)); if (ts.length) toast(l.length > 1 ? `${l.length}개를 휴지통으로 보냈어요.` : '휴지통으로 보냈어요.', '되돌리기', () => work(() => Promise.all(ts.map(t => store.restore(t)))));
}
// ---- 공유와 불러오기 ----
const shareItems = n => {
  const name = nameless(n) ? '메모' : leafOf(n.name), go = f => () => bodyOf(n).trim() ? f(name, Md.undoc(bodyOf(n), Md.look.docOf)) : toast('빈 메모예요. 내용을 적은 뒤 공유해 주세요.');
  return [['싱크메모로 보내기', go((a, t) => share.send(a, t, store.colorOf(n.name, n.own)))], '-', [CONFIG.app ? '그림으로 보내기' : '그림으로 복사', go(share.picture)], ['PDF로 저장', go((a, t) => { toast('인쇄 창에서 프린터를 "PDF로 저장"으로 고르면 돼요.'); return share.pdf(a, t); })], ['인쇄', () => printNote(n)], ['웹문서로 저장', go(share.html)]];
};
// 인쇄: PDF와 같은 흰 종이로 브라우저(폰은 폰)의 인쇄 창을 연다. 할일 문서는 완료된 할일을 빼고 인쇄한다. PC용은 Print.cs
function printNote(n) {
  if (n.locked && !n.key) return toast('잠긴 문서예요. 비밀번호로 연 뒤에 인쇄해 주세요.'); const t = n.todo ? bodyOf(n).split(/\r?\n## 완료한 할일\r?\n/)[0] : bodyOf(n);
  return t.trim() ? share.pdf(nameless(n) ? '메모' : leafOf(n.name), Md.undoc(t, Md.look.docOf)) : toast('빈 메모예요. 내용을 적은 뒤 인쇄해 주세요.');
}
document.addEventListener('keydown', e => {   // 문서를 열어 두고 Ctrl+P를 누르면 화면이 아니라 그 문서를 인쇄한다
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.code !== 'KeyP' || !open || document.querySelector('.veil')) return; e.preventDefault(); if (!e.repeat) printNote(open);
});
// 받은 파일(싱크메모에서 보낸 파일, md, txt)로 새 메모를 만든다. 원래 있던 메모는 건드리지 않는다
function importPick() { h('input', { type: 'file', multiple: true, accept: '.zip,.md,.txt,.markdown', onchange: e => importFiles([...e.target.files]) }).click(); }
async function importFiles(list) {
  for (const f of list) if (await Backup.is(f)) return backup.open(f);   // 전체 백업 파일이면 되살리기로
  const made = [], bad = []; let lost = 0;
  await work(async () => {
    for (const f of list.slice(0, 50)) try {
      if (!/\.(zip|md|markdown|txt)$/i.test(f.name)) throw new Bad('불러올 수 있는 파일은 싱크메모로 보낸 zip, 마크다운(.md), txt예요.');
      const g = await Send.read(f, x => store.attach(x)), n = store.create(looseHere(), Md.fixLinks(g.text, looseHere()), g.title); lost += g.missing; made.push(n); if (g.color && g.color !== 'gray') await store.color(n, g.color); await store.save(n);
    } catch (e) { if (!(e instanceof Bad)) throw e; bad.push(f.name + '\n' + e.message); }
    return true;
  }, '불러오는 중');
  if (made.length) { sel = '*'; picks = []; query = ''; day = null; } draw(); if (lost) bad.push(`보낸 파일에 그림이나 첨부파일 ${lost}개가 빠져 있어요.`);
  if (bad.length) await sure('문서 불러오기', bad.join('\n\n'), '확인'); if (made.length) toast(made.length > 1 ? `문서 ${made.length}개를 불러왔어요.` : '문서를 불러왔어요.', '열기', () => { document.querySelector('.veil:has(>.opts)')?.remove(); show(made[0]); });
}
// 연 문서 윗줄의 자물쇠(PC용과 같다). 열린 자물쇠를 누르면 잠기고, 닫힌 자물쇠를 누르면 카드에서처럼 잠금을 없앤다. 폰 크기에서는 제목이 잘려서 보통 문서의 것은 점 세 개 메뉴에 둔다(style.css의 .latch)
const latch = n => n.todo ? null : n.key ? ib('LockOpen', '지금 다시 잠그기', () => shutNow(n)) : n.locked ? ib('LockClosed', '잠금 없애기', () => unlockNote(n)) : ib('LockOpen', '문서 잠그기', () => lockNote(n), 'latch');
// 색 네모, 이름, 오른쪽 끝의 체크(PC의 ColorItem과 같은 모양). 카테고리에 정한 색이 없으면 흐리게 둔다
function sameColor(n, own) {
  const at = placeOf(n), none = !isLoose(catOf(at)) && !store.catColor(catOf(at)), name = isLoose(catOf(at)) ? '기본(현재 카테고리 없음)' : '카테고리 색 따르기' + (none ? ' (정한 색 없음)' : '');
  return h('button', { role: 'menuitem', className: 'same1', disabled: none, ariaLabel: name + (own || none ? '' : ', 고름'), onclick: () => { shut(); work(async () => { await store.color(n, 'cat'); paint(); }); } }, h('i', { style: `background:${colorOf(store.colorOf(at, 'cat'))[3]}` }), h('span', {}, name), own || none ? null : h('span', { className: 'ok1', html: svg('Check', 18) }));
}
function noteMenu(e, n, head) {   // head: 연 문서의 윗줄에서
  // 점 세 개를 눌렀을 때는 바로 옆에 단추로 보이는 것(별, 종, 자물쇠, 휴지통)을 메뉴에 또 넣지 않는다. 오른쪽 클릭과 길게 누르기에는 다 넣는다
  const own = n.own && n.own !== 'cat', seen = e.type === 'click' ? [...e.currentTarget.parentNode.querySelectorAll('button')].filter(b => b.offsetWidth).map(b => b.title) : [], fresh = i => !Array.isArray(i) || !seen.some(t => t === i[0] || t.startsWith(i[0] + ' ('));
  // 연 문서의 인쇄는 공유 단추에 있다(shareItems). 공유가 없는 할일 문서와 카드의 메뉴에는 여기에 둔다
  // 할일 문서에는 PC용처럼 공유, 글 복사하기, 카테고리 옮기기가 없다
  // 차례의 기준: 자주 쓰는 것이 위, 비슷한 것끼리 한 묶음(정리 / 내보내기 / 보관 / 겉모양). PC용 OpenMenu와 Overview.cs의 카드 메뉴도 같은 차례다
  menu(e, [!head && !CONFIG.app && [chosen ? '이 문서도 고르기' : '여러 개 고르기', () => choose(n)], isTpl(n) && [UseTip, () => useTpl(n)], '-',
    !n.todo && [boxed() ? '서랍, 카테고리 옮기기나 복사' : '카테고리 옮기기', () => moveBox(n)], [impTip(n), () => important(n)], [n.star ? '목록 맨 위 고정 풀기' : '목록 맨 위에 고정하기', () => starred(n)], (!n.todo || n.alarm) && [n.alarm ? '알람 바꾸기' : '알람 맞추기', () => alarmBox(n)], boxed() && n.id && !n.todo && !isTpl(n) && [(n.every ? '✓ ' : '') + '모든 서랍에서 보이기', () => everyBox(n)], n.todo && tasks?.link(n)?.email && ['할일 목록 바꾸기', () => todo.change(n)], n.todo && tasks?.link(n)?.email && ['Google Tasks와 연결 끊기', () => unlink(n)], '-',
    !n.todo && (!n.locked || n.key) && ['글 복사하기', () => navigator.clipboard.writeText(bodyOf(n)).then(() => toast('마크다운 글을 복사했어요.'), () => toast('복사하지 못했어요.'))], (!n.locked || n.key) && (!head || n.todo) && ['인쇄', () => printNote(n)], '-',
    n.id && (!n.locked || n.key) && ['수정기록', () => past(n)], ...lockItems(n), !n.todo && !n.locked && catOf(placeOf(n)) !== TplCat && ['템플릿 등록', () => saveTpl(n)], '-',
    ['휴지통으로 보내기', () => toss(n)], '-',
    ['꾸미기', () => lookBox(n)], n.todo ? null : sameColor(n, own), palette(own ? n.own : null, c => work(async () => { await store.color(n, c); paint(); }))].filter(fresh));
}
function everyBox(n) { const on = !n.every; work(() => store.every(n, on)); toast(on ? '어느 서랍을 보든 이 문서가 나와요. 바탕화면에서도 그대로 있어요.' : '이제 이 문서의 서랍에서만 나와요.'); leave([n]); draw(); }
async function unlink(n) {
  if (!await sure('이 문서와 Google Tasks의 연결을 끊을까요?', '문서는 보통 메모로 남고, 구글의 할일도 그대로 있어요. 서로 더 맞추지만 않아요.', '연결 끊기')) return;
  if (open === n) todoView?.leave(); await work(() => store.unlinkTodo(n)); if (open === n) pane(); draw();
}
// ---- 문서 잠금 (안내와 차례는 PC용과 같다) ----
const Broken = '이 문서의 암호 글자가 망가져 열 수 없어요. 수정기록이나 구글드라이브의 이전 버전에서 되돌려 보세요.';
const lockItems = n => n.todo ? [] : !n.locked ? [['문서 잠그기', () => lockNote(n)]] : (own => [n.key && ['지금 다시 잠그기', () => shutNow(n)], ['잠금 없애기', () => unlockNote(n)], [own ? '이 문서의 비밀번호 바꾸기' : '공통 비밀번호 바꾸기', () => changePassword(n)], !own && ['이 문서만 다른 비밀번호로 잠그기', () => switchRing(n)]])(Lock.ring(n.text)?.own === 1);
// 비밀번호를 물어 이 문서의 열쇠를 받는다. 잊어서 새로 정했으면 새 비밀번호도 적는다
async function askKey(n, title, go, say) {
  const got = await work(async () => [await store.ringFor(n), await store.masters()]); if (!got) return null; if (!got[0]) { toast(Broken); return null; } const r = await locks.ask(...got, title, go, say); if (!r || !n.locked || n.dead) return null;
  if (r.changed && !await work(async () => { await store.newPassword(r.ring); return true; }, '비밀번호를 바꾸는 중')) return null; return r.key;
}
async function openLocked(n) {
  const key = await askKey(n, `'${leafOf(n.name)}' 열기`, '열기'); if (!key || open !== n) return; if (!await store.open(n, key)) return toast(Broken);
  touchedAt = Date.now(); pane(); draw(); work(() => store.heal(n));
}
// 다시 잠근다. 적던 글은 저장된다
function shutNow(n) { if (open === n) { editor = null; clearTimeout(saveTimer); } work(() => store.finish(n)).then(() => { if (!n.fresh) store.forget(n); else toast('아직 저장하지 못한 글이 있어 잠그지 못했어요.'); if (open === n) pane(); draw(); }); }
let touchedAt = 0; for (const t of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(t, e => { if (e.target.closest?.('.pane,.veil')) touchedAt = Date.now(); }, { passive: true });
setInterval(() => { if (open?.key && Date.now() - touchedAt > 5 * 60e3 && !document.querySelector('.veil')) shutNow(open); }, 5000);   // 5분 동안 쓰지 않으면 다시 잠긴다
async function lockNote(n) {
  if (!n.text.trim()) return toast('빈 문서예요. 내용을 적은 뒤 잠가 주세요.'); if (new Blob([n.text]).size > 200000) return toast('글이 너무 길어 잠글 수 없어요. 문서를 둘로 나눈 뒤 잠가 주세요.');
  const files = new Set(n.text.match(/\]\((?:\.\.\/)*(?:images|files|포스트잇_이미지|싱크메모_첨부파일)\/[^)]+\)/g)).size, all = await work(() => store.masters()); if (!all) return;
  const r = await locks.lock(all, leafOf(n.name), '제목(첫 줄)은 잠근 뒤에도 보여요. 중요한 내용은 둘째 줄부터 적어 주세요.' + (files ? `\n이 문서의 그림과 첨부파일 ${files}개는 잠기지 않아요. 구글드라이브에서 열어 볼 수 있어요.` : '')); if (!r || n.dead || n.locked) return;
  if (open === n) close(false); const clean = await work(() => store.lock(n, r.ring, r.key), '잠그는 중'); r.key.fill(0); draw(); if (n.locked) show(n);
  if (clean !== undefined) clean ? toast('문서를 잠갔어요.') : sure('문서를 잠갔어요', '다만 구글드라이브의 버전 관리에 잠그기 전 글이 30일쯤 남을 수 있어요.', '확인');
}
async function withKey(n, title, go, say) {   // 비밀번호를 확인하고 문서를 열어 둔다
  const key = await askKey(n, title, go, say); if (!key) return false; if (!n.key && !await store.open(n, key)) { toast(Broken); return false; } return true;
}
async function unlockNote(n) {
  if (!await withKey(n, `'${leafOf(n.name)}' 잠금 없애기`, '잠금 없애기', '글이 보통 문서로 돌아가고, 전체보기와 검색에도 다시 나와요.')) return;
  if (await work(async () => { await store.unlock(n); return true; }, '잠금을 없애는 중')) toast('잠금을 없앴어요.'); else if (open !== n) store.forget(n); if (open === n) pane(); draw();
}
async function changePassword(n) {
  const got = await work(async () => [await store.ringFor(n), await store.masters()]); if (!got) return; if (!got[0]) return toast(Broken); const r = await locks.change(...got); if (!r?.changed) return; r.key.fill(0);
  if (await work(async () => { await store.newPassword(r.ring); return true; }, '비밀번호를 바꾸는 중')) toast('비밀번호를 바꿨어요.');
}
// 예전에 공통 비밀번호로 잠근 문서를 이 문서만의 비밀번호로 바꾼다
async function switchRing(n) {
  const leaf = leafOf(n.name); if (!await withKey(n, `'${leaf}' 확인`, '다음')) return; const all = await work(() => store.masters()), r = all && await locks.lock(all, leaf, '');
  if (r && await work(async () => { await store.rekey(n, r.ring, r.key); return true; }, '잠그는 중')) toast('새 비밀번호로 잠갔어요.'); r?.key.fill(0); if (n.key && open !== n) store.forget(n); if (open === n) pane(); draw();
}
async function masterBox() {
  const all = await work(() => store.masters()), r = all && await locks.master(all); if (r) toast(r === 'new' ? '마스터 비밀번호를 정했어요.' : '마스터 비밀번호를 바꿨어요.');
}

async function copyBox(l, to) { const made = await work(() => store.copyTo(l, to), '복사하는 중'); draw(); if (made?.length) toast(`${made.length > 1 ? made.length + '개를 ' : ''}${whereOf(to)}에 복사했어요.`, '열기', () => store.notes.includes(made[0]) && show(made[0])); }
const leave = l => { if (open && l.includes(open) && !store.inView(open, view())) close(); };   // 다른 서랍으로 보낸 문서를 열어 두었으면 닫는다
async function moveBox(n) {
  const s = catSelect(catOf(placeOf(n)), isVoice(n)), r = await box(boxed() ? '옮기거나 복사하기' : '카테고리 옮기기', boxed() ? h('div', {}, s, h('p', { className: 'tip' }, '복사하면 두 장이 되어 따로 고쳐져요. 알람은 복사하지 않아요.')) : s, [['취소', null], ...boxed() ? [['복사하기', () => ({ copy: s.value })]] : [], ['옮기기', () => s.value || '\0', 1]]);
  if (r?.copy != null) return copyBox([n], r.copy); if (r) { await work(() => store.move(n, r === '\0' ? '' : r)); leave([n]); if (open === n) pane(); }
}
const catSelect = (now, voice) => {
  const one = c => h('option', { value: c, selected: c === now }, isLoose(c) ? '미분류' : topOf(c) ? '　' + shortOf(c) : plainOf(c)), all = store.tree().filter(c => (c !== VoiceCat || voice) && (c !== TplCat || now === c)); if (!boxed()) return h('select', { ariaLabel: '카테고리' }, h('option', { value: '' }, '미분류'), all.map(one));
  const shared = c => c === VoiceCat || topOf(c) === VoiceCat || c === TplCat;
  return h('select', { ariaLabel: '서랍과 카테고리' }, [...store.boxes].sort((a, b) => (b.id === view()) - (a.id === view())).map(b => h('optgroup', { label: b.name + ' 서랍' }, one(inBox(b.id, '')), all.filter(c => !shared(c) && boxOf(c) === b.id).map(one))), all.filter(shared).map(one));
};
// 스크랩할 때 처음에 골라 둘 곳: 지난번에 고른 곳이 지금 서랍이면 그곳, 아니면 name 카테고리, 그것도 없으면 미분류
const scrapTo = name => { const in1 = c => view() === '*' || boxOf(c) === view(), c = name && (view() === '*' ? name : inBox(view(), name)); return set.scrapCat && store.seen().includes(set.scrapCat) && in1(set.scrapCat) ? set.scrapCat : c && store.seen().includes(c) ? c : looseHere(); };
// 스크랩과 아카이브 창의 카테고리 칸. 맨 아래 "+ 새 카테고리"를 고르면 이름 칸이 나오고, 저장할 때 만든다
function catPick(now, name) {
  const New = '\0', s = catSelect(now), i = h('input', { ariaLabel: '새 카테고리 이름', placeholder: '새 카테고리 이름', maxLength: 60, autocomplete: 'off', value: name || '', style: 'margin-top:8px' });
  const show = () => { i.hidden = s.value !== New; }; s.append(h('option', { value: New }, '+ 새 카테고리')); if (name) s.value = New; show(); s.onchange = () => { show(); if (!i.hidden) i.focus(); };
  return {
    el: h('div', {}, h('label', {}, '카테고리', s), i),
    // 고른 것을 { cat, fresh: 새로 만들 이름 }으로. 이름이 없거나 못 쓰는 이름이면 알리고 null
    get() {
      if (s.value !== New) return { cat: s.value }; const n = Md.sanitize(i.value.replace(/›/g, ' ').trim()), in1 = view() === '*' ? '' : view(), had = store.tree().find(c => low(c) === low(inBox(in1, n)));
      if (had && had !== VoiceCat && had !== TplCat) return { cat: had }; const why = !i.value.trim() || !n ? '새 카테고리의 이름을 적어 주세요.' : n === LooseName || n === Names.trash || n === VoiceCat || n === TplCat || /^[.$]/.test(n) || OURS.includes(n) ? '이 이름은 싱크메모가 쓰고 있어요. 다른 이름을 적어 주세요.' : '';
      if (why) { toast(why); i.focus(); return null; } return { cat: inBox(in1, n), fresh: n };
    }
  };
}
async function catMake(name) {   // 만들었거나 이미 있으면 true
  if (!name || !await work(async () => { const b = view() === '*' ? '' : view(); if (!store.seen().some(c => low(c) === low(inBox(b, name)))) await store.addCat(name, '', b); return true; }, '카테고리를 만드는 중')) return !name;
  if (set.catsHid) { set.catsHid = false; keep(); } side(); return true;
}
async function past(n) {
  let l = await work(() => store.history(n)); if (!l) return; if (n.key) l = await Promise.all(l.map(async o => Md.locked(o.Text) ? { ...o, Text: await Lock.open(o.Text, n.key) ?? o.Text } : o)); if (!l.length) return toast('아직 수정기록이 없어요.');
  const s = h('select', { ariaLabel: '언제의 내용' }, l.map((o, i) => h('option', { value: i }, new Date(o.Time).toLocaleString('ko-KR')))), v = h('div', { className: 'old' }), d = () => { v.innerHTML = Md.locked(l[s.value].Text) ? '다른 비밀번호로 잠근 내용이라 볼 수 없어요.' : Md.render(l[s.value].Text); pictures(v); }; s.onchange = d; d();
  const ok = await box('수정기록', h('div', {}, s, v), [['닫기', null], ...store.readOnly(n) ? [] : [['이 내용으로 되돌리기', () => Md.locked(l[s.value].Text) ? undefined : true, 1]]], 1);
  if (ok) { n.kept = false; edited(n, Md.fixLinks(l[s.value].Text, catOf(n.name))); show(n, 1); }
}

// ---- 알람: 이 화면이 열려 있는 동안만 울린다 ----
const bellTip = n => n.alarm ? `알람 바꾸기 (${Alarm.text(n.alarm)})` : '알람 맞추기';
async function alarmBox(n) {
  if (!n.text.trim()) return toast('빈 문서예요. 내용을 적은 뒤 알람을 맞춰 주세요.');
  const old = n.alarm, start = new Date(Date.now() + 36e5); start.setMinutes(0, 0, 0); const at = old && Alarm.at(old) > new Date() ? old.due : start;
  const date = h('input', { type: 'date', ariaLabel: '날짜' }), time = h('input', { type: 'time', ariaLabel: '시간' }), rep = h('select', { ariaLabel: '반복' }, [['', '한 번만'], ['day', '매일'], ['week', '매주'], ['month', '매달']].map(([v, t]) => h('option', { value: v, selected: v === (old?.repeat || '') }, t))), say = h('div', { className: 'say', role: 'status' });
  const put = t => { const [d, c] = Alarm.put(t).split(' '); date.value = d; time.value = c; tell(); };
  const read = () => {
    const d = Alarm.get(date.value + ' ' + time.value.slice(0, 5)), now = new Date(); if (!d) return null;
    const day = old?.repeat === 'month' && old.due.toDateString() === d.toDateString() ? old.day : d.getDate(), due = Alarm.next(d, rep.value, day, now);   // 반복 알람은 지난 날짜를 골라도 다음 차례부터
    return due > now ? { due, repeat: rep.value, day } : null;
  };
  const tell = () => {
    const a = read(), r = a?.repeat; say.classList.toggle('bad', !a);
    say.textContent = !a ? '이미 지난 시간이에요. 날짜나 시간을 다시 골라 주세요.' : `${Alarm.dayText(a.due)} ${Alarm.clock(a.due)}` + (!r ? '에 한 번 알려요.' : `부터 ${r === 'day' ? '매일' : r === 'week' ? `매주 ${'일월화수목금토'[a.due.getDay()]}요일` : `매달 ${a.day}일`} 알려요.` + (r === 'month' && a.day > 28 ? ' 그 날짜가 없는 달에는 마지막 날에 알려요.' : ''));
  };
  for (const e of [date, time, rep]) e.addEventListener('input', tell);
  const quick = h('div', { className: 'quick' }, [['10분 뒤', 10], ['30분 뒤', 30], ['1시간 뒤', 60], ['내일', 1440], ['모레', 2880]].map(([t, m]) => h('button', { className: 'pill', type: 'button', onclick: () => put(new Date(Date.now() + m * 6e4)) }, t)));
  const ask = CONFIG.app ? Phone.canRing() || demo ? null : h('button', { className: 'pill', type: 'button', style: 'margin-top:8px', onclick: () => Phone.askRing() }, '앱을 닫아도 울리게 폰의 알림 켜기') : 'Notification' in window && Notification.permission === 'default' && !demo ? h('button', { className: 'pill', type: 'button', style: 'margin-top:8px', onclick: async () => { if (await Notification.requestPermission() !== 'default') ask.remove(); } }, '다른 창을 볼 때도 알림 받기') : null;
  put(at);
  const r = await box('알람 ' + (old ? '바꾸기' : '맞추기'), h('div', {}, h('p', {}, leafOf(n.name)), quick, h('div', { className: 'pair' }, h('div', {}, h('label', {}, '날짜'), date), h('div', {}, h('label', {}, '시간'), time)), h('label', {}, '반복'), rep, say,
    h('p', { style: 'font-size:13.5px;margin:10px 0 0' }, CONFIG.app ? '앱을 닫아도 울려요. PC에서 새로 맞춘 알람은 폰이 알아내는 데 30분쯤 걸릴 수 있어요.' : 'PC의 싱크메모나 이 웹 화면이 열려 있어야 울려요. 닫혀 있었으면 다음에 열 때 알려 드려요.'), ask), [...old ? [['알람 끄기', 'off']] : [], ['취소', null], ['저장', () => read() || (tell(), undefined), 1]]);
  if (!r || n.dead) return; wake();
  if (await work(async () => { if (!n.id && r !== 'off') await store.save(n); await store.setAlarm(n, r === 'off' ? null : r); return true; }) && !demo) toast(r === 'off' ? '알람을 껐어요.' : '알람을 맞췄어요. PC에서도 울려요.');
}
const pops = new Map(); let today1 = ''; let sound = null, beeps = 0;
function wake() { try { sound ||= new AudioContext(); if (sound.state === 'suspended') sound.resume(); } catch { } }   // 브라우저는 한 번 누른 뒤에만 소리를 허락한다
document.addEventListener('pointerdown', wake, { once: true });
function hush() { clearInterval(beeps); beeps = 0; }
function beep() {
  if (set.quiet) return; hush(); let k = 0;
  const go = () => { if (++k > 20) return hush(); if (sound?.state !== 'running') return; for (const [at, f] of [[0, 880], [.18, 1175], [.36, 880]]) { const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + at; o.frequency.value = f; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .16); o.connect(g).connect(sound.destination); o.start(t); o.stop(t + .17); } };
  go(); beeps = setInterval(go, 1500);   // 자리에 없을 수 있으니 소리는 30초만. 알림은 그대로 남는다.
}
async function tellOut(title, body, tag) {
  if (document.visibilityState === 'visible' || !('Notification' in window) || Notification.permission !== 'granted') return;
  const o = { body, icon: 'icons/192.png', tag };
  try { const r = await navigator.serviceWorker?.getRegistration(); if (r) await r.showNotification(title, o); else new Notification(title, o).onclick = () => focus(); } catch { }
}
function ring() {
  if (CONFIG.app && document.visibilityState === 'hidden') return hush();   // 폰 앱이 뒤에 있으면 폰의 알림이 대신 울린다
  if (store && today1 !== Habit.day()) { if (today1) draw(); today1 = Habit.day(); }   // 밤 12시가 지나면 루틴의 오늘이 바뀐다
  const mine = store && !set.noHabits ? store.habits.map(x => ({ x, at: Habit.rings(x) })).filter(k => k.at && k.at <= new Date()) : [], hkey = k => 'habit ' + k.x.id + Alarm.put(k.at);
  ringNotes(store ? [...store.notes.filter(n => n.alarm && !store.unused(n) && Alarm.at(n.alarm) <= new Date()).map(n => ({ a: n.alarm, n })), ...(set.noTasks ? [] : store.ringing || []).filter(a => a.todo != null && Alarm.at(a) <= new Date()).map(a => store.todoOf(a)).filter(Boolean)] : []);
  ringHabits(mine, hkey);
  if (!pops.size) { hush(); document.querySelector('.alarms')?.remove(); }
}
// 메모와 할일의 알람: 루틴과 같은 모양이고, 함께 울리면 창 하나에 모은다(사용자 결정). 다른 기기에서 확인한 것은 여기서도 빠진다
const faceOf = n => { const c = catOf(placeOf(n)); return c && (store.icon(c) || topOf(c) && store.icon(topOf(c))) || '📝'; };
let notesRang = new Map(), notesWas = '', notesMany = false;   // 이 창에 나온 것들: 알람 ID → 울린 시각. 여럿이던 창은 하나가 남아도 목록 그대로 둔다
function ringNotes(due) {   // due: { a: 알람, n: 문서, t: 할일에 맞춘 것이면 그 할일 }
  const had = pops.get('note'), at = x => Alarm.put(Alarm.at(x.a)); if (!due.length) { had?.remove(); pops.delete('note'); notesRang.clear(); notesWas = ''; notesMany = false; return; }
  due.sort((x, y) => Alarm.at(x.a) - Alarm.at(y.a)); const came = due.filter(x => notesRang.get(x.a.id) !== at(x)), now = new Date(), late = due.some(x => now - Alarm.at(x.a) >= 3e5); notesRang = new Map(due.map(x => [x.a.id, at(x)])); notesMany ||= due.length > 1;
  const sig = JSON.stringify([late, notesMany, due.map(({ a, n, t }) => [a.raw, placeOf(n), t ? [t.title, t.notes, t.due, t.dead] : n.text, !!n.locked, faceOf(n), store.colorOf(n.name, n.own)])]); if (sig === notesWas && !came.length) return; notesWas = sig;
  const nameOf = x => x.t ? x.t.title : leafOf(placeOf(x.n)), face = (x, s) => x.t ? h('span', { className: 'hFace', style: 'color:#3B6FB5', html: svg('Task', s) }) : h('span', { className: 'hFace' }, faceOf(x.n));   // 할일은 왼쪽 메뉴의 Google Tasks와 같은 그림(사용자 결정)
  const end = (l, later) => { const a = l.map(x => store.notes.includes(x.n) && store.ringing.find(y => y.id === x.a.id)).filter(Boolean); if (a.length) work(() => store.answer(a, later)); }, go = x => { end([x]); show(x.n); }, x = due[0], { a, n, t } = x, c = notesMany ? COLORS[0] : colorOf(store.colorOf(n.name, n.own)), times = new Set(due.map(x => Alarm.clock(x.a.due)));
  const btn = (t, f, cls = '') => h('button', { type: 'button', className: 'btn ' + cls, onclick: f }, t), row = x => h('div', {}, face(x, 20), h('b', {}, nameOf(x)), btn('열기', () => go(x)), btn('확인', () => end([x]))), tasksOnly = due.every(x => x.t);
  const whole = () => { const l = n.text.replace(/^\s*\n/, '').split('\n'), s = t ? t.notes || '' : Md.isTitle(leafOf(n.name), Md.title(l[0])) ? l.slice(1).join('\n').replace(/^(\s*\n)+/, '') : n.text; return s.trim() && h('div', { className: 'v', onclick: tap, html: Md.render(s, 8) }); };   // 제목은 위에 크게 있어 첫 줄이 같으면 뺀다
  const e = h('section', { className: 'alarm', role: 'alertdialog', ariaLabel: (tasksOnly ? '할일 알람 ' : '메모 알람 ') + due.map(nameOf).join(', '), style: `background:${c[2]};--c:${notesMany ? '#1F7F77' : c[4]}` },
    h('header', { style: 'background:' + c[3] }, h('span', { html: svg('BellOn', 30) }), h('div', {}, h('b', {}, late ? '놓친 알람이 있어요' : tasksOnly ? '할일 알람이에요' : '메모 알람이에요'), h('small', {}, notesMany ? (times.size === 1 ? [...times][0] + ', ' : '') + `${due.length}개 남았어요` : Alarm.when(a, late)))),
    notesMany ? [h('p', { className: 'hCheer' }, tasksOnly ? '확인할 할일이에요' : due.some(x => x.t) ? '확인할 메모와 할일이에요' : '확인할 메모예요'), h('div', { className: 'hRung' }, due.map(row))]
      : [h('div', { className: 'hAsk' }, face(x, 40), h('div', {}, h('b', {}, nameOf(x)), h('small', {}, t ? leafOf(placeOf(n)) + TodoText.dueText(t.due) + TodoText.deadText(t.dead) : catOf(placeOf(n)) || '미분류'))), !t && n.locked ? h('div', { className: 'v' }, '🔒 잠긴 문서예요') : whole()],
    h('div', { className: 'acts' }, btn(notesMany ? '모두 확인' : '확인', () => end(due), 'main1'), btn('10분 뒤 다시', () => end(due, true)), notesMany ? null : btn(t ? '할일 열기' : '메모 열기', () => go(x))));
  if (had) { had.replaceWith(e); pops.set('note', e); if (came.length) beep(); } else pop('note', e);
  if (!notesMany) pictures(e); if (came.length) tellOut('싱크메모 알람', due.map(x => `${nameOf(x)}${notesMany ? '' : '\n' + Alarm.when(x.a, late)}`).join('\n'), 'note');
}
// 루틴의 알람: 시간이 된 것을 창 하나에 모은다(사용자가 물어 정함). 그 안에서 하나씩 체크하고, 창은 남은 것이 없으면 닫힌다
let rang = new Map(), rangWas = '';   // 이 창에 나온 루틴들: ID → 울린 시각
function ringHabits(mine, hkey) {
  const had = pops.get('habit'); if (!mine.length) { had?.remove(); pops.delete('habit'); rang.clear(); rangWas = ''; return; }
  const t = Habit.day(), came = mine.filter(k => rang.get(k.x.id) !== hkey(k)); if (!had) rang.clear(); for (const k of mine) rang.set(k.x.id, hkey(k));
  const all = store.habits.filter(x => rang.has(x.id) && (Habit.did(x, t) || mine.some(k => k.x.id === x.id))), left = all.filter(x => !Habit.did(x, t)), sig = all.map(x => x.id + Habit.did(x, t) + x.name + x.icon + x.color).join() + t; if (sig === rangWas && !came.length) return; rangWas = sig;
  const put = f => work(() => store.setHabits(Object.fromEntries(left.map(f)))), one = all.length === 1, c = COLORS.find(y => y[0] === all[0].color) || COLORS[0], say = Habit.crowd(left, t), times = new Set(left.map(x => x.alarm));
  const row = x => { const k = Habit.did(x, t), [run] = Habit.runs(x, t), c = COLORS.find(y => y[0] === x.color) || COLORS[0]; return h('button', { type: 'button', style: `--c:${c[4]}`, ariaPressed: String(k), onclick: () => x.unit ? habits.write(x.id, t) : work(() => store.setHabits({ [x.id + ' ' + t]: k ? '0' : '1' })) }, h('i', { className: 'hTap' + (k ? ' yes' : ''), html: k ? svg('Check', 15) : '' }), h('span', { className: 'hFace' }, Habit.face(x.icon) || '✔'), h('b', {}, x.name), h('small', {}, run ? Habit.streak(x, run) : '')); };
  const e = h('section', { className: 'alarm hAlarm', role: 'alertdialog', ariaLabel: '루틴 알람 ' + left.map(x => x.name).join(', '), style: one ? `background:${c[2]};--c:${c[4]}` : 'background:#FFF7C5;--c:#1F7F77' },
    h('header', { style: 'background:' + (one ? c[3] : '#FBE98A') }, h('span', { html: svg('BellOn', 30) }), h('div', {}, h('b', {}, '루틴 할 시간이에요'), h('small', {}, one ? `${Habit.days(Habit.now(all[0]))} ${Habit.clock(all[0].alarm)}` : (times.size === 1 ? Habit.clock([...times][0]) + ', ' : '') + `${left.length}개 남았어요`))),
    one ? h('div', { className: 'hAsk' }, h('span', { className: 'hFace' }, Habit.face(all[0].icon) || '✔'), h('div', {}, h('b', {}, all[0].name), h('small', {}, say))) : [h('p', { className: 'hCheer' }, say), h('div', { className: 'hRung' }, all.map(row))],
    h('div', { className: 'acts' }, h('button', { className: 'btn main1', onclick: () => put(x => [x.id + ' ' + t, '1']) }, one ? '했어요' : '모두 했어요'), one && all[0].unit ? h('button', { className: 'btn', onclick: () => habits.write(all[0].id, t) }, '기록하기') : null, h('button', { className: 'btn', onclick: () => put(x => ['z ' + x.id, Habit.later()]) }, '10분 뒤 다시'), h('button', { className: 'btn', onclick: () => put(x => ['z ' + x.id, t + ' off']) }, '닫기')));
  if (had) { had.replaceWith(e); pops.set('habit', e); if (came.length) beep(); } else pop('habit', e);
  if (came.length) tellOut('루틴 할 시간이에요', `${left.map(x => x.name).join(', ')}\n${say}`, 'habit');
}
function pop(k, e) { let all = document.querySelector('.alarms'); if (!all) document.body.append(all = h('div', { className: 'alarms' })); all.append(e); pops.set(k, e); beep(); }
setInterval(ring, 3000); if (CONFIG.app) document.addEventListener('visibilitychange', ring);

// ---- 문서 칸 ----
// 태그를 고른 채 만들면 그 태그를 붙이고, 날짜와 검색은 푼다. 그래야 새 문서가 목록에 보인다
if (CONFIG.app) window.appOpen = id => { const n = id && store?.notes.find(x => x.id === id); if (n) show(n); else if (!id && store) fresh(); else toast('메모를 찾지 못했어요. 지워졌을 수 있어요.'); };   // 폰의 위젯에서
if (CONFIG.app) window.appHabit = id => { if (set.noHabits) return toast("루틴을 '사용 안 함'으로 해 두었어요.", '옵션 열기', options); uncover(); if (open) close(false); pick('?habit'); pane(); if (id !== '1' && habits.get(id)?.unit) habits.write(id, Habit.day()); };   // 폰의 루틴 위젯과 알림에서
if (CONFIG.app) window.appParts = { h, box, sure, toast, two, work: (...a) => work(...a), show: n => show(n), close: () => close(), draw: () => draw(), store: () => store, open: () => open, face: n => faceOf(n), cat: () => sel === '' || sel === '*' || sel[0] === '?' ? looseHere() : sel, view: () => view() };   // voice.js(음성 메모)가 쓴다
function fresh() { if (sel === VoiceCat) { sel = ''; picks = []; }   // 음성 메모 칸에는 녹음한 메모만 둔다
  const c = sel === '' || sel === '*' || sel[0] === '?' ? looseHere() : sel, n = store.create(c); const with1 = [...sel.startsWith(TagKey) ? [sel.slice(2)] : [], ...picks]; if (with1.length) n.text = n.given = '\n\n#' + with1.join(' #'); const url = window.copied?.() || '', add = url && withUrl(n, url); day = null; query = ''; const q = document.querySelector('.find:not(.tagFind) input'); if (q) q.value = ''; show(n); editor?.put([add ? add.at : 0, 0]); document.querySelector('textarea.raw')?.focus(); if (add) add.go(); }
// 폰 앱: 복사해 둔 인터넷 주소를 새 문서에 넣는다. 우선 사이트 이름을 제목으로 두고, 제목과 그림을 찾으면 바꾼다. "빼기"를 누르면 그 줄만 빠진다
function withUrl(n, url) {
  const host = Md.write([{ kind: 'head', pre: '# ', segs: [{ t: new URL(url).hostname }] }]), before = n.text, mine = store; let head = host, out = false; n.text = `${host}\n\n${url}\n\n${before}`; n.given = null;
  const has = l => [...Md.urls(l)].some(u => u === url || u === Store.link('x', url).slice(4, -1));
  const swap = t => {   // 보고 있으면 바뀐 줄만 바꿔, 치던 글과 커서를 건드리지 않는다
    const old = n.text; n.text = t; if (open !== n || !store.notes.includes(n)) return; if (n.id) edited(n, t); const ta = document.querySelector('textarea.raw');
    if (ta) { const p = ta.selectionStart + (ta.selectionStart > old.indexOf(url) ? t.length - old.length : 0); ta.value = t; ta.setSelectionRange(Math.max(0, p), Math.max(0, p)); }
    else if (editor) { const a = old.split('\n'), b = t.split('\n'), s = editor.sel(); if (a.length === b.length && editor.all().length === a.length) b.forEach((l, i) => { if (l !== a[i]) editor.replace(i, 1, Md.read(l)); }); else editor.set(t); editor.last = t; if (s && document.activeElement === editor.root) editor.put(...a.length === b.length ? [s.a, s.b] : [[0, 0]]); }
    const b = document.querySelector('.pane .head b'); if (b) b.textContent = leafOf(n.name); pictures(document.querySelector('.pane .doc') || document.querySelector('.pane')); list();
  };
  const drop = () => {
    out = true; const l = n.text.split('\n').filter((x, i, all) => !has(x) && !(x === head && all.findIndex(y => y.trim()) === i)), t = l.join('\n').replace(/^\n+/, ''); if (!t.trim()) n.given = t; else if (before && t === before.trimStart()) n.given = t; swap(t);
  };
  const go = async () => {
    const had = !set.noDup && store.savedAt(url, n); if (had) toast('이미 저장한 링크예요.', '그 문서 열기', () => { drop(); if (store === mine && store.notes.includes(had)) show(had); }, '빼기', drop); else toast('복사한 주소를 넣었어요.', '빼기', drop);
    if (set.noPreview) return; const i = await window.lookUp(url); if (!i?.Title || out || store !== mine) return;
    const info = { Title: i.Title, Text: i.Text, Image: i.Image }, key = Store.link('x', url).slice(4, -1); store.cards.set(url, info); work(() => store.saveCard(key, info)); if (n.dead) return;
    if (open !== n) { store.nameScraps(); draw(); return; }
    const t = Store.named(n.text, u => u === url || u === key ? info : null); head = Md.write([{ kind: 'head', pre: '# ', segs: [{ t: i.Title }] }]); if (t !== n.text) swap(t);
  };
  return { at: 4, go };
}
// ---- 템플릿 (templates.js) ----
const tplNotes = () => store.notes.filter(n => catOf(placeOf(n)) === TplCat && !n.locked && !n.todo && !n.dead && n.text.trim()).sort((a, b) => Names1.compare(leafOf(a.name), leafOf(b.name)));
// 빈 문서의 맨 아래에 나오는 "템플릿 불러오기". 등록한 것이 없으면 나오지 않는다
const pullable = n => !n.locked && !n.todo && catOf(placeOf(n)) !== TplCat && Templates.empty(n.text) && tplNotes().length > 0;
const UseTip = '이 템플릿으로 새 문서', NotTpl = "'템플릿'은 싱크메모가 쓰는 이름이에요. 문서의 점 세 개 메뉴에서 '템플릿 등록'을 눌러 주세요.", isTpl = n => catOf(placeOf(n)) === TplCat && !n.locked && !n.todo && !n.dead && !!n.text.trim();
const pullLook = (b, n) => { const use = isTpl(n); b.hidden = !use && !pullable(n); b.title = use ? '이 내용으로 채운 새 문서를 만들어요. 템플릿은 그대로 있어요' : '등록해 둔 템플릿을 골라 이 문서에 넣어요'; b.lastChild.textContent = use ? UseTip : '템플릿 불러오기'; return b; };
const pullBtn = n => pullLook(h('button', { className: 'pull1', onpointerdown: e => e.preventDefault(), onclick: e => isTpl(n) ? useTpl(n) : menu(e, tplNotes().map(t => [leafOf(t.name), () => pull(n, t)])) }, h('span', { html: svg('Form', 18) }), ' '), n);
const pullShow = n => { const b = document.querySelector('.pull1'); if (b && open === n) pullLook(b, n); };
// 템플릿에서 바로 새 문서 만들기. 문서는 미분류에 생긴다
async function useTpl(t) {
  const text = Templates.fill(leafOf(t.name), t.text, ''); if (sel === TplCat) { sel = ''; picks = []; day = null; query = ''; const q = document.querySelector('.find:not(.tagFind) input'); if (q) q.value = ''; }
  const n = store.create(looseHere(), Md.fixLinks(text, looseHere())); show(n); await work(() => store.save(n)); if (open === n) { const b = document.querySelector('.pane .head b'); if (b) b.textContent = leafOf(n.name); } draw();
}
function pull(n, t) {
  if (open !== n || n.dead || t.dead || t.locked || !pullable(n)) return;   // 고르는 사이에 적은 글은 덮지 않는다
  edited(n, Templates.fill(leafOf(t.name), t.text, catOf(n.name), new Date(), n.text)); n.given = null; clearTimeout(saveTimer); pane(); work(() => store.save(n)).then(() => { const b = document.querySelector('.pane .head b'); if (open === n && b) b.textContent = leafOf(n.name); draw(); });
}
async function saveTpl(n) {
  if (!bodyOf(n).trim()) return toast('빈 문서예요. 내용을 적은 뒤 템플릿으로 등록해 주세요.');
  const was = leafOf(n.name), name = await box('템플릿 등록', h('div', {}, h('p', {}, '이 문서를 본떠 템플릿을 만들어요. 이 문서는 그대로 있어요. 새 문서를 만들면 아래쪽에 "템플릿 불러오기"가 나와요.'), h('input', { value: nameless(n) ? '' : Templates.bare(was), maxLength: 40, ariaLabel: '템플릿 이름', placeholder: '템플릿 이름', autocomplete: 'off' })), [['취소', null], ['등록', b => Md.sanitize(b.querySelector('input').value) || undefined, 1]]); if (!name) return;
  const text = Templates.save(was, name, bodyOf(n));
  const t = await work(async () => { if (!store.seen().includes(TplCat)) await store.addCat(TplCat); const t = store.create(TplCat, text, name); await store.save(t); return t; }); draw();
  if (t) toast('템플릿으로 등록했어요.', '열기', () => store.notes.includes(t) && show(t));
}
async function newTodo() { const n = await todo.make(); if (n) { day = null; query = ''; show(n); } }
function close(redraw = true) {
  if (editor?.telling) editor.tell(); todoView?.leave(); todoView = null; tasks?.look(null); const n = open; open = null; editor = null; spellView?.end(); spellView = null; clearTimeout(saveTimer); if (!n) return;
  if (store.blank(n)) { n.dead = true; store.notes = store.notes.filter(x => x !== n); } else if (!n.dead && !store.readOnly(n)) work(() => store.finish(n)).then(() => { if (open !== n && !n.fresh) store.forget(n); });
  if (redraw) { pane(); draw(); }
}
function show(n, again) { if (chosen) { chosen = null; main(); } if (open === n && !again) return; if (open && open !== n) close(false); open = n; pane(); draw(); if (query.trim()) goGlow(); }
function paint() { const p = document.querySelector('.pane'); if (!open || !p) return; const c = colorOf(store.colorOf(open.name, open.own)), [paper] = Paper.split(open.look), ruled = !!Paper.RULED[paper] && !open.todo, body = p.querySelector(':scope>.body');
  p.style.background = Paper.base(paper, c); p.style.setProperty('--paper', Paper.base(paper, c)); p.querySelector(':scope>.head').style.background = Paper.strip(paper, c); if (body) body.style.background = Paper.RULED[paper] ? '' : Paper.css(paper, c) + ' local';
  for (const d of p.querySelectorAll('.doc,.raw')) { d.classList.toggle('ruled', ruled); d.classList.toggle('legal', ruled && paper === 'legal'); d.style.setProperty('--rule', ruled ? Paper.css(paper, c, ROW) : ''); if (ruled && d.matches('.doc')) snap(d); }
}
// ---- 꾸미기(paper.js): 종이는 연 문서에, 장식은 PC의 바탕화면과 폰 위젯에 보인다 ----
function snap(doc) { const look = () => { for (const a of doc.querySelectorAll('.atom,.pic')) fitRow.observe(a); }; look(); if (doc.snapper) return; doc.snapper = new MutationObserver(look); doc.snapper.observe(doc, { childList: true, subtree: true }); }
function lookBox(n) {
  const el = h('div', { className: 'looks' }), draw = () => {
    const c = colorOf(store.colorOf(placeOf(n), n.own)), now = Paper.split(n.look), was = document.activeElement?.dataset?.k;
    const part = (title, list, i) => [h('h3', {}, title), h('div', { className: 'papers', role: 'group', ariaLabel: title }, list.map(([k, name]) => { const v = i ? [now[0], k] : [k, now[1]], b = h('button', { type: 'button', className: now[i] === k ? 'on' : '', ariaPressed: String(now[i] === k), onclick: () => { work(() => store.look(n, Paper.join(...v))).then(() => { if (el.isConnected) draw(); paint(); }); draw(); paint(); } }, h('span', { html: Paper.thumb(i ? now[0] + '+' + k : k + '+none', c) }), name); b.dataset.k = i + k; return b; }))];
    el.replaceChildren(...part('종이', Paper.PAPERS, 0), ...part('장식', Paper.DECOS, 1), h('p', {}, '장식은 PC의 바탕화면 메모와 폰 위젯에서 보여요.' + (n.todo ? ' 할일 문서에는 종이의 줄이 나오지 않아요.' : ''))); if (was) el.querySelector(`[data-k="${was}"]`)?.focus();
  };
  draw(); return box('메모 꾸미기', el, [['닫기', null, 1]], true);
}
function head() {   // 뒤에서 바뀐 것을 문서 칸에 맞춘다
  if (!open) { if (sel === '?habit' && !document.querySelector('.pane')?.contains(document.activeElement?.closest?.('input'))) pane(); return; } if (!store.notes.includes(open)) { open = null; editor = null; pane(); return; }
  const b = document.querySelector('.pane>.head b'); if (b) b.textContent = leafOf(open.name); const f = document.querySelector('.foot'); if (f) f.lastChild.textContent = '수정 ' + when(open.edited); paint();
  const bl = document.querySelector('.pane .bell'); if (bl) { bl.innerHTML = svg(open.alarm ? 'BellOn' : 'Bell'); bl.classList.toggle('on1', !!open.alarm); bl.title = bl.ariaLabel = bellTip(open); }
  if (editor && bodyOf(open) !== editor.last || document.querySelector('.pane')?.dataset.kind !== kindOf(open)) pane(); else { renamed(); backs(); }
}
// ---- 문서끼리 연결 ----
const titleOf = n => n ? nameless(n) ? '제목 없는 메모' : leafOf(placeOf(n)) : null;
// 연결한 문서의 제목이 바뀌었으면 화면의 글자만 바꾼다. 적힌 글은 그대로라 저장할 것이 없다
function renamed() { for (const s of document.querySelectorAll('.pane [data-doc]')) { const l = Md.docs(s.dataset.x)[0], t = l && Md.look.docOf(l, l.label); if (!l) continue; s.classList.toggle('lost', t == null); if (s.textContent !== (t ?? l.label)) s.textContent = t ?? l.label; } }
// 문서 맨 아래의 "이 문서를 연결한 문서"
function backs() {
  const body = document.querySelector('.pane .body'), n = open; if (!body || !n) return; const l = n.locked && !n.key ? [] : store.backs(n), was = body.querySelector('.backs'), key = l.map(x => bornOf(x) + titleOf(x) + catOf(placeOf(x))).join('\n');
  if (!l.length) return was?.remove(); if (was?.key === key) return;
  const el = h('section', { className: 'backs', ariaLabel: '이 문서를 연결한 문서' }, h('h3', {}, '이 문서를 연결한 문서 ', h('b', {}, l.length)), l.map(x => h('button', { type: 'button', onclick: () => show(x) }, h('span', { html: svg('DocLink', 18) }), h('b', {}, titleOf(x)), h('small', {}, whereOf(catOf(placeOf(x)))))));
  el.key = key; if (was) was.replaceWith(el); else body.append(el);
}
function goDoc(x) {   // x: 글에 적힌 링크
  const l = Md.docs(x)[0], n = l && store.docAt(l, l.label); if (n) return show(n); const t = l && store.binAt(l);
  if (t) toast(`'${leafOf(t.from)}' 문서는 휴지통에 있어요.`, '되살리기', () => work(() => store.restore(t))); else toast('연결한 문서를 찾을 수 없어요. 지워졌을 수 있어요.');
}
// [[을 치거나 문서 연결 단추를 누르면 뜨는 목록
function docHelp(where, n, raw) {
  let asked = false; const link = (to, len) => { where.put(len, Md.docLink(to.name, store.bornFor(to), catOf(n.name)), !raw); if (to.id) work(() => store.pin(to)); };
  const all = () => store.notes.filter(x => x !== n && !x.dead && !store.unused(x) && !nameless(x) && !store.blank(x)).sort((a, b) => a.edited < b.edited ? 1 : -1).map(x => ({ t: leafOf(placeOf(x)).normalize('NFC'), n: x }));
  // 다 적고 ]]로 닫아도 이어진다
  where.el.addEventListener('input', () => { const m = /\[\[([^[\]]{1,60})\]\]$/.exec(where.line() ?? ''), s = m && all().filter(d => low(d.t) === low(m[1].trim())); if (s?.length) link(s[0].n, m[0].length); });
  const help = listHelp({ h }, where, { label: '연결할 문서', cls: 'docpop', at: DocFind.at, all, search: DocFind.search, key: d => d.make ? '+' + d.make : d.n.name,
    draw: d => d.make ? [h('b', {}, `＋ '${d.make}' 새 문서 만들기`)] : [h('b', {}, d.t), d.n.locked ? h('span', { html: svg('LockClosed', 14) }) : null, h('small', {}, whereOf(catOf(placeOf(d.n))))],
    pick: (d, len) => { asked = false; if (!d.make) return link(d.n, len); const x = store.create(catOf(placeOf(n)), '# ' + d.make + '\n\n'); link(x, len); work(() => store.save(x)); toast(`'${titleOf(x)}' 문서를 만들어 연결했어요.`, '열기', () => show(x)); },
    esc: m => { if (asked && !m.typed) where.put(m.len, ''); asked = false; } });
  return () => { asked = true; help.show(); };
}
// 접어 둔 목록: folds의 한 칸이 문서 하나("만든시각 이름 이름", docs-format.md). 잠긴 문서는 이 화면을 닫을 때까지만 기억한다
const foldNow = new Map(), bornOf = n => n.locked || n.key || !n.born ? null : isNaN(new Date(n.born)) ? null : stamp(new Date(n.born));
function foldsOf(n) { const b = bornOf(n); return b ? set.folds.find(f => f.startsWith(b + ' '))?.split(' ').slice(1) || [] : foldNow.get(n) || []; }
function folded(n, keys) { const b = bornOf(n); if (!b) return void foldNow.set(n, keys); const l = set.folds.filter(f => !f.startsWith(b + ' ')); if (keys.length) l.push([b, ...keys].join(' ')); set.folds = l; keep(); }
function pane() {
  if (editor?.telling) editor.tell();
  const el = document.querySelector('.pane'), n = open; editor = null; spellView?.end(); spellView = null; el.style.background = ''; el.className = 'pane' + (n ? '' : ' empty');
  if (!n && sel === '?habit') {
    const x = habits.get(habits.who); el.classList.toggle('empty', !x); delete el.dataset.kind; if (!x) return el.replaceChildren(h('p', {}, '루틴을 누르면 여기에', h('br'), '그 루틴의 기록이 나와요.'));
    const top = el.querySelector('.hOne')?.scrollTop || 0; el.replaceChildren(...habits.one(x, () => { habits.who = null; main(); pane(); })); el.querySelector('.hOne').scrollTop = top; return;
  }
  if (!n) return el.replaceChildren(h('p', {}, '문서를 누르면 여기에 통째로 보여요.', h('br'), '바로 고칠 수도 있어요.'));
  el.dataset.kind = kindOf(n); todoView?.leave(); todoView = null;
  const body = h('div', { className: 'body' }), ro = store.readOnly(n), attach = async f => { if (!await bigOk(f)) return; const md = await work(() => store.attach(f), '올리는 중'); return md && Md.fixLinks(md, catOf(n.name)); };
  el.replaceChildren(h('div', { className: 'head' }, ib('Close', '닫기', () => close(), 'backBtn'), h('b', {}, leafOf(n.name)), ib(n.star ? 'StarOn' : 'Star', starTip(n), () => starred(n), 'star2' + (n.star ? ' on2' : '')), n.todo && !n.alarm ? null : ib(n.alarm ? 'BellOn' : 'Bell', bellTip(n), () => alarmBox(n), 'bell' + (n.alarm ? ' on1' : '')), latch(n), ib('Trash', '휴지통으로 보내기', () => toss(n)), !n.todo && (!n.locked || n.key) ? ib('Share', '공유', e => menu(e, shareItems(n))) : null, ib('More', '메뉴', e => noteMenu(e, n, true))), body,
    pullBtn(n), h('div', { className: 'foot' }, h('span', {}, '작성 ' + when(n.born)), h('span', {}, '수정 ' + when(n.edited))));
  const doc = h('div', { className: 'doc' });
  if (ro) {
    if (n.locked) body.append(h('button', { className: 'shut1', onclick: () => openLocked(n) }, h('span', { html: svg('LockClosed', 46) }), '눌러서 열기'));
    else if (n.todo && tasks) { todoView = todo.view(n); body.append(todoView.el); todoView.el.addEventListener('click', e => { if (e.target.closest('.doc')) tap(e); }); tasks.look(n); }
    else { body.append(h('div', { className: 'note' }, '할일 문서는 아직 보기만 할 수 있어요. 고치기는 PC용이나 구글 할일에서 해 주세요.'), doc); doc.innerHTML = Md.render(n.text); doc.onclick = tap; pictures(doc); }
  } else if (set.raw) {
    const ta = h('textarea', { className: 'raw', value: bodyOf(n), ariaLabel: '마크다운 글', oninput: e => edited(n, e.target.value) }), start = () => ta.value.lastIndexOf('\n', ta.selectionStart - 1) + 1; body.append(ta);
    const where = { el: ta, line: () => ta.selectionStart === ta.selectionEnd && document.activeElement === ta ? ta.value.slice(ta.selectionStart ? start() : 0, ta.selectionStart) : null, put: (k, t) => { const c = ta.selectionStart; if (/\s/.test(ta.value[c] || '')) t = t.trimEnd(); ta.setRangeText(t, c - k, c, 'end'); edited(n, ta.value); },
      rect: k => { const s = getComputedStyle(ta), b = ta.getBoundingClientRect(), m = h('div', { style: `position:fixed;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;box-sizing:border-box;left:${b.left}px;top:${b.top - ta.scrollTop}px;width:${ta.clientWidth}px;font:${s.font};padding:${s.padding}` }, ta.value.slice(0, ta.selectionStart - k)), i = h('span', {}, '#'); m.append(i); document.body.append(m); const r = i.getBoundingClientRect(); m.remove(); return r; } }; tagHelp({ h }, where, usedTags); docHelp(where, n, true);
  }
  else {
    editor = new Editor(doc, { change: t => { edited(n, t); spellView?.touch(); }, attach, open: tap }); editor.draw = pictures; editor.toobig = () => sure('표가 너무 커요', '칸이 너무 많아 표로 넣으면 메모가 느려져요. 필요한 부분만 복사하거나, 클립 단추로 엑셀 파일을 붙여 주세요.', '확인'); doc.setAttribute('aria-label', '글'); doc.setAttribute('role', 'textbox'); doc.setAttribute('aria-multiline', 'true'); editor.onfold = k => folded(n, k); editor.set(bodyOf(n), foldsOf(n)); unfold(); body.append(doc); pictures(doc); const ed = editor; tagHelp({ h }, ed.asTags, usedTags); const askDoc = docHelp(ed.asTags, n);
    const t = (icon, tip, go, cls = '', k) => { const b = ib(icon, tip, go, cls); b.onpointerdown = e => e.preventDefault(); if (k) b.style.setProperty('--k', k); return b; }, need = r => { if (r === false) toast('먼저 꾸밀 글자를 골라 주세요.'); };
    const pick = accept => h('input', { type: 'file', multiple: true, accept, hidden: true, onchange: e => { ed.files([...e.target.files]); e.target.value = ''; } }), file = pick(''), pic = pick('image/*');
    const sheet = async (old, t) => { const md = await tableBox(t, old == null); if (md && open === n) editor?.putTable(old, md); };
    const link = ed.onlink = async () => { const k = ed.linkNow(), r = await linkBox(k.name, k.url); if (r && editor === ed) ed.putLink(k, r.name, r.url); };
    doc.addEventListener('dblclick', e => { const x = e.target.closest('.atom.table')?.dataset.x; if (x) sheet(x, Md.grid(x)); });
    doc.addEventListener('click', e => { const l = e.target.closest('.atom.table') && e.target.closest('.l'); if (l) ed.put([[...doc.children].indexOf(l), 1]); });
    // 서식 단추. 실행취소는 늘 보인다. 종류와 차례, 묶은 것은 PC용(NoteWindow.cs의 Tools)과 같다.
    // 묶은 단추를 누르면 마지막에 쓴 것이 바로 되고, 옆의 화살표를 누르면 고른다. 칸이 좁으면 fit이 글씨 색, 형광펜, 목록 차례로 + 메뉴의 아래쪽에 넣고, 넓으면 + 메뉴의 위쪽 것부터 자리만큼 밖으로 꺼낸다(PC의 SpaceBar와 같다).
    // 항목: [이름표, 그림, 이름, 할 일, 색]. 이름표가 없으면 마지막에 쓴 것으로 기억하지 않는다
    const head = n => () => ed.heading(ed.shape === 'h' + n ? 0 : n), pen = (key, v) => () => need(ed.style(key, v));
    const table = e => { const x = ed.tableNow(); if (x) sheet(x, Md.grid(x)); else tableSize(e, (r, c) => sheet(null, { rows: Array.from({ length: r }, () => Array(c).fill('')), align: Array(c).fill('') })); };
    const addDoc = () => { const s = ed.sel(), u = s && !s.one && s.a[0] === s.b[0] ? ed.cut(ed.all()[s.a[0]].segs, s.a[1], s.b[1]) : []; if (s && !s.one && !u.length) ed.put(s.b); ed.insert('[[' + (u.every(g => g.x == null) ? u.map(g => g.t).join('').replace(/[[\]]/g, '').trim().slice(0, 60) : '')); askDoc(); };
    const groups = {
      head: ['제목 고르기', [['h1', 'Heading', '큰 제목', head(1)], ['h2', 'Heading2', '중간 제목', head(2)], ['h3', 'Heading3', '작은 제목', head(3)], ['', '', '보통 글', () => ed.heading(0)]]],
      mark: ['형광펜 고르기', [['yellow', 'Marker', '노랑 형광펜', pen('m', 'yellow'), '#FFE033'], ['pink', 'Marker', '분홍 형광펜', pen('m', 'pink'), '#FF96C2'], ['', '', '형광펜 지우기', pen('m', null)]]],
      ink: ['글씨 색 고르기', [['red', 'Ink', '빨강 글씨', pen('c', 'red'), '#D32F2F'], ['blue', 'Ink', '파랑 글씨', pen('c', 'blue'), '#1565C0'], ['', '', '글씨 색 지우기', pen('c', null)]]],
      list: ['목록 고르기', [['bullet', 'Bullets', '점 목록', () => ed.kind('bullet', '- ')], ['num', 'Numbers', '번호 목록', () => ed.kind('num', '1. ')], ['in', 'Indent', '들여쓰기', () => ed.indent(false, true), , 'Tab'], ['out', 'Outdent', '내어쓰기', () => ed.indent(true, true), , 'Shift+Tab']]],
      put: ['더보기: 넣기와 나머지 편집', [['pic', 'Picture', '이미지 넣기', () => pic.click()], ['file', 'Clip', '파일 붙이기', () => file.click()], ['link', 'Link', '링크', link, , 'Ctrl+K'], ['face', 'Smile', '이모티콘 넣기', () => emojiBox('이모티콘 넣기', f => ed.insert(f.text))], ['doc', 'DocLink', '문서 연결', addDoc, , '[['], ['line', 'Divider', '구분선 넣기', () => ed.divider()], ['quote', 'Quote', '인용 상자', () => ed.kind('quote', '> ')], ['strike', 'Strike', '취소선', () => need(ed.style('s'))]]],
    }, last = set.last ||= {}, bars = {}, isIn = k => bars[k].classList.contains('in1'), at = el => ({ currentTarget: el, preventDefault() { }, stopPropagation() { } });
    const row = (g, i, by) => { const now = ed.shape === i[0], b = h('button', { role: 'menuitem', className: 'pen1', onclick: () => { shut(); if (g && i[0]) { last[g] = i[0]; hold(); bars[g].show(); } i[3](at(by)); } }, h('span', { className: 'ico1', html: i[1] ? svg(i[1]) : '', style: i[4] ? 'color:' + (i[1] === 'Ink' ? i[4] : '') + ';--k:' + i[4] : '' }), h('span', { className: /^h\d$/.test(i[0]) ? 'big' + i[0][1] : '' }, i[2]), i[5] && !matchMedia('(pointer:coarse)').matches ? h('i', { className: 'key1' }, i[5]) : null, now ? h('i', { className: 'key1' }, '✓') : null); b.onpointerdown = e => e.preventDefault(); return b; };
    const back = t('Undo', '실행취소 (Ctrl+Z)', () => ed.undo()); (ed.onpast = () => { back.ariaDisabled = String(!ed.past.length); })();
    let outs = 0;   // 밖에 나온 + 메뉴의 단추 수
    const group = g => {
      const [tip, list] = groups[g], left = () => g === 'put' ? list.filter((_, i) => !i || i > outs) : list, now = () => left().find(i => i[0] && i[0] === last[g]) || list[0], rows = () => [...left().map(i => row(g, i, main)), ...(g === 'put' ? Object.keys(groups).filter(isIn).flatMap(k => ['-', ...groups[k][1].map(i => row(k, i, main))]) : [])], main = t('More', '', () => now()[3](at(main))), arrow = t('Down', tip, () => menu(at(main), rows(), 1), 'arr1');
      if (g === 'put') { arrow.innerHTML = svg('AddBold', 14); arrow.classList.add('plus1'); } else arrow.innerHTML = svg('Down', 11);
      main.oncontextmenu = e => { e.preventDefault(); menu(at(main), rows(), 1); };   // 길게 누르거나 오른쪽을 눌러도 고른다
      const el = h('span', { className: 'g1 g-' + g }, main, arrow); el.show = () => { const i = now(); main.innerHTML = svg(i[1]); main.title = i[2] + (i[5] ? ` (${i[5]})` : ''); main.setAttribute('aria-label', main.title); main.classList.toggle('hl', !!i[4]); if (i[4]) main.style.setProperty('--k', i[4]); }; el.show(); return bars[g] = el;
    };
    const bold = t('Bold', '굵게 (Ctrl+B)', () => need(ed.style('b')));
    const extra = groups.put[1].slice(1).map(i => { const b = t(i[1], i[2] + (i[5] ? ` (${i[5]})` : ''), () => i[3](at(b)), 'in1'); return b; });
    // 단추 줄은 맨 아래에 고정한다(PC의 barBox와 같다). 폰에서는 자판 바로 위에 온다
    const tools = h('div', { className: 'tools', role: 'toolbar', ariaLabel: '서식' }, back, group('head'), bold, group('mark'), group('ink'), t('Task', '할일 (체크박스)', () => ed.kind('task', '- [ ] ')), group('list'), t('Table', '표 넣기', table), extra, group('put'), pic, file);
    const fit = () => {
      const w = tools.clientWidth - 8; if (w <= 0) return; let need = 352;   // 가장 좁을 때: 단추 넷 29, 묶음 넷 45, + 묶음 56(style.css). 너비 360인 폰에도 모두 들어간다
      for (const k of ['ink', 'mark', 'list']) { const hide = need > w; bars[k].classList.toggle('in1', hide); if (hide) need -= 45; }
      const u = matchMedia('(pointer:coarse)').matches ? 40 : 34, n = Math.max(0, Math.min(extra.length, Math.floor((w - (9 * u + 4 * 20 + 32)) / u)));   // 편하게 누를 만한 너비로 아홉 개를 놓고 남는 자리
      if (n !== outs) { outs = n; extra.forEach((b, i) => b.classList.toggle('in1', i >= n)); bars.put.classList.toggle('bare', n === extra.length); bars.put.show(); }
    };
    el.append(tools); fit(); new ResizeObserver(fit).observe(tools);
  }
  if (editor && set.spell && Spell.can) el.append((spellView = new SpellView(editor, spellOn)).el);
  paint(); backs();
}
const spellOn = { h, svg, toast, live: () => set.spellLive, skip: () => set.spellSkip, addSkip: w => { set.spellSkip = [...set.spellSkip.filter(x => x !== w), w].slice(-500); keep(); }, dropSkip: w => { set.spellSkip = set.spellSkip.filter(x => x !== w); keep(); } };
// 태그마다 쓴 횟수. 지금 치고 있는 것은 빼고 센다
function usedTags(typed) {
  const r = new Map(), key = new Map(); for (const n of store.notes) for (const t of Md.tags(n.key ? n.plain : seen(n))) { const k = key.get(low(t)) ?? t; key.set(low(t), k); r.set(k, (r.get(k) || 0) + 1); }
  const k = key.get(low(typed)); if (k != null) { if (r.get(k) > 1) r.set(k, r.get(k) - 1); else r.delete(k); } return r;
}
// 고치는 문서의 그림 오른쪽 위에 놓는 "크기" 단추. 글자는 style.css가 그려서 찾기에 걸리지 않는다
function sizer(pic) {
  const b = h('button', { className: 'size1', type: 'button', title: '그림 크기 바꾸기', ariaLabel: '그림 크기 바꾸기', tabIndex: -1, onclick: e => { const now = Md.sizeOf(/^!\[([^\]]*)/.exec(pic.dataset.x)[1]), ed = editor; menu(e, [['작게 (4분의 1)', 25], ['중간 (절반)', 50], ['크게 (4분의 3)', 75], ['원래 크기', 0]].map(([t, n]) => [(n === now ? '✓ ' : '') + t, () => { if (editor === ed) ed.resize(pic, n); }]), 1); } });
  b.onpointerdown = b.onmousedown = e => e.preventDefault(); return b;
}
async function pictures(el) {
  for (const s of el.querySelectorAll('[data-pic]')) { if (s.firstChild?.nodeName === 'IMG' || s.dataset.busy) continue; s.dataset.busy = 1; store.pic(s.dataset.pic).then(u => { if (u) { s.replaceChildren(h('img', { src: u, alt: '' })); if (editor?.root.contains(s) && !s.closest('.table')) s.append(sizer(s)); } else s.textContent = '그림을 찾지 못했어요'; }, () => { s.textContent = '그림을 불러오지 못했어요'; }).finally(() => delete s.dataset.busy); }
}
async function getFile(at) { const b = await work(() => store.blobOf(at), '받는 중'); if (!b) return toast('파일을 찾지 못했어요.'); const u = URL.createObjectURL(new Blob([b])); h('a', { href: u, download: leafOf(at) }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
// 소리 파일은 내려받지 않고 그 자리에서 듣는다. 창을 닫으면 멈춘다
const Sound = /\.(m4a|mp3|wav|ogg|opus|aac|flac)$/i;
async function playFile(at) {
  const b = await work(() => store.blobOf(at), '받는 중'); if (!b) return toast('파일을 찾지 못했어요.'); const x = at.split('.').pop().toLowerCase(), u = URL.createObjectURL(new Blob([b], { type: { m4a: 'audio/mp4', mp3: 'audio/mpeg', opus: 'audio/ogg' }[x] || 'audio/' + x })), say = h('p', {}, leafOf(at)), a = h('audio', { src: u, controls: true, className: 'sound' });
  a.onerror = () => { say.textContent = '여기서는 이 소리를 틀 수 없어요. "파일 받기"를 눌러 다른 앱으로 들어 보세요.'; a.hidden = true; }; const p = box('듣기', h('div', {}, say, a), [['파일 받기', () => { getFile(at); return null; }], ['닫기', null, 1]]); a.play().catch(() => { });
  await p; a.pause(); a.onerror = null; a.removeAttribute('src'); URL.revokeObjectURL(u);
}
async function tap(e) {   // 글 안의 링크, 태그, 그림, 파일
  const a = e.target.closest('a[href]'), t = e.target.closest('[data-tag]'), p = e.target.closest('.pic img'), f = e.target.closest('[data-file]'), d = e.target.closest('[data-doc]');
  if (d) { e.preventDefault(); if (getSelection().isCollapsed) goDoc(d.dataset.x); return; }
  if (a) { if (getSelection().isCollapsed && e.isTrusted) { e.preventDefault(); window.open(a.href, '_blank', 'noopener'); } }
  else if (t && !e.target.closest('[contenteditable=true]')) pick(TagKey + t.dataset.tag);
  else if (p) box('그림', h('img', { className: 'view1', src: p.src, alt: '' }), [['닫기', null]], 1);
  else if (f) { e.preventDefault(); const at = f.dataset.file; if (Sound.test(at)) playFile(at); else getFile(at); }
}

// ---- 스크랩 ----
// 복사해 둔 것이 인터넷 주소 하나일 때만 돌려준다. 다른 글이면 쓰지도 적어 두지도 않는다. 막혀 있거나 거절하면 ''
let clipUsed = '';   // 방금 스크랩한 주소는 다음 스크랩에 또 넣지 않는다
async function clipUrl() {
  try {
    let t; if (CONFIG.app) t = window.copied?.(true) || ''; else {
      if ((await navigator.permissions.query({ name: 'clipboard-read' })).state === 'denied') return '';   // 이것을 모르는 브라우저는 누를 때마다 "붙여넣기" 단추를 띄우므로 읽지 않는다
      t = await navigator.clipboard.readText();
    }
    t = t.trim(); if (t.length > 2000 || !/^https?:\/\/[^\s<>"\\]+$/i.test(t) || t === clipUsed) return ''; const u = new URL(t); return u.hostname.includes('.') && !u.username && !u.password ? t : '';
  } catch { return ''; }
}
// 이미 저장한 링크면 주소 아래에 알린다. 막지는 않고 "저장"이 "그래도 저장"으로 바뀐다. at(): 지금 적힌 주소
function dupNote(at) {
  const el = h('div', { className: 'dup', role: 'status', hidden: true });
  const look = () => {
    const n = set.noDup ? null : store.savedAt(at()), main1 = el.closest('.box')?.querySelector('.acts .main1'); if (main1) main1.textContent = n ? '그래도 저장' : '저장'; el.hidden = !n; if (!n) return el.replaceChildren();
    el.replaceChildren(h('b', {}, '이미 저장한 링크예요'), h('span', {}, leafOf(placeOf(n))), h('small', {}, `${whereOf(catOf(placeOf(n)))} · ${new Date(n.edited).getFullYear()}.${when(n.edited)}`), h('button', { className: 'btn', type: 'button', onclick: () => { el.closest('.box').querySelector('.acts .btn').click(); show(n); } }, '그 문서 열기'));
  };
  setTimeout(look); return { el, look };
}
// 함께 저장할 그림과 파일을 미리 보인다. 그림은 누르면 크게 보고, 파일은 이름과 크기를 보인다. ×로 뺀다. off: 뺀 것의 번호
const sizeOf = n => n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + 'KB' : (n / 1024 / 1024).toFixed(1).replace(/\.0$/, '') + 'MB', isPic = p => /^image\//.test(p.type);
// 큰 파일은 PC용처럼 물어본 뒤에 올린다
const bigOk = async f => f.size <= 100 * 1024 * 1024 || !!await sure('큰 파일이에요', `'${f.name}' 파일은 ${sizeOf(f.size)}예요. 구글드라이브 공간을 그만큼 쓰고, 올리고 받는 데 오래 걸려요. 그래도 붙일까요?`, '붙이기');
const allOk = async (pics, off) => { for (const [i, p] of pics.entries()) if (!off.has(i) && !await bigOk(p)) return false; return true; };
function picsNote(pics, off) {
  const urls = pics.map(p => isPic(p) ? URL.createObjectURL(p) : ''), bad = new Set(), el = h('div', { className: 'shots' });
  const cut = (i, name) => h('button', { className: 'cut1', type: 'button', title: '빼기', ariaLabel: name + ' 빼기', html: svg('Close', 18), onclick: () => { off.add(i); draw(); toast('뺐어요.', '되돌리기', () => { off.delete(i); draw(); }); } });
  const draw = () => {
    const l = pics.map((p, i) => i).filter(i => !off.has(i)), a = l.filter(i => urls[i] && !bad.has(i)), b = l.filter(i => !a.includes(i)); el.classList.toggle('one', a.length === 1); el.hidden = !l.length;
    const n1 = l.filter(i => isPic(pics[i])).length, n2 = l.length - n1;
    el.replaceChildren(h('b', {}, '함께 저장할 ' + [n1 && `그림 ${n1}장`, n2 && `파일 ${n2}개`].filter(Boolean).join(', ')), a.length ? h('div', {}, a.map((i, k) => h('figure', {},
      h('button', { type: 'button', ariaLabel: `그림 ${k + 1} 크게 보기`, onclick: () => box('그림', h('img', { className: 'view1', src: urls[i], alt: '' }), [['닫기', null]], 1) }, h('img', { src: urls[i], alt: '', loading: a.length > 12 ? 'lazy' : 'eager', onerror: () => { bad.add(i); draw(); } })), cut(i, '그림 ' + (k + 1))))) : '',
      ...b.map(i => h('figure', { className: 'file1' }, h('span', { html: svg('Clip', 22) }), h('span', {}, h('b', {}, pics[i].name || '파일'), h('small', {}, sizeOf(pics[i].size))), cut(i, pics[i].name || '파일'))));
  };
  draw(); if (pics.length) { const e = el.querySelector('figure>button') || el; e.tabIndex = 0; e.dataset.first = 1; } return { el, end: () => setTimeout(() => urls.forEach(u => u && URL.revokeObjectURL(u)), 1000) };
}
async function scrapBox(x) {
  if (x.archive) return archiveBox(x);
  // up: 이미 올린 것. 끊겼다가 다시 저장할 때 두 번 올리지 않는다
  let { title = '', text = '', url = '', pics = [] } = x; const off = x.off || new Set(), up = x.up || new Map(), shows = picsNote(pics, off); const whole = t => t.replace(/\ufffd/g, ''); title = whole(title); text = whole(Md.norm(text)).trim();   // 글자 중간에서 잘린 설명을 주는 사이트가 있다
  if (!url) { const m = /https?:\/\/[^\s<>"]+/.exec(text); if (m) { url = m[0]; text = text.replace(url, '').trim(); } }   // 안드로이드는 주소를 글 속에 넣어 보내기도 한다
  if (!title && url && text && !text.includes('\n') && text.length < 120) { title = text; text = ''; } if (title && text === title) text = '';
  if (!title && !url && !text) title = (pics.find(p => !isPic(p))?.name || '').replace(/\.[^.]+$/, '').slice(0, 200);   // PDF 같은 파일만 받았으면 그 이름을 제목으로
  const f = { title: h('input', { value: title, maxLength: 200 }), url: h('input', { value: url, type: 'url', inputMode: 'url', placeholder: 'https://' }), text: h('textarea', { value: text }), cat: catPick(scrapTo('스크랩'), x.newCat), tags: h('input', { value: x.tags || '', placeholder: '띄어쓰기로 여러 개', autocapitalize: 'off' }) };
  const count = new Map(); for (const n of store.notes) for (const t of tagsOf(n)) count.set(t, (count.get(t) || 0) + 1);
  const chips = h('div', { className: 'chips' }, [...count].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => h('button', { type: 'button', className: 'pill', onclick: () => { const l = f.tags.value.split(/[\s,#]+/).filter(Boolean); f.tags.value = (l.includes(t) ? l.filter(k => k !== t) : [...l, t]).join(' '); } }, '#' + t)));
  const lab = (t, e) => h('label', {}, t, e), dup = dupNote(() => f.url.value.trim());
  let info = null, infoUrl = ''; const look = h('div', { className: 'v', style: 'pointer-events:none' }), hint = h('p', { className: 'tip' });
  const card = (i, u) => { info = i; infoUrl = u; look.innerHTML = Md.render(Store.link(i.Title, u), 1, k => k === Store.link('x', u).slice(4, -1) ? i : null); look.hidden = false; };
  look.hidden = true; if (x.card && title) card({ Title: title, Text: whole(x.card.text || ''), Image: x.card.pic }, url);
  // 폰 앱은 주소만 있어도 제목과 그림을 바로 찾는다. 웹은 다른 사이트를 읽을 수 없어 PC용이나 확장앱이 찾는다
  const seeks = !!window.lookUp && !set.noPreview, good = u => /^https?:\/\/\S+$/i.test(u) && URL.canParse(u), hunts = new Map(), said = h('span', { role: 'status' }); let auto = '', later = 0;
  const hunt = u => { if (!hunts.has(u)) { const k = { p: null, end: false }; k.p = window.lookUp(u).then(i => { k.end = true; if (!i?.Title) { hunts.delete(u); return null; } return { Title: i.Title, Text: i.Text, Image: i.Image }; }); hunts.set(u, k); } return hunts.get(u).p; };
  const tell = missed => {
    const u = f.url.value.trim(), k = hunts.get(u); hint.hidden = !!f.title.value.trim() || !u && pics.length > 0;
    said.textContent = !seeks ? (CONFIG.app ? '옵션에서 링크 미리보기를 꺼 두어서 제목을 찾지 않아요. 비워 두면 사이트 이름으로 저장돼요. ' : '주소만 넣으면 우선 사이트 이름으로 저장되고, 켜져 있는 PC용 싱크메모가 제목을 찾으면 바뀌어요. 크롬 확장앱을 쓰면 제목과 그림이 바로 들어와요. ')
      : missed ? '제목을 찾지 못했어요. 직접 적어 주세요. 비워 두면 사이트 이름으로 저장돼요. ' : k && !k.end ? '제목을 찾는 중이에요… 기다리지 않고 저장해도 찾으면 넣어 드려요. ' : '주소만 넣으면 제목과 그림을 바로 찾아 넣어요. ';
  };
  const find = async () => {
    clearTimeout(later); const u = f.url.value.trim(); if (!seeks || f.title.value.trim() || !good(u)) return;
    const p = hunt(u); tell(); const i = await p; if (!f.url.isConnected || f.url.value.trim() !== u) return; if (!i || f.title.value.trim()) return tell(!i); card(i, u); f.title.value = auto = i.Title; tell();
  };
  hint.append(said, h('button', { type: 'button', onclick: howTo }, '스크랩하는 방법')); f.title.addEventListener('input', () => tell()); tell();
  f.url.addEventListener('input', () => {   // 주소를 바꾸면 앞 주소에서 찾은 제목과 카드는 지우고 다시 찾는다
    if (auto && f.url.value.trim() !== infoUrl) { if (f.title.value === auto) f.title.value = ''; auto = ''; info = null; infoUrl = ''; look.hidden = true; }
    tell(); dup.look(); clearTimeout(later); later = setTimeout(find, 600);
  });
  f.url.addEventListener('change', find); if (x.clip && !url) clipUrl().then(u => { if (u && f.url.isConnected && !f.url.value.trim()) { f.url.value = u; tell(); dup.look(); find(); } });
  // 그림만 받았으면 주소 칸은 접어 두고 그림을 크게 보인다
  const where = lab('주소', f.url), more = h('button', { className: 'pill', type: 'button', onclick: () => { more.hidden = true; where.hidden = false; f.url.focus(); } }, '+ 주소 넣기'); where.hidden = pics.length > 0 && !url; more.hidden = !where.hidden; f.text.classList.toggle('low', pics.length > 0 && !text);
  // 폰 앱은 여기서 아카이브로 바꿀 수 있다. 웹은 다른 사이트를 읽을 수 없어 크롬 확장앱이 한다
  const ways = window.readPage && !pics.length ? h('div', { className: 'ways' }, h('button', { className: 'pill on', type: 'button', ariaPressed: 'true' }, '스크랩'), h('button', { className: 'pill', type: 'button', ariaPressed: 'false', onclick: e => {
    const u = f.url.value.trim(); if (!/^https?:\/\/\S+$/i.test(u) || !URL.canParse(u)) { toast('아카이브할 주소를 먼저 넣어 주세요.'); return f.url.focus(); } e.currentTarget.closest('.box').done({ whole: u });
  } }, '아카이브 (본문 통째로)')) : null;
  const md = await box('스크랩', h('div', { className: 'long1' }, ways, shows.el, look, where, more, dup.el, lab('제목', f.title), hint, lab('내용', f.text), f.cat.el, lab('태그', f.tags), chips),
    [['취소', null], ['저장', async () => {
      const u = f.url.value.trim(), t = f.title.value.trim().replace(/\s+/g, ' '), b = f.text.value.trim(); if (!u && !t && !b && off.size === pics.length) { toast('저장할 내용이 없어요.'); return; }
      if (u && !/^https?:\/\/\S+$/i.test(u)) { toast('주소는 https:// 로 시작해야 해요.'); return; } if (u && !URL.canParse(u)) { toast('주소가 잘못된 것 같아요. 다시 확인해 주세요.'); return; }
      const c = f.cat.get(); if (!c || !await allOk(pics, off)) return;
      const known = u && store.cards.get(Store.link('x', u).slice(4, -1)) || store.cards.get(u), T = t || (known && !/^https?:/i.test(known.Title) ? known.Title : ''), safeT = Md.write([{ kind: 'head', pre: '# ', segs: [{ t: T || (u ? new URL(u).hostname : b.split('\n')[0].slice(0, 40)) || '스크랩' }] }]);
      const tags = f.tags.value.split(/[\s,#]+/).map(k => k.replace(/[^\p{L}\p{M}\p{N}_/-]/gu, '')).filter(k => /\p{L}/u.test(k)).map(k => '#' + k).join(' ');
      const quote = b.split('\n').map(s => s.trim() ? Md.write([{ kind: 'quote', pre: '> ', segs: [{ t: s.trim() }] }]) : '>').join('\n');
      return { head: safeT, quote: b ? quote : '', link: u ? Store.link(T, u) : '', url: u, bare: !T, tags, ...c };
    }, 1]]);
  clearTimeout(later); shows.end(); if (!md) return; if (md.whole) return archivePage(md.whole, { ...x, title: f.title.value, url: md.whole, text: f.text.value, tags: f.tags.value, clip: false, off, up });
  if (!await catMake(md.fresh)) return scrapBox({ ...x, title: f.title.value, url: f.url.value, text: f.text.value, tags: f.tags.value, newCat: md.fresh, clip: false, off, up });
  clipUsed = md.url; set.scrapCat = md.cat; keep(); let shots = [];
  if (pics.length) { shots = await work(async () => { const r = []; for (const [i, p] of pics.entries()) if (!off.has(i)) { if (!up.has(i)) { if (pics.length > 1) toast(`파일을 올리는 중이에요 (${i + 1}/${pics.length}). 창을 닫지 마세요.`); up.set(i, await store.attach(p)); } r.push(Md.fixLinks(up.get(i), md.cat)); } return r; }, '파일을 올리는 중'); if (!shots) return scrapBox({ ...x, title: f.title.value, url: f.url.value, text: f.text.value, tags: f.tags.value, clip: false, off, up }); }
  if (info && md.url === infoUrl) await work(() => store.saveCard(Store.link('x', infoUrl).slice(4, -1), info));
  const n = store.create(md.cat, [md.head, md.quote, ...shots, md.link, md.tags].filter(Boolean).join('\n\n')); sel = sel[0] === '?' ? '*' : sel; picks = []; query = ''; day = null;
  const ok = await work(async () => { await store.save(n); return true; }, '저장하는 중'); draw(); if (!ok) return; toast('스크랩을 저장했어요.', '열기', () => show(n));
  // 제목을 찾기 전에 저장했으면, 찾았을 때 사이트 이름 대신 넣는다
  if (md.url && md.bare && seeks) { const mine = store, i = await hunt(md.url); if (!i || store !== mine || n.dead) return; await work(() => store.saveCard(Store.link('x', md.url).slice(4, -1), i)); store.nameScraps(); draw(); }
}
// 폰 앱: 주소의 페이지를 열어 본문과 그림을 담은 뒤 아카이브 창으로. 안 되거나 그만두면 쓰던 스크랩 창(x)으로 돌아간다
async function archivePage(url, x) {
  let stop = false; const say = h('p', { role: 'status' }, '페이지를 여는 중이에요…'), wait = box('아카이브', say, [['취소', null]]).then(() => { stop = true; return null; });
  const r = await Promise.race([window.readPage(url, t => { say.textContent = t; }, () => stop).catch(e => ({ bad: e.message })), wait]); if (!stop) say.closest('.box').done(null);
  if (!r || r.bad) { if (r) toast(r.bad); return scrapBox(x); } archiveBox({ url, title: r.title || x.title, tags: x.tags, pics: r.pics, archive: r.archive });
}
// 크롬 확장앱이 페이지를 통째로 담아 보낸 것: archive { at, parts: [마크다운], missed }. 본문의 pic:번호 자리에 올린 그림의 경로를 넣는다. 긴 글은 parts대로 문서를 나눈다.
async function archiveBox(x) {
  const { url = '', pics = [], archive: a } = x, parts = (Array.isArray(a.parts) ? a.parts : []).map(p => Md.norm(String(p)).trim()).filter(Boolean); if (!parts.length) return toast('이 페이지에서 담을 글을 찾지 못했어요.');
  const f = { title: h('input', { value: x.title || '', maxLength: 200 }), cat: catPick(x.cat ?? scrapTo(), x.newCat), tags: h('input', { value: x.tags || '', placeholder: '띄어쓰기로 여러 개', autocapitalize: 'off' }) }, lab = (t, e) => h('label', {}, t, e), off = x.off || new Set(), shows = picsNote(pics, off), dup = dupNote(() => url);
  const size = parts.join('').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s/g, '').length, miss = +a.missed || 0;
  const md = await box('아카이브', h('div', { className: 'long1' }, dup.el, h('p', {}, `본문 약 ${size.toLocaleString()}자, 그림 ${pics.length}장` + (miss ? ` (${miss}장은 못 가져옴)` : '') + (parts.length > 1 ? `. 글이 길어서 문서 ${parts.length}개로 나눠요.` : '')), shows.el, lab('제목', f.title), f.cat.el, lab('태그', f.tags)),
    [['취소', null], ['저장', async () => { const c = f.cat.get(); return c && await allOk(pics, off) ? { title: f.title.value.trim().replace(/\s+/g, ' ') || (/^https?:/i.test(url) ? new URL(url).hostname : '아카이브'), ...c, tags: f.tags.value.split(/[\s,#]+/).map(k => k.replace(/[^\p{L}\p{M}\p{N}_/-]/gu, '')).filter(k => /\p{L}/u.test(k)).map(k => '#' + k).join(' ') } : undefined; }, 1]]);
  shows.end(); if (!md) return; if (!await catMake(md.fresh)) return scrapBox({ ...x, title: md.title, tags: f.tags.value, newCat: md.fresh, off }); set.scrapCat = md.cat; keep();
  const again = { ...x, title: md.title, cat: md.cat, tags: f.tags.value, newCat: '', off, done: x.done || [] }, two = n => String(n).padStart(2, '0'), d = new Date(a.at), at = isNaN(d) ? new Date() : d;
  // 끊기면 이미 올린 그림은 두고 이어서 올린다
  if (pics.length && !await work(async () => { for (let i = again.done.length; i < pics.length; i++) { if (off.has(i)) { again.done.push(''); continue; } toast(`그림을 올리는 중이에요 (${i + 1}/${pics.length}). 창을 닫지 마세요.`); again.done.push(await store.attach(pics[i])); } return true; }, '그림을 올리는 중')) return scrapBox(again);
  const head = `> 보관한 날: ${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}:${two(at.getMinutes())}` + (/^https?:/i.test(url) ? '\n> 원본: ' + Store.link(md.title, url) : ''), made = [];
  for (const [i, p] of parts.entries()) {
    const body = p.replace(/!\[([^\]]*)\]\(pic:(\d+)\)/g, (_, t, k) => { const m = /\]\((.+)\)$/.exec(again.done[k] || ''); return m ? `![${t || '이미지'}](${m[1]})` : ''; }), name = parts.length > 1 ? `${md.title} (${i + 1}/${parts.length})` : md.title;
    made.push(store.create(md.cat, Md.fixLinks([Md.write([{ kind: 'head', pre: '# ', segs: [{ t: name }] }]), head, body, md.tags].filter(Boolean).join('\n\n'), md.cat)));
  }
  sel = sel[0] === '?' ? '*' : sel; picks = []; query = ''; day = null;
  const ok = await work(async () => { for (const n of made) await store.save(n); return true; }, '저장하는 중'); draw(); if (ok) toast('아카이브를 저장했어요.', '열기', () => show(made[0]));
}
// 확장앱이나 공유 메뉴로 들어온 것(예전에 만들어 둔 즐겨찾기 단추도 이 길로 온다). 주소의 # 뒤는 서버로 가지 않는다.
async function incoming() {
  const hash = location.hash; if (!/^#(scrap\?|shared|sharefail)/.test(hash)) return null; history.replaceState(null, '', location.pathname);
  if (hash === '#sharefail') { toast('공유한 내용을 받지 못했어요.'); return null; }
  if (hash.startsWith('#scrap?')) { const q = new URLSearchParams(hash.slice(7)); return { title: q.get('title') || '', url: q.get('url') || '', text: q.get('text') || '', card: q.has('desc') ? { text: q.get('desc').slice(0, 201), pic: /^[A-Za-z0-9+/=]{1,400000}$/.test(q.get('pic')) ? q.get('pic') : null } : null }; }
  const c = await caches.open('thync-share'), r = await c.match('./shared'); if (!r) return null; const x = await r.json(), pics = [];
  for (let i = 0; i < x.pics; i++) { const p = await c.match('./shared-' + i); if (p) pics.push(new File([await p.blob()], decodeURIComponent(p.headers.get('X-Name') || '그림'), { type: p.headers.get('Content-Type') })); }
  for (const k of await c.keys()) await c.delete(k); return { ...x, pics };
}
// 다른 기기용을 받는 곳. 비어 있으면 "준비하고 있어요"로 보인다. 웹스토어와 플레이스토어의 주소가 나오면 여기에 넣는다(PC용은 src/Guide.cs). pc는 누르면 늘 최신 설치 파일이 바로 받아지는 주소다(공개 저장소의 docs/ThyncMemo.exe, tools/publish.sh가 새 버전마다 바꿈)
const Get = { pc: 'https://memo.officeapplab.com/ThyncMemo.exe', web: 'https://memo.officeapplab.com/app/', chrome: '', phone: '', guide: 'https://kangcta.github.io/guide.html' };   // guide: 옵션 창의 사용 설명서. 주소가 바뀌면 src/Guide.cs의 Book도 함께
const getBtn = (url, t, soon) => url ? h('a', { className: 'btn get', href: url, target: '_blank', rel: 'noopener' }, t) : h('span', { className: 'soon' }, soon);
const steps = (t, ...l) => [h('h3', {}, t), h('ol', {}, ...l.map(x => h('li', {}, ...[].concat(x))))], B = t => h('b', {}, t);
function howTo() {
  const close = [['닫기', null, 1]];
  if (CONFIG.app) return box('스크랩하는 방법', h('div', { className: 'how' },
    steps('보던 화면에서 바로', ['크롬이나 네이버, 유튜브에서 저장하고 싶은 것을 볼 때 ', B('공유'), '를 누르세요.'], ['나오는 앱 가운데 ', B('싱크메모'), '를 고르세요. 안 보이면 "더보기"를 눌러 찾으세요.'], ['제목과 링크만 남기려면 ', B('스크랩'), ', 본문과 그림까지 통째로 남기려면 ', B('아카이브'), '를 고르고 저장을 누르세요.']),
    h('p', {}, '사진, PDF 같은 파일도 똑같이 "공유"로 보낼 수 있어요.'),
    steps('주소를 복사해서', ['저장하고 싶은 페이지의 주소를 복사하세요.'], ['싱크메모에서 ', B('스크랩'), '이나 ', B('새 문서'), '를 누르세요. 복사한 주소가 저절로 들어가요.'])), close);
  const pc = [...steps('PC에서: 크롬 확장앱으로', ['크롬에 ', B('싱크메모 확장앱'), '을 추가하세요. 처음 한 번만 하면 돼요.', h('br'), getBtn(Get.chrome, '크롬 확장앱 받기', '크롬 웹스토어에 올릴 준비를 하고 있어요. 나오면 여기에 받는 단추가 생겨요.')], ['저장하고 싶은 글을 드래그하거나 그림, 링크, 빈 곳에서 ', B('마우스 오른쪽 단추'), '를 누르고 싱크메모를 고르세요.'], ['고른 것만 남기려면 ', B('스크랩'), ', 본문과 그림까지 통째로 남기려면 ', B('아카이브'), '를 누르세요. 창이 뜨면 저장을 누르세요.']),
    h('p', {}, '오른쪽 단추가 안 되는 사이트에서는 주소창 옆의 퍼즐 모양을 누르고 싱크메모를 고르세요.'),
    ...steps('PC에서: 주소를 복사해서', ['저장하고 싶은 페이지의 주소를 복사하세요.'], ['싱크메모 왼쪽의 ', B('스크랩'), '(사슬 모양)을 누르세요. 주소가 저절로 들어가요. 크롬이 처음에 허락을 물으면 "허용"을 누르세요.'])];
  const phone = steps('안드로이드 폰에서', Get.phone ? [getBtn(Get.phone, '모바일 앱 받기')] : ['크롬에서 이 화면을 열고 점 세 개 메뉴의 ', B('홈 화면에 추가'), '를 눌러 설치하세요.'], ['저장하고 싶은 페이지에서 ', B('공유'), '를 누르고 싱크메모를 고르세요.']);
  box('스크랩하는 방법', h('div', { className: 'how' }, matchMedia('(hover:none)').matches ? [...phone, ...pc] : [...pc, ...phone]), close);
}
// PC용, 웹, 모바일 앱이 서로를 소개한다. 지금 쓰고 있는 것은 뺀다. PC용의 같은 글은 src/Guide.cs
// 웹이나 폰에서 처음 시작한 사람에게 넣어 주는 안내 문서. PC용은 src/Guide.cs의 Devices(제목이 같아야 나중에 PC용을 설치해도 겹치지 않는다)
// 한 번 만들어진 문서는 고쳐 줄 수 없으므로 새 버전이 나와도 그대로인 주소만 적는다. 웹과 폰에서 글이 같아야 한다(둘이 같은 때 시작하면 하나로 합친다)
const firstNote = () => [
  '# PC, 웹, 휴대폰에서 싱크메모 쓰기', '',
  '싱크메모는 PC, 웹, 휴대폰에서 함께 쓸 수 있어요. **같은 구글 아이디**로 로그인하면 한 곳에서 적은 메모가 다른 곳에도 그대로 보여요.', '',
  '## 먼저 해 보기', '',
  '- **새 문서**: 더하기(+)를 누르고 적으면 돼요. 첫 줄이 제목이 되고, 적은 글은 저절로 저장돼요.',
  '- **알람**: 문서의 종 모양을 누르고 시간을 정하면 그때 알려 줘요.',
  '- **스크랩**: 사슬 모양을 누르고 인터넷 주소를 넣으면 링크가 메모로 저장돼요.', '',
  '- [ ] 이 네모를 눌러 보세요', '',
  '## 다른 기기에서도 쓰기', '',
  `- **PC (윈도우)**: 메모를 바탕화면에 쪽지처럼 붙여 둬요. [PC 버전 내려받기](${Get.pc})`,
  '- PC에 설치한 뒤 전체보기 왼쪽 맨 위의 사람 아이콘에서 같은 아이디로 로그인하면 이 메모들이 그대로 나와요.',
  `- **웹**: 설치하지 않고 어느 컴퓨터에서나 열어요. [웹 버전 열기](${Get.web})`,
  Get.phone ? `- **휴대폰 (안드로이드)**: [휴대폰 앱 받기](${Get.phone})` : `- **휴대폰 (안드로이드)**: 준비 중이에요. 나오면 [여기](${Get.guide}#phone)에서 받을 수 있어요.`,
  '- 휴대폰 앱에서는 말한 것을 글로 적어 주는 **음성 메모**와, 보던 글을 "공유"로 저장하는 것도 돼요.', '',
  '## 더 알아보기', '',
  `그림으로 보는 설명은 [사용 설명서](${Get.guide})에 있어요.`, '',
  '다 읽었으면 이 메모는 지워도 돼요. 다시 생기지 않아요.', ''].join('\n');
const Others = CONFIG.app ? 'PC와 웹에서도 쓰기' : 'PC와 모바일에서도 쓰기';
function others() {
  const one = (t, say, ...more) => h('section', {}, h('h3', {}, t), h('p', {}, say), ...more);
  box(Others, h('div', { className: 'how' }, h('p', {}, B('같은 구글 아이디'), '로 로그인하면 PC, 웹, 모바일이 메모를 함께 써요. 한 곳에서 적으면 다른 곳에서도 그대로 이어서 볼 수 있어요.'),
    one('PC용 (윈도우)', '메모를 쪽지처럼 바탕화면에 붙여 두고 봐요. 일하는 동안 늘 눈에 보이고, 알람도 화면 가운데 창으로 알려 줘요.', getBtn(Get.pc, 'PC용 받기'), CONFIG.app || matchMedia('(hover:none)').matches ? h('p', {}, '설치는 PC에서 해요. PC의 인터넷 주소창에 ', B('memo.officeapplab.com/pc'), '를 적으면 설치 파일이 바로 받아져요.') : h('p', {}, '누르면 설치 파일(ThyncMemo.exe)이 바로 받아져요. 두 번 눌러 설치한 뒤 전체보기 왼쪽 맨 위의 사람 아이콘을 누르고 같은 구글 아이디로 로그인하면 이어져요.')),
    CONFIG.app ? one('웹', '설치하지 않고 어느 컴퓨터에서나 인터넷 창으로 열어요. PC의 메모를 그대로 보고 고치고, 크롬에서 보던 글을 스크랩하거나 본문과 그림까지 통째로 아카이브할 수 있어요.', getBtn(Get.web, '웹에서 열기'), h('p', {}, '컴퓨터에서는 ', B('memo.officeapplab.com/app'), '을 여세요.'))
      : one('모바일 앱 (안드로이드)', '밖에서도 PC의 메모를 그대로 보고 고쳐요. 인터넷이나 유튜브를 보다가 "공유"만 누르면 스크랩하고, 본문과 그림까지 통째로 아카이브할 수도 있어요. 앱을 닫아 두어도 알람이 울려요.', h('p', {}, B('음성 메모'), '도 돼요. 말하면 글로 적어 주고 녹음도 함께 남아서, 나중에 PC와 웹에서도 읽고 들을 수 있어요.'), getBtn(Get.phone, '모바일 앱 받기', '플레이스토어에 올릴 준비를 하고 있어요.'))), [['닫기', null, 1]]);
}

// ---- 의견 보내기 ----
// 쓰는 사람의 메일을 열어 줄 뿐, 스스로 보내는 것은 없다. 저절로 적는 것은 창에 그대로 보여 주는 한 줄뿐이다(메모, 아이디는 넣지 않는다). PC용의 같은 창은 src/Feedback.cs
// 받을 주소는 config.js의 mail. 비어 있으면 단추가 보이지 않는다
function aboutMe(u = navigator.userAgent) {
  const pick = l => { for (const [t, r] of l) { const m = u.match(r); if (m) return t + (m[1] ? ' ' + m[1] : ''); } return ''; };
  const os = pick([['안드로이드', /Android (\d+)/], ['안드로이드', /Android/], ['아이폰', /iPhone/], ['아이패드', /iPad/], ['윈도우', /Windows/], ['크롬북', /CrOS/], ['맥', /Mac OS X/], ['리눅스', /Linux/]]);
  if (CONFIG.app) return `싱크메모 ${CONFIG.app} (안드로이드 앱), ${os}`;
  return ['싱크메모 웹', pick([['웨일', /Whale\/(\d+)/], ['엣지', /Edg\w*\/(\d+)/], ['삼성 인터넷', /SamsungBrowser\/(\d+)/], ['파이어폭스', /(?:Firefox|FxiOS)\/(\d+)/], ['크롬', /(?:Chrome|CriOS)\/(\d+)/], ['사파리', /Version\/(\d+).*Safari/]]), os].filter(Boolean).join(', ');
}
function feedback() {
  const me = aboutMe(), q = encodeURIComponent, su = q('[싱크메모] 의견 보내기'), body = q('불편한 점이나 바라는 점을 여기에 적어 주세요.\r\n\r\n\r\n\r\n--\r\n' + me), hand = CONFIG.app || matchMedia('(hover:none)').matches;
  const to = (t, url, cls) => h('a', { className: 'btn' + cls, href: url, ...(url.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {}) }, t), mail = `mailto:${CONFIG.mail}?subject=${su}&body=${body}`;
  box('의견 보내기', h('div', { className: 'how' }, h('p', {}, '오류나 불편한 점, 있으면 좋겠다 싶은 기능을 알려 주세요. 단추를 누르면 메일 쓰는 화면이 열려요.'),
    h('p', {}, '받는 곳: ', h('b', { className: 'addr' }, CONFIG.mail), h('br'), '함께 적히는 것: ', B(me)),
    h('p', { className: 'tip' }, '메모 내용은 들어가지 않아요. 화면 사진을 붙일 때는 이름이나 전화번호 같은 개인정보를 가려 주세요. 메일이라서 보내는 분의 메일 주소는 받는 사람에게 보여요.'),
    h('div', { className: 'chips' }, hand ? to('메일로 보내기', mail, ' get') : [to('지메일로 보내기', `https://mail.google.com/mail/?view=cm&fs=1&to=${CONFIG.mail}&su=${su}&body=${body}`, ' get'), to('다른 메일 프로그램', mail, '')],
      h('button', { className: 'btn', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(CONFIG.mail); toast('메일 주소를 복사했어요.'); } catch { getSelection().selectAllChildren(document.querySelector('.addr')); toast('복사하지 못했어요. 위의 메일 주소를 길게 눌러 복사해 주세요.'); } } }, '주소 복사'))), [['닫기', null, 1]]);
}

// ---- 옵션 ----
function options() {
  // not: 저장하는 값과 문구의 뜻이 반대인 것(quiet, noPreview). PC용의 문구와 같다
  const c = (k, t, go, not) => h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: set[k] !== !!not, onchange: e => { set[k] = e.target.checked !== !!not; keep(); go(); } }), t);
  const spells = !Spell.can ? null : h('div', { className: 'spell3' }), drawSpell = () => { if (!spells) return; const own = (k, t, go) => h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: set[k], onchange: e => go(e.target) }), t);
    spells.replaceChildren(own('spell', '맞춤법 검사', async i => {
      if (!i.checked) { set.spell = set.spellLive = false; hold(); if (open) pane(); drawSpell(); if (await Spell.have() && await sure('내려받은 자료도 지울까요?', '지우면 저장 공간 약 100MB가 비어요. 다시 켤 때 또 내려받아야 해요.', '지우기')) await Spell.drop(); return; }
      if (await Spell.have()) { set.spell = true; hold(); if (open) pane(); return drawSpell(); } spellGet(spells, () => { if (open) pane(); drawSpell(); });
    }), ...set.spell ? [own('spellLive', '글을 쓰는 동안에도 검사하기', i => { set.spellLive = i.checked; hold(); if (open) pane(); })] : [], h('p', {}, set.spell ? '문서 오른쪽 아래의 단추를 누르면 고칠 곳을 보여 줘요. 글은 이 컴퓨터 안에서만 검사하고 밖으로 보내지 않아요. 이 설정은 이 PC에만 저장돼요.' : '맞춤법 검사 자료(약 100MB)를 이 PC에 내려받습니다. 글은 밖으로 보내지 않고 이 PC 안에서만 검사해요.')); }; drawSpell();
  const who = h('div', { className: 'me1' }, h('span', { html: svg('PersonOn', 26) }), h('div', {}, h('b', {}, demo ? '연습용' : set.email), h('small', {}, line())), h('button', { className: 'btn', type: 'button', onclick: e => { e.currentTarget.closest('.veil').remove(); demo ? hello() : signOut(); } }, demo ? '연습 끝내기' : '로그아웃'));
  // 끄면 메뉴, 목록, 위젯에서 빠지고 알람도 쉰다. 기록은 건드리지 않는다
  const use = (k, t, icon, col) => h('div', { className: 'use1', role: 'radiogroup', ariaLabel: t }, h('b', {}, h('span', { html: svg(icon), style: 'color:' + col }), t), h('span', { className: 'pick2' }, [[false, '사용함'], [true, '사용 안 함']].map(([v, w]) => h('label', { className: 'check' }, h('input', { type: 'radio', name: k, checked: set[k] === v, onchange: () => {
    set[k] = v; keep(); if (v && k === 'noTasks' && open && store.unused(open)) close(false); if (v && k === 'noHabits') habits.who = null; store.changed(); if (!v && k === 'noTasks') tasks?.tick(); } }), w))));
  const go = (t, f) => h('button', { className: 'btn', type: 'button', onclick: () => f() }, t)   /* 옵션은 그대로 두고 그 위에 연다. 닫으면 보던 자리로 돌아온다(사용자가 알려 줌) */, part = (t, ...l) => h('section', {}, h('h3', {}, t), l), rows = (...l) => h('div', { className: 'chips' }, l);
  const useSay = h('p', {}, "'사용 안 함'을 고르면 메뉴에서 안 보이고 알람도 쉬어요. 기록은 그대로 남아서, 다시 '사용함'으로 바꾸면 이어서 쓸 수 있어요."), useT = use('noTasks', 'Google Tasks', 'Task', 'var(--sat)'), useH = use('noHabits', '루틴', 'Habit', 'var(--teal)');
  let logo = maker(set.dark ? '-dark' : '');
  const black = c('dark', '블랙모드', () => { theme(); document.querySelector('.sun').innerHTML = svg(set.dark ? 'MoonOn' : 'SunOn'); const l = maker(set.dark ? '-dark' : ''); logo.replaceWith(l); logo = l; }), raw = c('raw', '마크다운 문법으로 편집하기 (저장은 항상 .md로 됩니다.)', () => { if (open) pane(); });
  const quiet = c('quiet', '알람이 울릴 때 소리 내기', () => { if (set.quiet) hush(); }, true), card1 = c('noPreview', '링크를 붙이면 미리보기 카드로 보이기', () => { draw(); if (open) pane(); }, true), dup = c('noDup', '스크랩할 때 이미 저장한 링크면 알려 주기', () => { }, true), same = h('p', {}, '설정은 구글드라이브에 저장돼서 다른 기기에서도 같아요.');
  const help = rows(getBtn(Get.guide, '사용 설명서'), go('스크랩하는 방법', howTo), go(Others, others), CONFIG.mail ? go('의견 보내기', feedback) : null), oldRow = store && !store.neu ? go('저장 폴더의 옛 이름 바꾸기', () => oldNames(() => oldRow.remove())) : null, docs = rows(go('문서 불러오기', importPick), go('백업 파일 만들기', () => backup.save()), go('백업에서 되살리기', () => backup.pick()), go('마스터 비밀번호', masterBox), oldRow, CONFIG.app && window.voiceKeys ? go('음성 메모 바로가기', () => window.voiceKeys()) : null);
  const ver = CONFIG.app ? h('p', { style: 'font-size:13.5px;margin:16px 0 0' }, '안드로이드 시험판 ' + CONFIG.app) : '', law = h('button', { className: 'lawful', type: 'button', onclick: notices }, '오픈소스 저작권 안내');
  // 폰에서는 모두 한 줄로 이어서, 넓은 화면에서는 왼쪽에서 묶음을 고르면 오른쪽에 그것만(사용자가 그림으로 승인). 묶음의 이름과 차례는 PC용 OptionsWindow와 같다
  const pages = [
    ['기본', () => [who, part('사용할 기능', useT, useH, useSay), part('화면', black, same)]],
    ['편집', () => [part('문서 편집 방식', raw, spells)]],
    ['알람과 링크', () => [part('알람', quiet), part('링크', card1, dup)]],
    ['문서와 백업', () => [part('문서와 백업', docs)]],
    ['도움말', () => [part('도움말', help), ver, law, logo]]];
  const two = matchMedia('(min-width:600px)'), view = h('div', { className: 'optView' }), names = h('nav', { className: 'optNames', ariaLabel: '설정 묶음' }, pages.map(([t], n) => h('button', { type: 'button', onclick: () => turn(n) }, t))); let now = 0;
  const turn = n => { now = n; view.replaceChildren(...two.matches ? pages[n][1]() : [who, part('사용할 기능', useT, useH, useSay), part('화면과 편집', black, raw, spells), part('알람과 링크', quiet, card1, dup, same), part('도움말', help), part('문서와 백업', docs), ver, law, logo]); view.scrollTop = 0; [...names.children].forEach((b, i) => { b.classList.toggle('on', i === n); b.ariaCurrent = i === n ? 'page' : null; }); };
  const fold = () => turn(now); two.addEventListener('change', fold); turn(0);   // 폴드를 접거나 펴도 열어 둔 채로 모양이 바뀐다
  box('옵션', h('div', { className: 'optTwo' }, names, view), [['닫기', null, 1]], 'opts').then(() => two.removeEventListener('change', fold));
}
// 맞춤법 자료를 내려받는다. 창을 닫아도 이어서 받고, 끝나면 알린다
let spellBusy = false;
async function spellGet(at, done) {
  const bar = h('progress', { max: 100, value: 0, ariaLabel: '내려받는 중' }), say = h('span', { role: 'status' }, '내려받을 준비를 하는 중이에요.'); let off = false;
  at.replaceChildren(h('b', {}, '맞춤법 검사 자료를 이 PC에 내려받는 중'), bar, h('div', {}, say, h('button', { className: 'btn', type: 'button', onclick: () => { off = true; Spell.stop(); } }, '그만두기'))); if (spellBusy) return; spellBusy = true;
  try { await Spell.get((n, all) => { bar.value = n / all * 100; say.textContent = `${Math.round(n / 1e6)}MB / ${Math.round(all / 1e6)}MB`; }); set.spell = true; hold(); toast('맞춤법 검사를 쓸 수 있어요. 문서 오른쪽 아래의 단추를 눌러 보세요.'); }
  catch (e) { if (!off) { console.warn(e); toast(/quota/i.test(e.message) ? '저장 공간이 모자라 내려받지 못했어요.' : '내려받다가 끊겼어요. 다시 켜면 받던 데부터 이어서 받아요.'); } }
  finally { spellBusy = false; Spell.idle(); done(); }
}
// 저장 폴더에 "포스트잇"처럼 옛 이름으로 남은 파일이 있을 때만 옵션에 나온다. 옛 버전은 새 이름을 모르므로 꼭 사람이 골라야 한다(store.js의 unify)
async function oldNames(done) {
  if (await box('저장 폴더의 옛 이름 바꾸기', h('div', {}, h('p', {}, '싱크메모가 쓰는 파일의 옛 이름(포스트잇, 싱크메모)을 thyncmemo로 바꿔요. 메모와 그림은 바뀌지 않아요.'), h('p', {}, B('먼저 PC와 폰의 싱크메모를 모두 새 버전(PC 5.24, 폰 0.46.0)으로 업데이트해 주세요.'), ' 옛 버전에서는 메모의 색과 알람이 안 보일 수 있어요.')), [['취소', null], ['모두 업데이트했어요. 바꾸기', 1, 1]]) !== 1) return;
  toast('이름을 바꾸는 중이에요.'); try { await store.unify(); done(); toast('바꿨어요. PC의 폴더도 동기화할 때 저절로 바뀌어요.'); } catch (e) { console.warn(e); toast('다 바꾸지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.'); }
}
// 함께 쓰는 글꼴, 그림, 프로그램의 저작권 안내(notices.txt). 넣는 것이 사용 조건이니 빼지 않는다. 새것을 담으면 notices.txt에도 적는다
async function notices() {
  let t = '안내를 불러오지 못했어요. 인터넷을 확인하고 다시 열어 주세요.'; try { const r = await fetch('notices.txt'); if (r.ok) t = await r.text(); } catch { }
  box('오픈소스 저작권 안내', h('pre', { className: 'legal', tabIndex: 0 }, t), [['닫기', null, 1]], true);
}

// ---- 시작 ----
const Later = '로그인하면 스크랩을 이어서 저장할 수 있어요.';
theme();
(async () => {
  if ('serviceWorker' in navigator && !CONFIG.app && !CONFIG.demo && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
  scrap = await incoming().catch(() => null);
  addEventListener('hashchange', async () => { const x = await incoming(); if (!x) return; if (store) scrapBox(x); else { scrap = x; if (CONFIG.clientId && document.querySelector('.hello:not(.first)')) hello(Later); } });
  if (CONFIG.demo) return startDemo();
  if (CONFIG.clientId) Login.load().catch(e => hello(e.message));
  addEventListener('pagehide', () => todoView?.leave());
  if (CONFIG.clientId && Login.token) start(); else hello(scrap && CONFIG.clientId ? Later : '');
})();
}
