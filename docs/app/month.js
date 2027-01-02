// 달력으로 보기: 한 달의 날짜 칸마다 그날 만든 메모, 그날이 마감인 할일, 그날 울리는 알람의 제목을 적는다. PC용은 src/Month.cs이고 규칙과 차례가 같다.
// c: app.js가 빌려주는 것. notes()는 지금 카테고리, 태그, 찾는 말에 맞는 문서, docs()는 할일 문서, rings()는 할일 알람
const Month = {
  key: d => d.getFullYear() * 1e4 + d.getMonth() * 100 + d.getDate(),
  // 그 달을 다 보이는 데 드는 날들. 첫 주와 마지막 주의 빈칸은 앞뒤 달의 날로 채운다
  cells(y, m) { const first = new Date(y, m, 1).getDay(), n = Math.ceil((first + new Date(y, m + 1, 0).getDate()) / 7) * 7; return Array.from({ length: n }, (_, i) => new Date(y, m, 1 - first + i)); },
  day(s) { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; },
  // 알람이 from부터 to 앞까지 울리는 때. 매일 울리는 것은 칸을 다 차지하므로 다음 한 번만
  times(a, from, to) {
    const at = Alarm.at(a), o = [at]; if (a.repeat === 'week' || a.repeat === 'month') for (let d = a.due, i = 0; i < 1500 && d < to; i++) { d = Alarm.next(d, a.repeat, a.day, d); if (d > at) o.push(d); }
    return o.filter(d => d >= from && d < to);
  },
  // 한 칸의 차례: 알람(시각 차례), 남은 할일, 끝낸 할일, 메모(적은 시각 차례)
  rank: e => e.at ? 0 : e.todo ? e.done ? 2 : 1 : 3
};
function monthScreen({ h, svg, ib, toNow, shut, pop, colorOf, c }) {
  const Kinds = [['m', '메모', () => h('i', { className: 'mSw' })], ['t', '할일', () => box1(false)], ['a', '알람', () => bell(14)]];
  const bell = z => h('i', { className: 'mBell', html: svg('BellOn', z) }), box1 = on => h('i', { className: 'mBox' + (on ? ' on' : ''), html: on ? '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2 5 8.6 9.6 3.6" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '' });
  let most = 3, open = 0;   // most: 한 칸에 들어가는 줄 수, open: 펼쳐 둔 날
  // 날짜 -> 그날 것들
  function gather(from, to) {
    const by = new Map(), hide = c.hide(), put = (d, e) => { if (d < from || d >= to) return; const k = Month.key(d); by.has(k) ? by.get(k).push(e) : by.set(k, [e]); }, seen = new Map();
    const memos = c.notes(), two = x => String(x).padStart(2, '0'), clock = d => two(d.getHours()) + ':' + two(d.getMinutes());
    if (!hide.includes('a')) for (const n of memos) if (n.alarm) for (const d of Month.times(n.alarm, from, to)) { put(d, { n, title: c.title(n), at: d, time: clock(d) }); seen.set(n.name + '|' + Month.key(d), 1); }
    if (!hide.includes('t')) for (const t of c.todos(from, to)) { const d = Month.day(t.due || t.dead); if (!d) continue; const e = { ...t, todo: true }; put(d, e); seen.set((t.id || t.title) + '|' + Month.key(d), e); }
    if (!hide.includes('a')) for (const { a, t, n } of c.rings()) for (const d of Month.times(a, from, to)) { const was = seen.get((t.id || t.title) + '|' + Month.key(d)) || seen.get(t.title + '|' + Month.key(d)); if (was?.todo) { was.at = d; was.time = clock(d); } else put(d, { ...c.job(t, n), todo: true, at: d, time: clock(d) }); }
    if (!hide.includes('m')) for (const n of memos) { const d = new Date(n.born); if (!seen.has(n.name + '|' + Month.key(d))) put(d, { n, title: c.title(n), born: d }); }   // 만든 날에 알람도 울리면 한 줄로
    for (const l of by.values()) l.sort((a, b) => Month.rank(a) - Month.rank(b) || (a.at || a.born || 0) - (b.at || b.born || 0));
    return by;
  }
  const back = e => e.todo ? '' : `background:${colorOf(c.color(e.n))[3]}`, named = e => (e.todo ? '할일, ' : '') + (e.done ? '완료, ' : '') + (e.time ? '알람 ' + e.time + ', ' : '') + e.title;
  const line = e => h('button', { type: 'button', tabIndex: -1, className: 'mEv' + (e.todo ? ' job1' : '') + (e.done ? ' done' : ''), style: back(e), title: named(e), onclick: v => { if (c.narrow()) return; v.stopPropagation(); shut(); c.show(e.n); } }, e.at ? bell(13) : null, e.todo ? box1(e.done) : null, h('span', {}, e.title));
  // 그날 것을 모두: 넓은 화면은 칸 옆의 작은 창, 폰은 아래에서 올라온다
  function show(d, l) {
    const cell = document.querySelector(`.mCell[data-day="${Month.key(d)}"]`); if (!cell) return; document.querySelector('.mCell.sel')?.classList.remove('sel'); open = Month.key(d); cell.classList.add('sel');
    const row = e => { const tick = e.todo && c.tick(e); let on = e.done; const r = h('div', { className: 'mRow' + (e.todo ? ' job1' : '') + (e.done ? ' done' : ''), style: back(e) }, e.at ? bell(16) : null,
      tick ? h('button', { type: 'button', className: 'mTick', role: 'checkbox', ariaChecked: String(!!on), ariaLabel: e.title + ' 완료', title: on ? '완료 취소' : '완료', onclick: v => { on = !on; r.classList.toggle('done', on); v.currentTarget.ariaChecked = String(on); v.currentTarget.replaceChildren(box1(on)); tick(on); } }, box1(on)) : e.todo ? box1(on) : null,
      h('button', { type: 'button', className: 'mName', ariaLabel: named(e), onclick: () => { shut(); c.show(e.n); } }, h('span', {}, e.title)), e.time ? h('em', {}, e.time) : null); return r; };
    pop(cell, h('div', { className: 'mDay' }, h('h3', {}, `${d.getMonth() + 1}월 ${d.getDate()}일 `, h('small', {}, `${'일월화수목금토'[d.getDay()]}요일`)), l.length ? l.map(row) : h('p', {}, '이날은 아무것도 없어요.')), () => { open = 0; document.querySelector('.mCell.sel')?.classList.remove('sel'); });
  }
  const room = el => { const g = el.querySelector('.mGrid'), cell = g?.firstChild; return cell?.clientHeight ? Math.max(1, Math.floor((cell.clientHeight - (c.narrow() ? 21 : 26)) / (c.narrow() ? 19.5 : 22))) : most; };
  const size = new ResizeObserver(l => { const el = l[0].target; if (el.isConnected && el.classList.contains('month') && room(el) !== most) draw(el); });
  function draw(el) {
    const now = c.month(), y = now.getFullYear(), m = now.getMonth(), days = Month.cells(y, m), last = days.at(-1), by = gather(days[0], new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1)), today = Month.key(new Date()), hide = c.hide(), top = el.scrollTop;
    const go = d => { shut(); c.go(d ? new Date(y, m + d, 1) : new Date()); };
    const head = h('div', { className: 'mHead' }, h('b', { ariaLive: 'polite' }, `${y}년 ${m + 1}월`), ib('Left', '이전 달', () => go(-1)), toNow(() => go(0)), ib('Right', '다음 달', () => go(1)), h('span', { className: 'mKinds' }, Kinds.filter(k => k[0] !== 't' || c.useTodos()).map(([k, t, icon]) => h('button', { type: 'button', className: 'mKind' + (hide.includes(k) ? ' off' : ''), ariaPressed: String(!hide.includes(k)), title: t + (hide.includes(k) ? ' 보이기' : ' 숨기기'), onclick: () => c.hide(hide.includes(k) ? hide.replace(k, '') : hide + k) }, icon(), t))));
    const grid = h('div', { className: 'mGrid', style: `--rows:${days.length / 7}` });
    const fill = () => grid.replaceChildren(...days.map(d => { const k = Month.key(d), l = by.get(k) || [], fit = l.length > most ? Math.max(0, most - 1) : l.length, w = d.getDay();
      return h('div', { className: 'mCell' + (d.getMonth() !== m ? ' out' : '') + (k === open ? ' sel' : ''), 'data-day': k, role: 'button', tabIndex: 0, ariaLabel: `${d.getMonth() + 1}월 ${d.getDate()}일, ${l.length}개`, onclick: () => show(d, l), onkeydown: e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); show(d, l); } } },
        h('b', { className: (k === today ? 'now ' : '') + (w ? w === 6 ? 'sat' : '' : 'sun') }, d.getDate()), l.slice(0, fit).map(line), l.length > fit ? h('small', {}, `+${l.length - fit}` + (c.narrow() ? '' : '개 더')) : null); }));
    el.className = 'list month'; fill(); el.replaceChildren(head, h('div', { className: 'mDows', ariaHidden: 'true' }, [...'일월화수목금토'].map((t, i) => h('span', { className: i ? i === 6 ? 'sat' : '' : 'sun' }, t))), grid);
    const r = room(el); if (r !== most) { most = r; fill(); } el.scrollTop = top; size.disconnect(); size.observe(el);
    // 옆으로 밀어서 달 넘기기(폰)
    let at = null; grid.ontouchstart = e => { at = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }; grid.ontouchend = e => { if (!at) return; const t = e.changedTouches[0], dx = t.clientX - at[0], dy = t.clientY - at[1]; at = null; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { e.preventDefault(); go(dx < 0 ? 1 : -1); } };
  }
  return { draw, open: d => document.querySelector(`.mCell[data-day="${Month.key(d)}"]`)?.click() };
}
