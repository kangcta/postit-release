// Google Tasks: 로그인, 구글과 주고받기, 맞추기. 화면은 todo.js, 문서의 글은 todotext.js가 맡는다.
// 구글의 것이 기준이다. 여기서 고친 것은 "보낼 일"(ops)로 바꿔 차례대로 보내고, 구글에서 받은 것으로 문서를 다시 적는다.

// 할일은 메모를 두는 아이디와 다른 아이디를 여럿 쓸 수 있어 로그인을 따로 한다. 안드로이드 앱은 load, ask, token, forget, leave를 폰의 일로 바꿔 끼운다.
const TaskLogin = (() => {
  const scope = 'https://www.googleapis.com/auth/tasks', Key = 'thync-tasks-login'; let keys = {};
  try { keys = JSON.parse(sessionStorage.getItem(Key)) || {}; } catch { }
  const save = () => { try { sessionStorage.setItem(Key, JSON.stringify(keys)); } catch { } }, good = e => keys[e]?.until > Date.now();
  return {
    load: () => Login.load(),
    has: email => !!good(email),   // 묻지 않고 바로 쓸 수 있는지
    async token(email) { if (!good(email)) throw new NeedLogin('할일 로그인이 필요해요'); return keys[email].token; },
    forget(email) { delete keys[email]; save(); },
    leave(email) { this.forget(email); },
    // 누른 직후에 불러야 브라우저가 창을 막지 않는다. 로그인한 아이디의 메일 주소를 돌려준다
    ask: email => new Promise((ok, no) => {
      if (!window.google?.accounts?.oauth2) return no(new Error('구글 로그인 창을 준비하는 중이에요. 잠시 뒤 다시 눌러 주세요.'));
      google.accounts.oauth2.initTokenClient({
        client_id: CONFIG.tasksId, scope: scope + ' openid https://www.googleapis.com/auth/userinfo.email', hint: email || undefined, prompt: email ? '' : 'select_account', include_granted_scopes: false,
        callback: async r => {
          try {
            if (r.error) throw new Error('로그인하지 못했어요. (' + r.error + ')');
            if (!google.accounts.oauth2.hasGrantedAllScopes(r, scope)) throw new Error('Google Tasks 칸에 체크해야 할일을 불러올 수 있어요. 다시 로그인하면서 체크해 주세요.');
            const w = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + r.access_token } }), who = w.ok && (await w.json()).email; if (!who) throw new Error('구글에서 메일 주소를 받지 못했어요. 다시 해 주세요.');
            keys[who] = { token: r.access_token, until: Date.now() + (r.expires_in - 60) * 1000 }; save(); ok(who);
          } catch (e) { no(e); }
        },
        error_callback: e => no(new Error(e.type === 'popup_failed_to_open' ? '브라우저가 로그인 창을 막았어요. 주소창 옆의 팝업 차단을 풀어 주세요.' : '로그인 창이 닫혔어요.'))
      }).requestAccessToken();
    })
  };
})();

class TasksApi {
  api = 'https://tasks.googleapis.com/tasks/v1'; fields = 'nextPageToken,items(id,title,notes,status,due,parent,position,updated,completed,deleted,deadline,webViewLink,assignmentInfo(surfaceType))';
  constructor(email) { this.email = email; }
  async send(path, method = 'GET', body) {
    for (let n = 0; ; n++) {
      const key = await TaskLogin.token(this.email); let r;
      try { r = await fetch(this.api + path, { method, headers: { Authorization: 'Bearer ' + key, ...(body && { 'Content-Type': 'application/json; charset=UTF-8' }) }, body: body && JSON.stringify(body) }); } catch { throw new DriveError(0, '인터넷 연결이 끊겼어요'); }
      if (r.ok) return r.status === 204 ? null : r.json().catch(() => null);
      if (r.status === 401) { TaskLogin.forget(this.email); throw new NeedLogin('할일 로그인이 풀렸어요'); }
      if (n < 3 && (r.status === 429 || r.status >= 500 && method !== 'POST')) { await new Promise(k => setTimeout(k, 500 * 2 ** n + Math.random() * 300)); continue; }
      throw new DriveError(r.status, 'Google Tasks');
    }
  }
  async all(path, q) { const o = []; let next; do { const p = await this.send(path + '?' + new URLSearchParams({ ...q, ...(next && { pageToken: next }) })); o.push(...p?.items || []); next = p?.nextPageToken; } while (next); return o; }
  lists() { return this.all('/users/@me/lists', { maxResults: 100, fields: 'nextPageToken,items(id,title)' }); }
  get(list, q) { return this.all(`/lists/${encodeURIComponent(list)}/tasks`, { maxResults: 100, showAssigned: true, fields: this.fields, ...q }); }
  static last(a, items) { return items.reduce((m, i) => i.updated > m ? i.updated : m, a); }
  // box.since 뒤로 바뀐 것이 있는지. 하루에 물어볼 수 있는 횟수가 정해져 있어, 평소에는 이것만 한 번 묻는다
  async changed(list, since) { const l = await this.get(list, { updatedMin: new Date(Date.parse(since) + 1).toISOString(), showCompleted: true, showHidden: true, showDeleted: true }); return [l.length > 0, TasksApi.last(since, l)]; }
  async todos(list) {
    const [open, ended] = await Promise.all([this.get(list, { showCompleted: false }), this.get(list, { showCompleted: true, showHidden: true, completedMin: new Date(Date.now() - 7 * 864e5).toISOString() })]);
    const now = open.filter(i => i.status !== 'completed' && !i.deleted), ids = new Set(now.map(i => i.id)), top = i => i.parent == null || !ids.has(i.parent), by = (a, b) => (a.position || '') < (b.position || '') ? -1 : (a.position || '') > (b.position || '') ? 1 : 0, seen = new Set(), o = [];
    const add = i => { const t = this.make(i, list); if (!t.title) return; if (i.parent != null && !ids.has(i.parent)) t.parent = null; o.push(t); };
    for (const i of now.filter(top).sort(by)) { add(i); now.filter(k => k.parent === i.id).sort(by).forEach(add); }
    for (const i of ended) if (i.status === 'completed' && !i.deleted && !seen.has(i.id)) { seen.add(i.id); add(i); }
    return [o, TasksApi.last('2000-01-01T00:00:00.000Z', [...open, ...ended])];
  }
  make(i, list) { const d = i.deadline?.date, p = (x, n) => String(x).padStart(n, '0'); return { id: i.id, list, title: TodoText.cleanTitle(i.title), notes: TodoText.cleanNotes(i.notes), due: i.due?.length >= 10 ? i.due.slice(0, 10) : null, dead: d && d.year >= 1900 && d.month && d.day ? `${p(d.year, 4)}-${p(d.month, 2)}-${p(d.day, 2)}` : null, parent: i.parent ?? null, done: i.status === 'completed', doneAt: i.completed ?? null, fixed: !!i.assignmentInfo, link: i.webViewLink || '' }; }
  body(o, none = null) {
    const f = o.set, b = {}, has = k => k in f;
    if (has('title')) b.title = f.title.slice(0, 1024); if (has('notes')) b.notes = f.notes.slice(0, 8192); if (has('due')) b.due = f.due ? f.due + 'T00:00:00.000Z' : null;
    if (has('dead')) { const [year, month, day] = (f.dead || '').split('-').map(Number); b.deadline = f.dead ? { date: { year, month, day } } : none; }
    if (has('done')) { b.status = f.done ? 'completed' : 'needsAction'; if (!f.done) b.completed = null; } return b;
  }
  // 구글에 보내고 할일의 id를 돌려준다. again: 지난번에 보내다가 끊긴 일. known(id): 이미 아는 할일인지
  async run(o, again, known) {
    const at = `/lists/${encodeURIComponent(o.list)}/tasks`, one = at + '/' + encodeURIComponent(o.id), real = id => id && !id.startsWith('new:'), q = new URLSearchParams();
    if (real(o.parent)) q.set('parent', o.parent); if (real(o.prev)) q.set('previous', o.prev); if (o.to) q.set('destinationTasklist', o.to); const where = q.size ? '?' + q : '';
    if (o.kind === 'add') {
      if (again) { const was = (await this.get(o.list, { showCompleted: true, showHidden: true, updatedMin: new Date(Date.parse(o.at) - 3e5).toISOString() })).find(i => !i.deleted && !known(i.id) && TodoText.cleanTitle(i.title) === o.set.title); if (was) return was.id; }   // 구글에는 이미 들어갔을 수 있다
      try { return (await this.send(at + where, 'POST', this.body(o))).id; } catch (e) { if (!where || e.code !== 400 && e.code !== 404) throw e; return (await this.send(at, 'POST', this.body(o))).id; }   // 위 할일이 그사이 없어졌으면 맨 위에 넣는다
    }
    if (o.kind === 'del') await this.send(one, 'DELETE');
    else if (o.kind === 'move') await this.send(one + '/move' + where, 'POST');
    else if ('dead' in o.set && !o.set.dead) { const left = await this.send(one + '?fields=id,deadline', 'PATCH', this.body(o)); if (left?.deadline?.date) await this.send(one + '?fields=id', 'PATCH', this.body(o, {})); }   // 지우는 방법이 설명서에 분명하지 않아, 안 지워졌으면 다른 방법으로 한 번 더 한다
    else await this.send(one + '?fields=id', 'PATCH', this.body(o));
    return o.id;
  }
}

class TaskSync {
  boxes = new Map(); lists = {}; accounts = []; ops = []; docs = new Map(); parts = {}; wait = {}; asked = {}; alias = new Map(); busy = false; over = false;
  rest = () => false;   // 옵션에서 꺼 두었는지. 고쳐 둔 것만 마저 보내고 구글에 더 묻지 않는다
  onchange = () => { }; onsay = () => { };
  // who: 메모를 두는 아이디. 다른 사람이 쓰던 것과 섞이지 않게 따로 간직한다
  constructor(store, who) {
    this.store = store; this.key = 'thync-tasks:' + who; this.mine = `thync-ops:${who}:${crypto.randomUUID()}`;
    try { const s = JSON.parse(localStorage.getItem(this.key)) || {}; this.accounts = s.accounts || []; this.lists = s.lists || {}; this.parts = s.parts || {}; } catch { }
    // 못 보낸 일은 창마다 따로 적고, 닫힌 창이 남긴 것은 이어받는다. 열려 있는 창의 것은 자물쇠로 가린다
    const L = navigator.locks, start = `thync-ops:${who}:`; L?.request(this.mine, () => new Promise(k => { this.free = k; }));
    const take = k => { try { this.ops.push(...JSON.parse(localStorage.getItem(k)) || []); localStorage.removeItem(k); this.keepOps(); } catch { } };
    for (const k of Object.keys(localStorage)) if (k.startsWith(start) && k !== this.mine) L ? L.request(k, { ifAvailable: true }, x => { if (x && !this.over) take(k); }) : take(k);
  }
  keep() { try { localStorage.setItem(this.key, JSON.stringify({ accounts: this.accounts, lists: this.lists, parts: this.parts })); } catch { } }
  keepOps() { try { if (this.ops.length) localStorage.setItem(this.mine, JSON.stringify(this.ops)); else localStorage.removeItem(this.mine); } catch { } }
  stop() { this.over = true; this.free?.(); }
  // 싱크메모에서 로그아웃: 이 브라우저에 남긴 할일 정보를 모두 지운다
  clear() { for (const e of this.accounts) TaskLogin.leave(e); this.ops = []; this.keepOps(); try { localStorage.removeItem(this.key); } catch { } this.stop(); }

  // ---- 아이디와 목록 ----
  async signIn(email) {
    const who = await TaskLogin.ask(email), lists = await new TasksApi(who).lists(); if (!this.accounts.includes(who)) this.accounts.push(who);
    this.lists[who] = lists; this.asked[who] = Date.now(); delete this.wait[who]; this.keep(); this.fresh(who); this.onchange(); this.tick(); return who;
  }
  signOut(email) { TaskLogin.leave(email); this.accounts = this.accounts.filter(e => e !== email); delete this.lists[email]; this.ops = this.ops.filter(o => o.email !== email); for (const k of [...this.boxes.keys()]) if (k.startsWith(email + '\n')) this.boxes.delete(k); this.keep(); this.keepOps(); this.onchange(); }
  same(email) { return this.accounts.find(e => e.toLowerCase() === (email || '').toLowerCase()) || null; }   // PC용이 적은 아이디와 대소문자만 다를 수 있다
  // 저장 폴더의 연결: { email, all, lists } 업무 요청 문서면 order
  link(n) {
    const p = String(this.store.tasks[n.born] ?? '').split('\n'); if (p.length < 2) return null; if (p[0].startsWith('업무지시:')) return { order: true };
    return { email: this.same(p[0]) || p[0], all: p[1] === '*', lists: p[1] === '*' ? [] : p[1].split('\t') };
  }
  static value(l) { return l.email + '\n' + (l.all ? '*' : l.lists.join('\t')); }
  partsOf(l) {
    const all = (this.lists[l.email] || []).filter(x => l.all || l.lists.includes(x.id)), o = [], one = !l.all && l.lists.length === 1;
    for (const x of all) { const t = TodoText.cleanTitle(x.title) || '목록'; let n = t; for (let i = 2; o.some(s => s.label === n); i++) n = t + ' ' + i; o.push({ label: n, list: x.id }); }
    return one ? o.map(s => ({ ...s, label: '' })) : o;
  }
  fileName(l) { const t = (this.lists[l.email] || []).filter(x => l.lists.includes(x.id)).map(x => TodoText.cleanTitle(x.title)), v = l.all ? '모든 목록' : !t.length ? '' : t.length === 1 ? t[0] : `${t[0]} 외 ${t.length - 1}개`; return Md.sanitize(v ? `${TodoText.Title} (${v})` : TodoText.Title); }

  box(email, list) { return this.boxes.get(email + '\n' + list); }
  // 문서의 할일을 내준다. 고칠 수 없으면 why: order, login, wait
  view(n) {
    const l = this.link(n); if (!l || l.order) return { why: 'order' };
    const parts = this.partsOf(l), ready = this.lists[l.email] && parts.every(s => this.box(l.email, s.list)?.todos);
    if (!TaskLogin.has(l.email) && !ready) return { why: 'login', link: l }; if (!ready) return { why: 'wait', link: l };
    return { link: l, parts, todos: new Map(parts.map(s => [s.list, this.box(l.email, s.list).todos])), out: !TaskLogin.has(l.email) };
  }
  // 문서를 읽을 때 쓰는 칸: 지난번에 적은 칸 이름까지 알아본다(그사이 목록의 이름이 바뀌었을 수 있다)
  seen(n, parts) { const o = [...parts]; for (const s of this.parts[n.born] || []) if (!o.some(x => x.label === s.label)) o.push(s); return o; }

  // ---- 고치기: 화면의 것을 먼저 바꾸고 보낼 일을 적는다 ----
  op(email, o) {
    const last = this.ops.at(-1); if (o.kind === 'edit' && last?.kind === 'edit' && last.id === o.id && !last.tried && 'dead' in last.set === 'dead' in o.set) Object.assign(last.set, o.set); else this.ops.push({ email, at: new Date().toISOString(), ...o });
    this.keepOps(); this.touch(email, [o.list, o.to]); this.onchange(); this.tick();
  }
  touch(email, lists) { for (const k of lists) { const b = k && this.box(email, k); if (b) { b.rev++; b.ask = b.full = 0; b.hold = Date.now() + 2500; } } }   // 이어서 누르는 동안 문서를 매번 다시 적지 않는다
  find(email, id) { id = this.alias.get(id) || id; for (const [k, b] of this.boxes) if (k.startsWith(email + '\n')) { const t = b.todos?.find(t => t.id === id); if (t) return t; } return null; }
  // 마감일이 from부터 to 앞까지인 끝낸 할일(달력으로 보기). 평소에는 이레 안에 끝낸 것만 받아 두므로, 본 달의 것만 따로 묻고 10분 동안 간직한다. 받으면 onchange
  past = new Map();
  ended(email, lists, from, to) {
    if (from > new Date()) return []; const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, a = iso(from), b = iso(to);
    return lists.flatMap(list => {
      const k = [email, list, a].join('\n'), had = this.past.get(k); if (had && Date.now() - had.at < 6e5) return had.l.filter(t => !this.find(email, t.id)); const now = { at: Date.now(), l: had?.l || [] }; this.past.set(k, now);
      const api = new TasksApi(email); api.get(list, { showCompleted: true, showHidden: true, dueMin: a + 'T00:00:00.000Z', dueMax: b + 'T00:00:00.000Z' }).then(l => { now.l = l.filter(i => i.status === 'completed' && !i.deleted).map(i => api.make(i, list)).filter(t => t.title && t.due >= a && t.due < b); if (now.l.length && !this.over) this.onchange(); }).catch(() => { now.at = Date.now() - 54e4; });   // 못 받았으면 1분 뒤에 다시
      return now.l.filter(t => !this.find(email, t.id));
    });
  }
  // 알람의 할일: { t, n }. 구글에서 받아 둔 것으로 알 수 없으면 undefined(그러면 문서의 글을 본다), 없어진 할일이면 null
  todoIn(a, home) {
    const id = this.alias.get(a.todo) || a.todo, fit = e => TaskLogin.has(e) || this.ops.some(o => o.email === e), all = [...this.boxes].filter(([k]) => fit(k.split('\n')[0])).flatMap(([k, b]) => (b.todos || []).map(t => [t, k])), hit = all.find(([t]) => t.id === id) || all.find(([t]) => t.title === a.title && !t.done);
    if (hit) { const n = home || this.store.notes.find(n => { const l = n.todo && this.link(n); return l?.email && this.partsOf(l).some(s => l.email + '\n' + s.list === hit[1]); }); return n ? { t: hit[0], n } : null; }
    const v = home && this.link(home) && this.view(home); return v?.todos && !v.out ? null : undefined;
  }
  edit(email, id, set) {
    const t = this.find(email, id), f = {}; if (!t) return;
    if ('title' in set) { const v = TodoText.cleanTitle(set.title); if (v && v !== t.title) f.title = t.title = v; } if ('notes' in set) { const v = TodoText.cleanNotes(set.notes); if (v !== t.notes) f.notes = t.notes = v; }
    if ('due' in set && (set.due || null) !== t.due) f.due = t.due = set.due || null; if ('done' in set && set.done !== t.done) { f.done = t.done = set.done; t.doneAt = set.done ? new Date().toISOString() : null; }
    if (Object.keys(f).length) this.op(email, { kind: 'edit', list: t.list, id: t.id, set: f });
    if ('dead' in set && (set.dead || null) !== t.dead) { t.dead = set.dead || null; this.op(email, { kind: 'edit', list: t.list, id: t.id, set: { dead: t.dead } }); }   // 반복 할일은 구글이 거절하므로 따로 보낸다
  }
  // prev가 없으면 맨 위(또는 위 할일의 첫 하위)에 넣는다
  add(email, list, title, parent = null, prev = null) {
    title = TodoText.cleanTitle(title); const b = this.box(email, list); if (!title || !b?.todos) return null; [parent, prev] = [parent, prev].map(x => this.alias.get(x) || x);
    const t = { id: 'new:' + crypto.randomUUID(), list, title, notes: '', due: null, dead: null, parent, done: false, doneAt: null, fixed: false, link: '' };
    this.place(b.todos, [t], parent, prev); this.op(email, { kind: 'add', list, id: t.id, set: { title }, parent, prev }); return t;
  }
  place(all, some, parent, prev) { let i = prev ? all.findIndex(t => t.id === prev) : parent ? all.findIndex(t => t.id === parent) : -1; i++; if (prev && !parent) while (i < all.length && all[i].parent === prev) i++; all.splice(i, 0, ...some); }
  remove(email, id) {
    const t = this.find(email, id); if (!t || t.fixed) return null; const b = this.box(email, t.list), gone = b.todos.filter(x => x === t || x.parent === t.id);
    b.todos = b.todos.filter(x => !gone.includes(x)); this.op(email, { kind: 'del', list: t.list, id: t.id }); return gone;
  }
  move(email, id, { parent = null, prev = null, to = null }) {
    const t = this.find(email, id); if (!t || t.fixed) return; const from = this.box(email, t.list), dest = to ? this.box(email, to) : from, list = t.list; if (!dest?.todos) return;
    const kids = from.todos.filter(x => x.parent === t.id); from.todos = from.todos.filter(x => x !== t && !kids.includes(x)); t.parent = parent; for (const x of [t, ...kids]) x.list = to || list;
    this.place(dest.todos, [t, ...kids], parent, prev); this.op(email, { kind: 'move', list, id: t.id, parent, prev, to });
    if (to) { let p = null; for (const k of kids) { this.op(email, { kind: 'move', list, id: k.id, parent: t.id, prev: p, to }); p = k.id; } }
  }

  // ---- 차례대로 돌리기 ----
  fresh(email) { for (const [k, b] of this.boxes) if (!email || k.startsWith(email + '\n')) b.ask = b.full = 0; }
  look(n) { this.open = n; const v = n && n.todo && this.link(n); if (v?.email) for (const s of this.partsOf(v)) { const b = this.box(v.email, s.list); if (b && Date.now() - b.at > 10000) b.ask = 0; } this.tick(); }   // 문서를 열면 바로 한 번 묻는다
  dirty() { return this.ops.length > 0; }
  async tick() {
    if (this.over) return; if (this.busy) { this.more = true; return; } this.busy = true;
    try { do { this.more = false; await this.turn(); } while (this.more && !this.over); } catch (e) { console.error(e); } finally { this.busy = false; }
    clearTimeout(this.timer); const h = Math.max(0, ...[...this.boxes.values()].map(b => b.hold || 0)) - Date.now(); if (h > 0 && !this.over) this.timer = setTimeout(() => this.tick(), h + 50);
  }
  async turn() {
    const docs = this.store.notes.filter(n => n.todo && n.id && !n.dead).map(n => [n, this.link(n)]).filter(d => d[1] && !d[1].order), emails = new Set([...docs.map(d => d[1].email), ...this.ops.map(o => o.email)]);
    for (const e of emails) {
      if (!this.accounts.includes(e) || !TaskLogin.has(e) || this.wait[e]?.until > Date.now()) continue; const was = !!this.wait[e];
      try { await this.sendAll(e); if (!this.rest()) await this.fetchAll(e, docs.filter(d => d[1].email === e)); delete this.wait[e]; if (was) this.onchange(); }
      catch (e2) {
        if (e2 instanceof NeedLogin) { this.onchange(); continue; } if (!(e2 instanceof DriveError)) throw e2;
        const bad = (this.wait[e]?.bad || 0) + 1; this.wait[e] = { bad, until: Date.now() + (e2.code === 403 ? 600 : [10, 30, 60, 300][Math.min(bad, 4) - 1]) * 1000 }; this.onchange();
      }
    }
    for (const [n, l] of docs) await this.draw(n, l);
  }
  async sendAll(email) {
    for (let o; !this.over && (o = this.ops.find(o => o.email === email));) {
      const again = o.tried, api = new TasksApi(email); o.tried = true; this.keepOps(); let id = o.id;
      try { id = await api.run(o, again, id => [...this.boxes.values()].some(b => b.todos?.some(t => t.id === id))); }
      catch (e) {
        if (![400, 404, 410].includes(e.code)) throw e;   // 그 밖에는 그사이 구글에서 지운 할일이다. 이 일은 그만두고 구글의 것을 다시 받는다
        if (e.code === 400 && o.set?.dead) this.onsay('구글은 반복하는 할일에 마감일을 받지 않아요. 대신 날짜를 써 주세요.');
        else if (o.kind !== 'del') this.onsay('구글에 보내지 못한 할일이 있어 구글의 내용으로 다시 맞춰요.');
      }
      this.ops.splice(this.ops.indexOf(o), 1); this.touch(email, [o.list, o.to]);
      if (id !== o.id) {   // 구글이 붙인 id로 바꾼다
        this.alias.set(o.id, id); for (const p of this.ops) for (const k of ['id', 'parent', 'prev']) if (p[k] === o.id) p[k] = id;
        for (const b of this.boxes.values()) for (const t of b.todos || []) { if (t.id === o.id) t.id = id; if (t.parent === o.id) t.parent = id; }
      }
      this.keepOps(); if (!this.ops.length) this.onchange();
    }
  }
  async fetchAll(email, docs) {
    const api = new TasksApi(email), now = Date.now();
    if (!this.lists[email] || !(now - this.asked[email] < 6e5)) { const l = await api.lists(); this.asked[email] = now; if (JSON.stringify(l) !== JSON.stringify(this.lists[email])) { this.lists[email] = l; this.keep(); this.onchange(); } }
    for (const [n] of docs) { const d = this.docs.get(n.born); if (!d || d.text !== n.text) { this.docs.set(n.born, { ...d, text: n.text, from: now }); for (const s of this.partsOf(this.link(n))) { const b = this.box(email, s.list); if (b) b.ask = 0; } } }   // 다른 기기가 고친 글이 왔다. 구글에 다시 물어본 뒤에 적는다
    const near = new Set(docs.filter(d => d[0] === this.open).flatMap(d => this.partsOf(d[1]).map(s => s.list))), ids = [...new Set(docs.flatMap(d => this.partsOf(d[1]).map(s => s.list)))].sort((a, b) => near.has(b) - near.has(a));
    for (const id of ids) {
      if (this.ops.some(o => o.email === email)) { this.more = true; return; }   // 그사이 고쳤으면 먼저 보낸다
      let b = this.box(email, id); if (!b) this.boxes.set(email + '\n' + id, b = { todos: null, since: '', rev: 0, ask: 0, full: 0, at: 0, hold: 0 }); if (b.ask > Date.now()) continue;
      const rev = b.rev, start = Date.now(); let l = null, since = b.since;
      try { let any = true; if (b.todos && b.full > start) [any, since] = await api.changed(id, since); if (any) [l, since] = await api.todos(id); }
      catch (e) { if (e.code !== 404) throw e; delete this.asked[email]; b.todos ||= []; b.ask = start + 6e4; continue; }   // 구글에서 지운 목록
      if (b.rev !== rev) { this.more = true; continue; }   // 받는 사이에 여기서 고쳤으면 다시 묻는다
      b.since = since; b.at = start; b.ask = start + (near.has(id) ? 6e4 : Math.max(3e5, ids.length * 3e4)); if (l) { b.full = start + 18e5; const same = JSON.stringify(l) === JSON.stringify(b.todos); b.todos = l; if (!same) this.onchange(); }
    }
  }
  // 구글에서 받은 것으로 문서를 다시 적는다
  async draw(n, l) {
    const v = this.view(n), d = this.docs.get(n.born); if (this.over || v.why || v.out || !v.parts.length || !d || this.ops.some(o => o.email === l.email) || this.store.tasks[n.born] === undefined) return;
    const boxes = v.parts.map(s => this.box(l.email, s.list)), t = Date.now(); if (boxes.some(b => b.at < d.from || b.hold > t)) return;
    const make = text => TodoText.redraw(text, this.seen(n, v.parts), v.parts, v.todos), want = make(n.text);
    // 다른 기기가 내가 적은 것과 다르게 고쳐 두었으면 한동안 그대로 둔다. 서로 고쳐 적기를 되풀이하지 않는다
    if (want === n.text || d.wrote === want && t < d.again) return this.note(n, v.parts);
    try { await this.store.drawTodo(n, make); } catch (e) { if (e instanceof NeedLogin || e instanceof DriveError) return; throw e; }
    this.docs.set(n.born, { text: n.text, from: d.from, wrote: want, again: t + 18e5 }); this.note(n, v.parts);
  }
  note(n, parts) { if (JSON.stringify(this.parts[n.born]) !== JSON.stringify(parts)) { this.parts[n.born] = parts; this.keep(); } }

  // ---- 문서 ----
  async create(l) { const n = await this.store.makeTodo(TaskSync.value(l), this.fileName(l), '# ' + TodoText.Title); this.tick(); return n; }
  async change(n, l) { this.note(n, this.partsOf(this.link(n))); await this.store.linkTodo(n, TaskSync.value(l), this.fileName(l)); this.docs.delete(n.born); this.onchange(); this.tick(); }
}
