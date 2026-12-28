// 할일 문서의 화면: 구글 할일을 보고 고치는 칸과, 구글 아이디와 목록을 고르는 창. 주고받는 일은 tasks.js가 맡는다.
function todoScreen({ h, ib, svg, box, menu, shut, toast, work, pictures }, sync) {
  const privacy = () => h('p', { className: 'tip' }, '구글 정보는 할일을 보여 주고 구글 할일과 맞추는 데만 쓰고, 만든 사람에게 보내지 않아요. ', h('a', { href: 'https://memo.officeapplab.com/privacy.html', target: '_blank', rel: 'noopener' }, '개인정보처리방침 보기'));
  // 누른 직후에 불러야 로그인 창이 막히지 않는다
  async function signIn(email) { try { return await sync().signIn(email); } catch (e) { toast(e.code === 403 ? '구글이 할일을 내주지 않았어요. 잠시 뒤 다시 해 주세요.' : e.message); return null; } }

  // 구글 아이디와 불러올 목록을 고른다. was: 지금 고른 것. { email, all, lists }나 null을 돌려준다
  async function choose(was) {
    const s = sync(); let email = was?.email && s.accounts.includes(was.email) ? was.email : s.accounts[0] || null, all = was ? was.all : false, on = new Set(was?.lists || []); const body = h('div', { className: 'pick1' });
    const login = async e => { const who = await signIn(e); if (who) { if (who !== email) { on = new Set(); all = false; } email = who; draw(); } };
    const draw = () => {
      const lists = email && s.lists[email], check = (t, v, go) => h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: v, onchange: e => go(e.target.checked) }), t);
      body.replaceChildren(...[h('h3', {}, '1. 구글 아이디'),
        ...s.accounts.map(e => h('label', { className: 'check' }, h('input', { type: 'radio', name: 'who', checked: e === email, onchange: () => { email = e; on = new Set(); all = false; draw(); } }), e)),
        s.accounts.length ? null : h('p', { className: 'tip' }, '할일이 있는 아이디로 로그인해 주세요. 메모를 백업하는 아이디와 달라도 돼요.'),
        h('button', { className: 'btn', type: 'button', onclick: () => login() }, s.accounts.length ? '+ 다른 구글 아이디로 로그인' : '구글 아이디로 로그인'),
        privacy(), h('h3', {}, was ? '2. 불러올 목록' : '2. 내 이름으로 된 할일 목록'), ...!lists ? [h('p', { className: 'tip' }, '아이디를 먼저 골라 주세요.')] : [check('모두 (나중에 만든 목록도 저절로 들어와요)', all, v => { all = v; draw(); }),
          h('div', { className: 'lists1' }, lists.map(l => { const c = check(TodoText.cleanTitle(l.title) || '목록', all || on.has(l.id), v => { v ? on.add(l.id) : on.delete(l.id); }); c.firstChild.disabled = all; return c; }))]].filter(Boolean));
    };
    draw();
    return box(was ? '목록 바꾸기' : '내 할일 만들기', body, [['취소', null], [was ? '바꾸기' : '문서 만들기', () => {
      if (!email || !s.lists[email]) return void toast('먼저 구글 아이디로 로그인해 주세요.'); const lists = s.lists[email].filter(l => on.has(l.id)).map(l => l.id);
      if (!all && !lists.length) return void toast('불러올 목록을 하나 이상 골라 주세요.'); return { email, all, lists: all ? [] : lists };
    }, 1]]);
  }
  async function make() { const l = await choose(); return l && work(() => sync().create(l), '할일 문서를 만드는 중'); }
  async function change(n) { const l = await choose(sync().link(n)); if (l) await work(() => sync().change(n, l), '목록을 바꾸는 중'); }

  // ---- 할일 칸: 모양과 동작은 PC용의 TodoEdit.cs와 같다 ----
  // 고치는 줄은 한 번에 하나(ed). 새 할일은 제목을 적기 전까지 여기에만 있고(draft), 제목이 생기면 구글로 보낸다
  function view(n) {
    const el = h('div', { className: 'todo' }), hidden = new Map(); let openId = null, ed = null, draft = null, above = null, ended = false, drawing = false, composing = false, pressing = false, late = false, last = '';
    const today = () => TodoText.today(), v = () => sync().view(n), mail = () => sync().link(n).email, real = id => sync().alias.get(id) || id, touch = matchMedia('(pointer:coarse)').matches;
    const plain = why => { const d = h('div', { className: 'doc' }); d.innerHTML = Md.render(n.text); return [why, d]; };
    const note = (t, act, go) => h('div', { className: 'note' }, h('span', {}, t), act ? h('button', { className: 'btn', type: 'button', onclick: go }, act) : null);

    function refresh() {
      if (drawing) return; if (composing || pressing) { late = true; return; } late = false;
      const w = v(), sig = JSON.stringify([w, w.todos && [...w.todos], sync().ops.length, openId, draft, ended, [...hidden.keys()], n.text]); if (sig === last) return; last = sig;
      const had = document.activeElement, keep = el.contains(had) && /^(INPUT|TEXTAREA)$/.test(had.tagName) ? had : null, at = keep && [keep.selectionStart, keep.selectionEnd], top = el.parentElement?.scrollTop;
      drawing = true;
      try {
        el.replaceChildren(...w.why === 'order' ? plain(note('업무 요청 문서는 PC용에서 고칠 수 있어요. 여기서는 보기만 할 수 있어요.'))
          : w.why === 'login' ? plain(note(`${w.link.email} 아이디로 Google Tasks에 로그인하면 여기서 바로 고칠 수 있어요.`, '로그인', () => signIn(w.link.email)))
            : w.why === 'wait' ? plain(note('구글에서 할일을 불러오는 중이에요. 잠시만 기다려 주세요.')) : rows(w));
        if (keep?.isConnected) { keep.focus({ preventScroll: true }); keep.setSelectionRange(...at); } if (top) el.parentElement.scrollTop = top;
        grow(); pictures(el);
      } finally { drawing = false; }
    }
    const shown = (w, list) => w.todos.get(list).filter(t => !t.done && !hidden.has(t.id) && !hidden.has(t.parent));
    function rows(w) {
      const o = []; if (w.out) o.push(note(sync().ops.some(x => x.email === w.link.email) ? '구글 연결 시간이 끝났어요. 다시 연결하면 고친 것을 보내요.' : '구글 연결 시간이 끝났어요.', '다시 연결', () => signIn(w.link.email))); if (!w.parts.length) o.push(note('고른 목록이 구글에 없어요. 목록을 다시 골라 주세요.', '목록 바꾸기', () => change(n)));
      const which = sync().fileName(w.link).slice(TodoText.Title.length).replace(/^ \(|\)$/g, ''); o.push(h('h2', {}, TodoText.Title, which ? h('small', {}, which) : null)); above = null;
      for (const p of w.parts) {
        if (p.label) o.push(h('h3', {}, p.label)); o.push(h('button', { className: 'plus', type: 'button', onclick: () => write({ list: p.list, parent: null, prev: null }) }, h('span', { html: svg('Add', 18) }), '할일 추가'));
        const l = shown(w, p.list), ids = new Set(l.map(t => t.id)), els = l.map(t => row(t, t.parent && ids.has(t.parent)));
        if (draft?.list === p.list) {   // 새 할일의 자리: prev와 그 하위 할일 다음, prev가 없으면 위 할일 바로 다음이나 맨 위
          const prev = draft.prev && real(draft.prev), up = draft.parent && real(draft.parent), at = prev || up; let i = at ? l.findIndex(t => t.id === at) : -1; if (at && i < 0) i = l.length - 1; if (prev && !up) while (l[i + 1]?.parent === prev) i++;
          above = l[i]?.id || null; ed.el.classList.toggle('sub', !!up); els.splice(i + 1, 0, ed.el);
        }
        o.push(...els);
      }
      const done = w.parts.flatMap(p => w.todos.get(p.list)).filter(t => t.done && !hidden.has(t.id)).sort(TodoText.byDone).slice(0, 50);
      if (done.length) { o.push(h('button', { className: 'fold1', type: 'button', ariaExpanded: String(ended), onclick: () => { leave(); ended = !ended; refresh(); } }, h('span', { html: svg(ended ? 'Down' : 'Right', 14) }), `완료한 할일 ${done.length}개`)); if (ended) o.push(...done.map(t => row(t, false))); }
      const rest = TodoText.rest(n.text, sync().seen(n, w.parts)); if (rest) { const d = h('div', { className: 'doc rest' }); d.innerHTML = Md.render(rest); o.push(d); }
      return o;
    }
    const tick = (done, name, go) => h('button', { className: 'ck', type: 'button', role: 'checkbox', ariaChecked: String(done), ariaLabel: name + (done ? ' 다시 할일로 바꾸기' : ' 완료'), title: done ? '다시 할일로 바꾸기' : '완료', onclick: go });
    function finish(id) {
      leave(); id = real(id); const w = v(), t = sync().find(mail(), id); if (!t) return; const to = !t.done, all = [id, ...to && w.todos ? w.todos.get(t.list).filter(k => k.parent === id && !k.done).map(k => k.id) : []];   // 위 할일을 끝내면 하위 할일도 끝난다
      for (const i of all) sync().edit(mail(), i, { done: to }); toast(to ? '완료했어요' : '다시 할일로 바꿨어요', '되돌리기', () => { for (const i of all) sync().edit(mail(), i, { done: !to }); });
    }
    function say(s) {
      const d = new Date(s + 'T00:00'), n = Math.round((d - new Date(today() + 'T00:00')) / 864e5); if (isNaN(n)) return s;
      return n === 0 ? '오늘' : n === 1 ? '내일' : n === -1 ? '어제' : (s.slice(0, 4) === today().slice(0, 4) ? '' : d.getFullYear() + '년 ') + `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`;
    }
    const pill = (icon, text, kind, go) => h('button', { className: 'chip ' + kind, type: 'button', onclick: go }, h('span', { html: svg(icon, 16) }), text);
    // 날짜와 마감일 단추. 고르면 set에 준다
    const chip = (s, dead, set) => pill(dead ? 'Flag' : 'Day', s ? (dead ? '마감 ' : '') + say(s) : dead ? '마감일' : '날짜', s ? s < today() ? 'late' : 'has' : '', e => pickDay(e, dead ? '마감일' : '날짜', s, set));
    const dots = go => { const b = ib('More', '옮기기, 삭제', go); b.classList.add('dots1'); return b; };
    function row(t, sub) {
      if (openId && real(openId) === t.id) { openId = t.id; if (!ed || real(ed.id) !== t.id || !ed.same(t) && !ed.el.contains(document.activeElement)) { ed = editor(t); ed.id = t.id; } ed.el.classList.toggle('sub', !!sub); return ed.el; }
      const set = k => s => { leave(); sync().edit(mail(), t.id, { [k]: s }); };
      const words = [h('span', { className: 'tt' }, t.title), t.notes ? h('span', { className: 'nt' }, t.notes) : null];
      return h('div', { className: 'td' + (sub ? ' sub' : '') + (t.done ? ' done' : '') }, tick(t.done, t.title, () => finish(t.id)), h('div', { className: 'mid' }, t.done ? h('div', { className: 'tx' }, words) : h('button', { className: 'tx', type: 'button', onclick: () => edit(t.id, touch) }, words),
        !t.done && (t.due || t.dead) ? h('div', { className: 'chs' }, t.due ? chip(t.due, false, set('due')) : null, t.dead ? chip(t.dead, true, set('dead')) : null) : null), dots(e => more(e, t.id)));
    }
    const grow = () => el.querySelectorAll('textarea').forEach(a => { a.style.height = 'auto'; a.style.height = a.scrollHeight + 'px'; });

    // ---- 고치는 줄: 제목, 세부정보, 날짜, 마감일, 하위 할일. t가 없으면 새 할일 ----
    function editor(t) {
      const f = { title: t?.title || '', notes: t?.notes || '', due: t?.due || null, dead: t?.dead || null }; let timer;
      const title = h('textarea', { rows: 1, value: f.title, maxLength: 4000, placeholder: '할일', ariaLabel: '할일', className: 'tt', enterKeyHint: 'next' }), notes = h('textarea', { rows: 1, value: f.notes, maxLength: 8000, placeholder: '세부정보', ariaLabel: '세부정보', className: 'nt' }), chs = h('div', { className: 'chs' });
      const x = {
        id: t?.id || null, title,
        commit() {
          clearTimeout(timer);
          if (!x.id) {
            if (!title.value.trim() || !draft) return; const s = sync(), was = drawing; let made; drawing = true; try { made = s.add(mail(), draft.list, title.value, draft.parent, draft.prev); } finally { drawing = was; } if (!made) return;
            x.id = openId = made.id; draft = null; f.title = made.title; const more = {}; if (notes.value.trim()) more.notes = f.notes = notes.value; if (f.due) more.due = f.due; if (f.dead) more.dead = f.dead; if (Object.keys(more).length) s.edit(mail(), x.id, more); setTimeout(refresh); return;
          }
          const s = {}; if (title.value.trim() && title.value.trim() !== f.title) s.title = f.title = title.value.trim(); if (notes.value !== f.notes) s.notes = f.notes = notes.value; if (Object.keys(s).length) sync().edit(mail(), x.id, s);
        },
        // 제목 끝에 (~1/25)처럼 적은 날짜도 알아듣는다
        dates() { const d = {}; TodoText.takeDates(d, title.value.replace(/\s+/g, ' ').trim()); if (!d.title || !d.due && !d.dead) return; title.value = d.title; for (const k of ['due', 'dead']) if (d[k]) set(k, d[k]); },
        same: t => t.title === f.title && t.notes === f.notes && t.due === f.due && t.dead === f.dead
      };
      const set = (k, s) => { f[k] = s || null; if (x.id) sync().edit(mail(), x.id, { [k]: f[k] }); chips(); }, back = () => { if (!touch || !x.id) x.title.focus(); };
      const chips = () => chs.replaceChildren(chip(f.due, false, s => { set('due', s); back(); }), chip(f.dead, true, s => { set('dead', s); back(); }), ...t?.fixed ? [] : [pill('Add', '하위 할일', '', () => {
        if (!title.value.trim()) return title.focus(); x.dates(); x.commit(); const me = sync().find(mail(), x.id); if (!me) return; const up = me.parent || me.id;
        write({ list: me.list, parent: up, prev: me.parent ? me.id : shown(v(), me.list).filter(k => k.parent === me.id).at(-1)?.id || null });
      })]); chips();
      const typed = () => { grow(); clearTimeout(timer); if (x.id) timer = setTimeout(x.commit, 1200); };
      // 여러 줄을 붙여 넣으면 줄마다 할일이 된다
      title.addEventListener('input', e => {
        if (e.isComposing || !title.value.includes('\n')) return typed(); const l = title.value.split('\n').map(s => s.trim()).filter(Boolean); title.value = l[0] || ''; grow(); if (l.length < 2) return next();
        x.dates(); x.commit(); const me = sync().find(mail(), x.id); if (!me) return; let prev = me.id; const was = drawing; drawing = true; try { for (const s of l.slice(1)) { const d = {}; TodoText.takeDates(d, s); const t = sync().add(mail(), me.list, d.title || s, me.parent, prev); if (!t) continue; prev = t.id; if (d.title && (d.due || d.dead)) sync().edit(mail(), t.id, { due: d.due, dead: d.dead }); } } finally { drawing = was; } edit(prev);
      });
      notes.addEventListener('input', typed);
      const next = () => { if (!title.value.trim()) return leave(); x.dates(); x.commit(); const me = sync().find(mail(), x.id); if (me) write({ list: me.list, parent: me.parent, prev: me.id }); };
      title.addEventListener('keydown', e => {
        if (e.isComposing) return;
        if (e.key === 'Enter') { e.preventDefault(); next(); } else if (e.key === 'Backspace' && !x.id && !title.value) { e.preventDefault(); const to = above; to ? edit(to) : leave(); }
        else if (e.ctrlKey && (e.key === ']' || e.key === '[')) { e.preventDefault(); nest(e.key === ']'); }
      });
      x.el = h('div', { className: 'td open1' }, tick(false, '이 할일', () => { x.dates(); x.commit(); x.id ? finish(x.id) : leave(); }), h('div', { className: 'mid' }, title, h('div', { className: 'more1' }, h('span', { html: svg('Notes', 17) }), notes), chs), dots(e => { x.commit(); x.id ? more(e, x.id) : menu(e, [['삭제', () => leave()]]); }));
      x.el.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.isComposing) { e.stopPropagation(); leave(); } });
      return x;
    }
    const commit = () => { ed?.commit(); };
    // 고치던 줄을 마친다. 아무것도 안 적은 새 할일은 없앤다
    function leave() { if (!ed) return; ed.dates(); ed.commit(); ed = draft = openId = null; refresh(); }
    function focus() { const i = ed?.title; if (!i) return; i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); ed.el.scrollIntoView({ block: 'nearest' }); }
    function edit(id, quiet) { leave(); openId = real(id); refresh(); if (!quiet) focus(); }
    function write(d) { leave(); draft = d; ed = editor(null); pressing = false; refresh(); focus(); }

    // ---- 옮기기, 삭제 ----
    const hang = (w, t) => { const all = shown(w, t.list), i = all.findIndex(x => x.id === t.id), up = all[i - 1], top = up && (all.find(x => x.id === up.parent) || up); return t.fixed || t.parent || !up || top.fixed || all.some(x => x.parent === t.id) ? null : { parent: top.id, prev: up === top ? null : up.id }; };
    function nest(sub) {   // Ctrl+] 하위로, Ctrl+[ 빼기
      ed.commit(); const w = v(); if (!w.todos) return;
      if (draft) { const up = above && sync().find(mail(), above); if (sub) { if (draft.parent || !up) return; const top = up.parent ? sync().find(mail(), up.parent) : up; if (!top || top.fixed) return; draft = { ...draft, parent: top.id, prev: up === top ? null : up.id }; } else if (draft.parent) draft = { ...draft, parent: null, prev: draft.parent }; refresh(); return focus(); }
      const t = sync().find(mail(), ed.id), to = t && (sub ? hang(w, t) : t.parent && { prev: t.parent }); if (to) { sync().move(mail(), t.id, to); refresh(); focus(); }
    }
    function more(e, id) {
      const s = sync(), w = v(), t = s.find(mail(), id); if (!t || !w.todos) return; const all = shown(w, t.list), home = x => x.parent && all.some(p => p.id === x.parent) ? x.parent : null, sib = all.filter(x => home(x) === home(t)), i = sib.findIndex(x => x.id === t.id), at = e.currentTarget, go = o => () => { leave(); s.move(mail(), real(id), o); }, free = !t.fixed && !t.done, into = free && hang(w, t);
      menu(e, [free && t.parent && ['하위 할일에서 빼기', go({ prev: t.parent })], into && ['위 할일의 하위로 넣기', go(into)], free && i > 0 && ['위로 옮기기', go({ parent: t.parent, prev: sib[i - 2]?.id || null })], free && i >= 0 && i < sib.length - 1 && ['아래로 옮기기', go({ parent: t.parent, prev: sib[i + 1].id })],
        free && w.parts.length > 1 && ['다른 목록으로 옮기기', () => menu({ type: 'click', currentTarget: at.isConnected ? at : el, preventDefault() { }, stopPropagation() { } }, w.parts.filter(p => p.list !== t.list).map(p => [p.label, go({ to: p.list })]))],
        /^https:\/\/tasks\.google\.com\//.test(t.link) && ['구글에서 열기 (시각, 반복, 별표)', () => window.open(t.link, '_blank', 'noopener')], '-', t.fixed ? h('p', { className: 'tip', style: 'padding:4px 12px;margin:0;font-size:13.5px' }, '구글 문서에서 배정된 할일은 여기서 옮기거나 지울 수 없어요.') : ['삭제', () => drop(t)]]);
    }
    // 되돌릴 틈을 두었다가 구글에서 지운다. 구글에서 지운 것은 되살릴 수 없다
    function drop(t) { leave(); const id = t.id, end = () => { clearTimeout(hidden.get(id)); if (hidden.delete(id)) sync()?.remove(mail(), id); }; hidden.set(id, setTimeout(end, 7000)); refresh(); toast('삭제했어요', '되돌리기', () => { clearTimeout(hidden.get(id)); hidden.delete(id); refresh(); }); }
    // 누르는 도중에 줄을 다시 그리면 누른 것이 사라지므로, 손을 뗀 뒤에 그린다
    const lift = () => { if (!pressing) return; pressing = false; if (late) refresh(); }; el.addEventListener('pointerdown', () => { pressing = true; const up = () => { removeEventListener('pointerup', up); removeEventListener('pointercancel', up); setTimeout(lift, 60); }; addEventListener('pointerup', up); addEventListener('pointercancel', up); }); el.addEventListener('click', () => { pressing = false; }, true);
    el.addEventListener('click', e => { if (ed && !e.target.closest('.td,button,a,.note')) leave(); });   // 빈 곳을 누르면 고치기를 마친다
    el.addEventListener('focusout', () => { if (!drawing) commit(); }); el.addEventListener('compositionstart', () => { composing = true; }); el.addEventListener('compositionend', () => { composing = false; if (late) setTimeout(refresh); });
    refresh();
    return { el, refresh, n, leave() { commit(); for (const [id, k] of [...hidden]) { clearTimeout(k); hidden.delete(id); sync()?.remove(mail(), id); } } };
  }

  // 날짜 고르는 달력. 고른 날(지우면 null)을 set에 준다
  function pickDay(e, name, was, set) {
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, now = new Date(TodoText.today() + 'T00:00'), from = was ? new Date(was + 'T00:00') : now; let y = from.getFullYear(), m = from.getMonth();
    const pick = d => { shut(); set(d && iso(d)); }, after = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n), el = h('div', { className: 'day1' });
    const quick = (t, d) => h('button', { type: 'button', className: 'pill' + (d ? '' : ' gone1'), onclick: () => pick(d) }, t);
    const draw = () => {
      const l = []; for (let i = 0; i < new Date(y, m, 1).getDay(); i++) l.push(h('i')); for (let d = new Date(y, m, 1); d.getMonth() === m; d = new Date(y, m, d.getDate() + 1)) { const day = d; l.push(h('button', { type: 'button', ariaLabel: `${m + 1}월 ${d.getDate()}일`, className: [iso(d) === was && 'sel', iso(d) === iso(now) && 'now', d.getDay() === 0 && 'sun', d.getDay() === 6 && 'sat'].filter(Boolean).join(' '), onclick: () => pick(day) }, d.getDate())); }
      const turn = n => () => { const d = new Date(y, m + n, 1); y = d.getFullYear(); m = d.getMonth(); draw(); };
      el.replaceChildren(h('p', {}, name + ' 고르기'), h('header', {}, ib('Left', '이전 달', turn(-1)), h('b', {}, `${y}년 ${m + 1}월`), ib('Right', '다음 달', turn(1))), h('div', { className: 'days1' }, [...'일월화수목금토'].map((t, i) => h('span', { className: i === 0 ? 'sun' : i === 6 ? 'sat' : '' }, t)), l),
        h('footer', {}, quick('오늘', now), quick('내일', after(1)), quick('다음 주', after((8 - now.getDay()) % 7 || 7)), was ? quick('지우기', null) : null));
    };
    draw(); menu(e, [el], true);
  }
  return { view, make, change, signIn, choose };
}
