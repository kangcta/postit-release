// 할일 문서의 화면: 구글 할일을 보고 고치는 칸과, 구글 아이디와 목록을 고르는 창. 주고받는 일은 tasks.js가 맡는다.
function todoScreen({ h, ib, svg, box, menu, toast, work, pictures }, sync) {
  const privacy = () => h('p', { className: 'tip' }, '구글 정보는 할일을 보여 주고 구글 할일과 맞추는 데만 쓰고, 만든 사람에게 보내지 않아요. ', h('a', { href: 'https://memo.officeapplab.com/privacy.html', target: '_blank', rel: 'noopener' }, '개인정보처리방침 보기'));
  // 누른 직후에 불러야 로그인 창이 막히지 않는다
  async function signIn(email) { try { return await sync().signIn(email); } catch (e) { toast(e.code === 403 ? '구글이 할일을 내주지 않았어요. 잠시 뒤 다시 해 주세요.' : e.message); return null; } }

  // 구글 아이디와 불러올 목록을 고른다. was: 지금 고른 것. { email, all, lists }나 null을 돌려준다
  async function choose(was) {
    const s = sync(); let email = was?.email && s.accounts.includes(was.email) ? was.email : s.accounts[0] || null, all = was ? was.all : false, on = new Set(was?.lists || []); const body = h('div', { className: 'pick1' });
    const login = async e => { const who = await signIn(e); if (who) { if (who !== email) { on = new Set(); all = false; } email = who; draw(); } };
    const draw = () => {
      const lists = email && s.lists[email], check = (t, v, go) => h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: v, onchange: e => go(e.target.checked) }), t);
      body.replaceChildren(h('h3', {}, '1. 구글 아이디'),
        ...s.accounts.map(e => h('label', { className: 'check' }, h('input', { type: 'radio', name: 'who', checked: e === email, onchange: () => { email = e; on = new Set(); all = false; draw(); } }), e)),
        h('button', { className: 'btn', type: 'button', onclick: () => login() }, s.accounts.length ? '+ 다른 구글 아이디로 로그인' : '구글 아이디로 로그인'),
        ...lists ? [h('h3', {}, '2. 불러올 목록'), h('p', { className: 'tip' }, '하나만 골라도 되고 여러 개를 골라도 돼요.'), check('모두 (나중에 만든 목록도 저절로 들어와요)', all, v => { all = v; draw(); }),
          h('div', { className: 'lists1' }, lists.map(l => { const c = check(TodoText.cleanTitle(l.title) || '목록', all || on.has(l.id), v => { v ? on.add(l.id) : on.delete(l.id); }); c.firstChild.disabled = all; return c; }))] : [], privacy());
    };
    draw();
    return box(was ? '목록 바꾸기' : '할일 문서 만들기', body, [['그만두기', null], [was ? '바꾸기' : '문서 만들기', () => {
      if (!email || !s.lists[email]) return void toast('먼저 구글 아이디로 로그인해 주세요.'); const lists = s.lists[email].filter(l => on.has(l.id)).map(l => l.id);
      if (!all && !lists.length) return void toast('불러올 목록을 하나 이상 골라 주세요.'); return { email, all, lists: all ? [] : lists };
    }, 1]]);
  }
  async function make() { const l = await choose(); return l && work(() => sync().create(l), '할일 문서를 만드는 중'); }
  async function change(n) { const l = await choose(sync().link(n)); if (l) await work(() => sync().change(n, l), '목록을 바꾸는 중'); }

  // ---- 할일 칸 ----
  function view(n) {
    const el = h('div', { className: 'todo' }), hidden = new Map(); let openId = null, ed = null, adder = null, ended = false, drawing = false, composing = false, pressing = false, late = false, last = '';
    const today = () => TodoText.today(), short = s => TodoText.dueText(s).replace(/^ \(~|\)$/g, ''), v = () => sync().view(n), mail = () => sync().link(n).email, real = id => sync().alias.get(id) || id;
    const plain = why => { const d = h('div', { className: 'doc' }); d.innerHTML = Md.render(n.text); return [why, d]; };
    const note = (t, act, go) => h('div', { className: 'note' }, h('span', {}, t), act ? h('button', { className: 'btn', type: 'button', onclick: go }, act) : null);

    function refresh() {
      if (drawing) return; if (composing || pressing) { late = true; return; } late = false;
      const w = v(), sig = JSON.stringify([w, w.todos && [...w.todos], sync().ops.length, openId, adder?.key, ended, [...hidden.keys()], n.text]); if (sig === last) return; last = sig;
      const had = document.activeElement, keep = el.contains(had) && /^(INPUT|TEXTAREA)$/.test(had.tagName) ? had : null, at = keep && keep.type !== 'date' ? [keep.selectionStart, keep.selectionEnd] : null, top = el.parentElement?.scrollTop;
      drawing = true;
      try {
        el.replaceChildren(...w.why === 'order' ? plain(note('업무 요청 문서는 PC용에서 고칠 수 있어요. 여기서는 보기만 할 수 있어요.'))
          : w.why === 'login' ? plain(note(`${w.link.email} 아이디로 Google Tasks에 로그인하면 여기서 바로 고칠 수 있어요.`, '로그인', () => signIn(w.link.email)))
            : w.why === 'wait' ? plain(note('구글에서 할일을 불러오는 중이에요. 잠시만 기다려 주세요.')) : rows(w));
        if (keep?.isConnected) { keep.focus({ preventScroll: true }); if (at) keep.setSelectionRange(...at); } if (top) el.parentElement.scrollTop = top;
        pictures(el);
      } finally { drawing = false; }
    }
    function rows(w) {
      const o = []; if (w.out) o.push(note(sync().ops.some(x => x.email === w.link.email) ? '구글 연결 시간이 끝났어요. 다시 연결하면 고친 것을 보내요.' : '구글 연결 시간이 끝났어요.', '다시 연결', () => signIn(w.link.email))); if (!w.parts.length) o.push(note('고른 목록이 구글에 없어요. 목록을 다시 골라 주세요.', '목록 바꾸기', () => change(n)));
      for (const p of w.parts) {
        const l = w.todos.get(p.list).filter(t => !t.done && !hidden.has(t.id) && !hidden.has(t.parent)), ids = new Set(l.map(t => t.id));
        if (p.label) o.push(h('h3', {}, p.label)); const mine = adder?.list === p.list ? adder : null, key = mine && (mine.parent ? 'sub' : 'top');
        o.push(key === 'top' ? mine.el : h('button', { className: 'plus', type: 'button', onclick: () => ask(p.list) }, h('span', { html: svg('Add') }), '할일 추가'));
        for (const t of l) { o.push(row(t, t.parent && ids.has(t.parent), l, w)); if (key === 'sub' && real(mine.parent) === t.id) o.push(mine.el); }
      }
      const done = w.parts.flatMap(p => w.todos.get(p.list)).filter(t => t.done).sort(TodoText.byDone).slice(0, 50);
      if (done.length) { o.push(h('button', { className: 'fold1', type: 'button', ariaExpanded: String(ended), onclick: () => { ended = !ended; refresh(); } }, h('span', { html: svg(ended ? 'Down' : 'Right', 14) }), `완료한 할일 ${done.length}개`)); if (ended) o.push(...done.map(t => h('div', { className: 'td done' }, tick(t), h('div', { className: 'tx' }, h('span', { className: 'tt' }, t.title))))); }
      const rest = TodoText.rest(n.text, sync().seen(n, w.parts)); if (rest) { const d = h('div', { className: 'doc rest' }); d.innerHTML = Md.render(rest); o.push(d); }
      return o;
    }
    const tick = t => h('button', { className: 'ck', type: 'button', role: 'checkbox', ariaChecked: String(t.done), ariaLabel: t.title + (t.done ? ' 다시 할일로 바꾸기' : ' 완료'), onclick: () => { commit(); const to = !t.done, id = t.id; if (to && openId === id) openId = null; sync().edit(mail(), id, { done: to }); toast(to ? '완료했어요' : '다시 할일로 바꿨어요', '되돌리기', () => sync().edit(mail(), id, { done: !to })); } });
    const chip = (s, name) => s ? h('span', { className: 'chip' + (s < today() ? ' late' : '') }, (name ? name + ' ' : '') + short(s)) : null;
    function row(t, sub, all, w) {
      if (openId && real(openId) === t.id) { openId = t.id; if (!ed || real(ed.id) !== t.id || !ed.same(t) && !ed.el.contains(document.activeElement)) ed = editor(t); ed.id = t.id; ed.more.onclick = e => more(e, t, all, w); ed.el.classList.toggle('sub', !!sub); return ed.el; }
      return h('div', { className: 'td' + (sub ? ' sub' : '') }, tick(t), h('button', { className: 'tx', type: 'button', onclick: () => { commit(); openId = t.id; adder = null; refresh(); const i = ed?.el.querySelector('textarea'); if (i && !matchMedia('(pointer:coarse)').matches) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } grow(); } },
        h('span', { className: 'tt' }, t.title), t.notes ? h('span', { className: 'nt' }, t.notes) : null, t.due || t.dead ? h('span', { className: 'chs' }, chip(t.due), chip(t.dead, '마감')) : null));
    }
    const grow = () => el.querySelectorAll('textarea').forEach(a => { a.style.height = 'auto'; a.style.height = a.scrollHeight + 2 + 'px'; });
    function editor(t) {
      const title = h('textarea', { rows: 1, value: t.title, maxLength: 1000, ariaLabel: '할일', className: 'tt' }), notes = h('textarea', { rows: 1, value: t.notes, maxLength: 8000, placeholder: '세부정보', ariaLabel: '세부정보', className: 'nt' }); let timer;
      const x = { id: t.id, commit: () => { clearTimeout(timer); const s = {}; if (title.value.trim() !== x.was[0]) s.title = title.value; if (notes.value !== x.was[1]) s.notes = notes.value; x.was = [title.value.trim(), notes.value]; if (Object.keys(s).length) sync().edit(mail(), x.id, s); }, was: [t.title, t.notes] };
      const typed = () => { grow(); clearTimeout(timer); timer = setTimeout(x.commit, 1200); }; title.addEventListener('input', typed); notes.addEventListener('input', typed);
      title.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); fold(); } });
      const day = (k, name) => { const i = h('input', { type: 'date', value: t[k] || '', ariaLabel: name, max: '9999-12-31', onchange: () => { if (!i.value || i.value >= '1900') sync().edit(mail(), x.id, { [k]: i.value }); } }); return h('label', {}, name, i, h('button', { type: 'button', title: name + ' 지우기', ariaLabel: name + ' 지우기', className: 'x1', onclick: e => { e.preventDefault(); i.value = ''; sync().edit(mail(), x.id, { [k]: null }); } }, '×')); };
      x.same = t => t.title === x.was[0] && t.notes === x.was[1] && ['due', 'dead'].every((k, i) => (t[k] || '') === x.el.querySelectorAll('[type=date]')[i].value); x.more = ib('More', '옮기기, 삭제', null);
      x.el = h('div', { className: 'td open1' }, tick(t), h('div', { className: 'tx' }, title, notes, h('div', { className: 'dates' }, day('due', '날짜'), day('dead', '마감일')),
        h('div', { className: 'ax' }, t.parent ? null : h('button', { className: 'pill', type: 'button', onclick: () => { commit(); const l = sync().find(mail(), x.id); if (l) ask(l.list, x.id); } }, '하위 할일 추가'), h('span', { style: 'flex:1' }), x.more, h('button', { className: 'pill', type: 'button', onclick: fold }, '접기'))));
      return x;
    }
    const commit = () => { ed?.commit(); }, fold = () => { commit(); openId = null; ed = null; refresh(); };
    // 새 할일 칸. 엔터를 치면 넣고 이어서 다음 것을 적는다
    function ask(list, parent = null) {
      commit(); if (adder) adder.put(); const i = h('input', { placeholder: parent ? '하위 할일' : '할일', ariaLabel: parent ? '새 하위 할일' : '새 할일', maxLength: 1000, enterKeyHint: 'done' }), s = sync(); let prev = null; if (parent) prev = s.box(mail(), list)?.todos.filter(t => t.parent === parent && !t.done).at(-1)?.id || null;
      const a = adder = { list, parent, key: list + parent + Math.random(), put: () => { const t = i.value.trim(); if (!t) return; i.value = ''; prev = s.add(mail(), list, t, parent, prev)?.id || prev; } };
      a.el = h('div', { className: 'td new1' + (parent ? ' sub' : '') }, h('span', { className: 'ck' }), i, h('button', { className: 'pill', type: 'button', onpointerdown: e => e.preventDefault(), onclick: () => { a.put(); i.focus(); } }, '추가'));
      i.addEventListener('keydown', e => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); a.put(); } if (e.key === 'Escape') { i.value = ''; i.blur(); } });
      i.addEventListener('blur', () => { if (drawing) return; a.put(); if (adder === a) adder = null; setTimeout(refresh); });
      refresh(); i.focus(); return a;
    }
    function more(e, t, all, w) {
      commit(); const s = sync(), sib = all.filter(x => (x.parent && all.some(p => p.id === x.parent) ? x.parent : null) === (t.parent || null)), i = sib.findIndex(x => x.id === t.id), kids = all.some(x => x.parent === t.id), at = e.currentTarget, go = o => () => s.move(mail(), t.id, o);
      menu(e, [!t.fixed && i > 0 && ['위로 옮기기', go({ parent: t.parent, prev: sib[i - 2]?.id || null })], !t.fixed && i >= 0 && i < sib.length - 1 && ['아래로 옮기기', go({ parent: t.parent, prev: sib[i + 1].id })],
        !t.fixed && !t.parent && !kids && i > 0 && ['위 할일의 하위로 넣기', go({ parent: sib[i - 1].id, prev: all.filter(x => x.parent === sib[i - 1].id).at(-1)?.id || null })], !t.fixed && t.parent && ['하위 할일에서 빼기', go({ prev: t.parent })],
        !t.fixed && w.parts.length > 1 && ['다른 목록으로 옮기기', () => menu({ type: 'click', currentTarget: at.isConnected ? at : el, preventDefault() { }, stopPropagation() { } }, w.parts.filter(p => p.list !== t.list).map(p => [p.label, go({ to: p.list })]))],
        /^https:\/\/tasks\.google\.com\//.test(t.link) && ['구글에서 열기 (시각, 반복, 별표)', () => window.open(t.link, '_blank', 'noopener')], '-', t.fixed ? h('p', { className: 'tip', style: 'padding:4px 12px;margin:0;font-size:13.5px' }, '구글 문서에서 배정된 할일은 여기서 옮기거나 지울 수 없어요.') : ['삭제', () => drop(t)]]);
    }
    // 되돌릴 틈을 두었다가 구글에서 지운다. 구글에서 지운 것은 되살릴 수 없다
    function drop(t) { const id = t.id, end = () => { clearTimeout(hidden.get(id)); if (hidden.delete(id)) sync()?.remove(mail(), id); }; hidden.set(id, setTimeout(end, 7000)); openId = null; ed = null; refresh(); toast('삭제했어요', '되돌리기', () => { clearTimeout(hidden.get(id)); hidden.delete(id); refresh(); }); }
    // 누르는 도중에 줄을 다시 그리면 누른 것이 사라지므로, 손을 뗀 뒤에 그린다
    const lift = () => { if (!pressing) return; pressing = false; if (late) refresh(); }; el.addEventListener('pointerdown', () => { pressing = true; const up = () => { removeEventListener('pointerup', up); removeEventListener('pointercancel', up); setTimeout(lift, 60); }; addEventListener('pointerup', up); addEventListener('pointercancel', up); }); el.addEventListener('click', () => { pressing = false; }, true);
    el.addEventListener('focusout', () => { if (!drawing) commit(); }); el.addEventListener('compositionstart', () => { composing = true; }); el.addEventListener('compositionend', () => { composing = false; if (late) setTimeout(refresh); });
    refresh();
    return { el, refresh, n, leave() { commit(); adder?.put(); for (const [id, k] of [...hidden]) { clearTimeout(k); hidden.delete(id); sync()?.remove(mail(), id); } } };
  }
  return { view, make, change, signIn, choose };
}
