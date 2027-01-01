// 루틴 체크기: "싱크메모 루틴.json"을 읽는 규칙(Habit)과 화면(habitScreen). 형식은 docs-format.md "루틴", PC용은 src/Habit.cs, 폰의 위젯과 알림은 Habits.java
// 날짜는 모두 '2027-01-15' 같은 글이고, 기기의 시계를 따른다. 요일은 월 1 ... 일 7
const Habit = {
  W: ' 월화수목금토일', All: '1234567', Most: 60,
  // 유료 기능(사용자 결정): 새로 만드는 것은 세 개까지 무료. 이미 있는 것과 기록은 몇 개든 그대로 쓴다. Plus: 제한 없이 여는 구글 아이디(아이디는 적지 않고 해시만). PC용 Habit.Free, Habit.Plus와 같다
  Free: 3, Plus: ['f1385adfdd339f96eb3c50b6d9e02df4'],
  plus: async mail => !!mail && Habit.Plus.includes([...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('thync-plus:' + mail.toLowerCase())))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32)),
  day: (d = new Date()) => `${d.getFullYear()}-${Alarm.two(d.getMonth() + 1)}-${Alarm.two(d.getDate())}`,
  num: s => Date.UTC(s.slice(0, 4), s.slice(5, 7) - 1, s.slice(8)) / 864e5, from: n => new Date(n * 864e5).toISOString().slice(0, 10),
  add: (s, n) => Habit.from(Habit.num(s) + n), dow: s => (Habit.num(s) + 3) % 7 + 1, real: s => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Habit.num(s)) && Habit.from(Habit.num(s)) === s,
  text: (s, now = Habit.day()) => (s.slice(0, 4) === now.slice(0, 4) ? '' : s.slice(0, 4) + '년 ') + `${+s.slice(5, 7)}월 ${+s.slice(8)}일`,
  clock: t => Alarm.clock(new Date(2000, 0, 1, t.slice(0, 2), t.slice(3))), time: t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t),
  days: d => d === Habit.All ? '매일' : [...d].map(k => Habit.W[k]).join(', '),
  // 한 줄: 이름, 이모티콘, 색, 하는 요일(바뀐 날마다), 알람, 차례. 읽을 수 없으면 null
  read(id, v) {
    const p = String(v ?? '').split('\n'), days = (p[3] || '').split(',').map(x => x.split('=')).filter(x => Habit.real(x[0]) && /^[1-7]+$/.test(x[1] || '')).sort((a, b) => a[0] < b[0] ? -1 : 1); if (!p[0].trim() || !days.length) return null;
    return { id, name: p[0], icon: p[1] || '', color: p[2] || 'yellow', days, alarm: Habit.time(p[4]) ? p[4] : '', at: parseFloat(p[5]) || 0, start: days[0][0], done: new Set() };
  },
  write: x => [x.name, x.icon, x.color, x.days.map(d => d.join('=')).join(','), x.alarm, x.at].join('\n'),
  // 파일 하나를 루틴들로. 차례대로, 체크한 날(done)과 미룬 알람(z)까지
  all(map) {
    const m = new Map(); for (const [k, v] of Object.entries(map)) if (k.startsWith('h:')) { const x = Habit.read(k.slice(2), v); if (x) m.set(x.id, x); }
    for (const [k, v] of Object.entries(map)) { const i = k.indexOf(' '); if (i < 1 || k.startsWith('h:')) continue; if (k.startsWith('z ')) { const x = m.get(k.slice(2)); if (x) x.z = v; } else if (v === '1' && Habit.real(k.slice(i + 1))) m.get(k.slice(0, i))?.done.add(k.slice(i + 1)); }
    return [...m.values()].sort((a, b) => a.at - b.at || (a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : 1));
  },
  set: (x, s) => { let d = ''; for (const [at, w] of x.days) if (at <= s) d = w; return d; }, now: x => x.days.at(-1)[1],
  on: (x, s) => Habit.set(x, s).includes(Habit.dow(s)), did: (x, s) => s >= x.start && x.done.has(s), plan: (x, s) => s >= x.start && (Habit.on(x, s) || x.done.has(s)),   // 쉬는 날에 한 것은 하는 날로 친다
  // from부터 to까지 [하는 날, 한 날]
  count(x, from, to) { let p = 0, k = 0; for (let n = Habit.num(from < x.start ? x.start : from), e = Habit.num(to); n <= e; n++) { const s = Habit.from(n); if (Habit.plan(x, s)) { p++; if (x.done.has(s)) k++; } } return [p, k]; },
  // 지금 이어서, 가장 길게, 지난 이어짐 가운데 가장 길게. 쉬는 날은 끊지 않고, 오늘은 아직 안 했어도 끊지 않는다
  runs(x, today) { let c = 0, best = 0, old = 0; for (let n = Habit.num(x.start), e = Habit.num(today); n <= e; n++) { const s = Habit.from(n); if (!Habit.plan(x, s)) continue; if (x.done.has(s)) best = Math.max(best, ++c); else if (n < e) { old = Math.max(old, c); c = 0; } } return [c, best, old]; },
  // 매일 하는 루틴은 "연속 8일", 요일을 고른 루틴은 "연속 8번"
  unit: x => x.days.every(d => d[1] === Habit.All) ? '일' : '번', streak: (x, n) => `연속 ${n}${Habit.unit(x)}`,
  // 알람에 적는 한마디(사용자 결정: 이어 온 것을 놓치고 싶지 않게)
  Marks: [7, 30, 50, 100, 200, 300, 365, 500, 700, 1000],   // 최고 기록은 끊긴 적이 있는 기록을 처음 넘기는 날 하루만 알리고, 첫 이어가기에서는 이 날들만 알린다
  cheer(x, today) {
    const [run, best, old] = Habit.runs(x, today); if (!run) return best ? '오늘부터 다시 시작해 볼까요?' : '오늘부터 시작해 볼까요?';
    return run < 2 ? '시작이 좋아요. 오늘도 이어가 볼까요?' : run !== old && Habit.Marks.includes(run + 1) ? `오늘 하면 ${Habit.streak(x, run + 1)}이에요!` : `${Habit.streak(x, run)}째예요. ` + (run === old ? '오늘 하면 최고 기록이에요!' : '오늘도 놓치지 마세요!');
  },
  // 여러 루틴이 함께 울릴 때의 한마디 하나: 기록이 되는 루틴, 가장 길게 이어 온 루틴, 모두 처음이거나 끊긴 것 차례
  crowd(list, today) {
    const l = list.map(x => { const [run, best, old] = Habit.runs(x, today); return { x, run, best, mark: run > 1 && (run === old || Habit.Marks.includes(run + 1)) }; }).sort((a, b) => b.mark - a.mark || b.run - a.run), { x, run } = l[0];
    return list.length < 2 || run === 1 ? Habit.cheer(x, today) : run ? x.name + (Habit.cheer(x, today)[0] === '오' ? ', ' : ' ') + Habit.cheer(x, today) : l.some(k => k.best) ? '오늘부터 다시 시작해 볼까요?' : '오늘부터 시작해 볼까요?';
  },
  long: (x, today) => Math.max(1, Habit.num(today) - Habit.num(x.start) + 1), pct: (k, p) => p ? Math.round(k / p * 100) : 0,
  // ---- 통계 ---- PC용 src/Habit.cs의 Total, Goal, Versus, Soon과 같은 답이어야 한다(test/habit-same.json)
  wait: (x, t) => Habit.plan(x, t) && !x.done.has(t),   // 오늘 것을 아직 안 했다. 빠뜨린 것이 아니므로 비율에서는 오늘을 뺀다
  total(x, t) { const [p, k] = Habit.count(x, x.start, t), d = Habit.long(x, t), n = p - Habit.wait(x, t); return { p: n, k, d, pct: Habit.pct(k, n), all: p === d }; },
  Goals: [7, 30, 100, 200, 365, 500, 700, 1000, 2000, 3000],
  // 다음 목표: 보여 줄 다섯 개, 그 가운데 다음 것, 제목, 남은 것. 끊긴 뒤에는 지난 최고 기록을 넘는 것부터 말한다
  goal(x, t) {
    const [run, best] = Habit.runs(x, t), G = Habit.Goals, u = Habit.unit(x), i = Math.max(0, G.findIndex(g => g > best)), from = Math.min(Math.max(0, i - 2), G.length - 5), next = best >= G.at(-1) ? 0 : G[i], list = next ? G.slice(from, from + 5) : G.slice(-5);
    return best >= 7 && run < best ? { list, next, run, best, a: `최고 기록은 연속 ${best}${u}`, b: `${best - run + 1}${u} 더 하면 새 기록` } : next ? { list, next, run, best, a: `다음 목표는 연속 ${next}${u}`, b: `${next - run}${u} 남았어요` } : { list, next, run, best, a: `연속 ${run}${u}째 이어 가고 있어요`, b: '모두 해냈어요' };
  },
  month: (s, n) => { const d = new Date(Date.UTC(s.slice(0, 4), s.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 10); },
  // 지난달 이맘때와 견준 말. 지난달 첫 주에는 시작했어야 견준다
  versus(x, t) {
    const e = Habit.wait(x, t) ? Habit.add(t, -1) : t, a = Habit.month(t, 0), b = Habit.month(t, -1); if (x.start > Habit.add(b, 6)) return '다음 달부터 지난달과 견줘서 보여 드려요.'; if (e < a) return '새 달이 시작됐어요. 이번 달도 이어가 볼까요?';
    const end = Habit.add(a, -1), same = b.slice(0, 8) + e.slice(8), n = Habit.count(x, a, e)[1] - Habit.count(x, b, same < end ? same : end)[1]; return n ? `지난달 이맘때보다 ${Math.abs(n)}번 ${n > 0 ? '더' : '덜'} 했어요.` : '지난달 이맘때와 똑같이 했어요.';
  },
  // 기록이 두 주가 안 되면 요일과 달의 그래프 대신 언제부터 보이는지 적는다: [요일, 지난달과 견주기]
  soon(x) { const a = Habit.add(x.start, 13), b = Habit.month(x.start, +x.start.slice(8) <= 7 ? 1 : 2); return [a, b > a ? b : a]; },
  next: (x, today) => { for (let i = 1; i < 8; i++) if (Habit.now(x).includes(Habit.dow(Habit.add(today, i)))) return Habit.add(today, i); },
  // 오늘 울릴 시각. 이미 했거나 쉬는 날이거나 오늘은 닫았으면 null. 그날 못 본 것은 밤 12시가 지나면 없던 것으로 한다
  rings(x, now = new Date()) { const s = Habit.day(now); if (!x.alarm || !Habit.plan(x, s) || Habit.did(x, s)) return null; const z = x.z?.startsWith(s + ' ') ? x.z.slice(11) : ''; return z === 'off' ? null : Alarm.get(s + ' ' + (Habit.time(z) ? z : x.alarm)); },
  later(now = new Date()) { const t = new Date(+now + 6e5), s = Habit.day(now); return Habit.day(t) === s ? Alarm.put(t) : s + ' off'; },
  face: v => { try { return v ? String.fromCodePoint(...v.split('-').map(h => parseInt(h, 16))) + (v.includes('-') ? '' : '\uFE0F') : ''; } catch { return ''; } },
  // 처음 시작하는 사람에게만 한 번 넣는 예시(사용자 결정). ID가 정해져 있어 두 기기가 함께 넣어도 한 벌이고, start 표시가 있는 파일에는 다시 넣지 않아 지운 것이 되살아나지 않는다. PC용 Habit.Examples와 같다
  examples: (today = Habit.day()) => ({ start: '1', ...Object.fromEntries([['물 마시기', '1f4a7', 'sky', '1234567'], ['영어공부', '1f524', 'blue', '1234567'], ['운동', '1f3c3', 'yellow', '135']].map(([n, i, c, d], k) => ['h:e0000' + (k + 1), [n, i, c, today + '=' + d, '', k + 1].join('\n')])) }), example: k => /^h:e0000[1-3]$/.test(k),
  id: () => [...crypto.getRandomValues(new Uint8Array(3))].map(b => b.toString(16).padStart(2, '0')).join('')
};

// 화면 셋: 오늘, 한 달, 통계. 루틴을 누르면 오른쪽 칸(좁은 화면에서는 그 위)에 그 루틴만 나온다
function habitScreen({ h, svg, ib, box, sure, menu, palette, toast, emojiBox, work, store, redraw, pane, mail }) {
  let tab = 'today', month = '', day = '', who = null, seen = '';   // month: '2027-01', day: 한 달에서 고른 날, who: 고른 루틴의 ID
  const Tabs = { today: '오늘', month: '한 달', stats: '통계' }, hue = x => COLORS.find(c => c[0] === x.color) || COLORS[0], list = () => store().habits, get = id => list().find(x => x.id === id), T = () => Habit.day();
  const tint = x => { const c = hue(x); return `--b:${c[2]};--t:${c[3]};--c:${c[4]}`; }, tick = s => h('span', { className: 'hTick', html: svg('Check', s) }), face = x => h('span', { className: 'hFace' }, Habit.face(x.icon) || '✔');
  const put = o => work(async () => { await store().setHabits(o); return true; });
  const check = (x, s, v = !x.done.has(s)) => put({ [x.id + ' ' + s]: v ? '1' : '0' });
  const pick = id => { who = id; redraw(); pane(); }, dowName = s => Habit.W[Habit.dow(s)];
  const plans = s => list().filter(x => Habit.plan(x, s)), left = () => { const l = plans(T()); return [l.filter(x => x.done.has(T())).length, l.length]; };
  const mText = m => `${m.slice(0, 4)}년 ${+m.slice(5)}월`, mAdd = (m, n) => { const d = new Date(Date.UTC(m.slice(0, 4), m.slice(5) - 1 + n, 1)); return d.toISOString().slice(0, 7); }, mLast = m => Habit.add(mAdd(m, 1) + '-01', -1), mNow = () => T().slice(0, 7);
  const first = () => list().reduce((a, x) => x.start < a ? x.start : a, T()).slice(0, 7), min = (a, b) => a < b ? a : b;
  // 화살표는 늘 보인다. 시작하기 전 달과 앞으로 올 달도 넘겨 본다
  const nav = (m, go) => h('div', { className: 'hNav' }, ib('Left', '이전 달', () => go(mAdd(m, -1))), h('b', {}, mText(m)), ib('Right', '다음 달', () => go(mAdd(m, 1))));
  // 달력의 칸. 왼쪽 메뉴의 달력처럼 일요일부터
  const cells = (m, one) => { const a = m + '-01', gap = Habit.dow(a) % 7, r = [...'일월화수목금토'].map((w, i) => h('small', { className: ['sun', , , , , , 'sat'][i] || '' }, w)); for (let i = 0; i < gap; i++) r.push(h('i', {})); for (let s = a; s <= mLast(m); s = Habit.add(s, 1)) r.push(one(s)); return r; };
  const dayCls = s => ({ 7: ' sun', 6: ' sat' })[Habit.dow(s)] || '';

  // ---- 오늘 ----
  function stamp(x) { const k = x.done.has(T()); return h('button', { type: 'button', className: 'hStamp' + (k ? ' yes' : ''), ariaPressed: String(k), ariaLabel: `${x.name} ${k ? '체크 빼기' : '체크하기'}`, onclick: e => { e.stopPropagation(); check(x, T()); } }, k ? tick(26) : '체크'); }
  function card(x) {
    const t = T(), on = Habit.plan(x, t), [run] = Habit.runs(x, t), mon = Habit.add(t, 1 - Habit.dow(t));
    const chain = h('div', { className: 'hChain' }, [0, 1, 2, 3, 4, 5, 6].map(i => { const s = Habit.add(mon, i), k = Habit.did(x, s), rest = s < x.start || !Habit.plan(x, s); return h('div', { className: s === t ? 'now' : '' }, h('i', { className: (k ? 'yes' : rest ? 'rest' : '') + (s > t ? ' far' : '') }, k ? tick(11) : null), h('small', {}, dowName(s))); }));
    return h('div', { className: 'hCard' + (who === x.id ? ' on' : '') + (on ? '' : ' off'), style: tint(x), role: 'button', tabIndex: 0, ariaLabel: x.name + ' 기록 보기', onclick: () => pick(x.id), onkeydown: e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(x.id); } }, oncontextmenu: e => more(e, x) },
      h('header', {}, face(x), h('b', {}, x.name), x.alarm ? h('span', { className: 'hBell', title: `${Habit.clock(x.alarm)}에 알려요`, html: svg('Bell', 15) }) : null),
      h('div', { className: 'hBody' }, h('div', {}, h('b', {}, on ? Habit.streak(x, run) : '쉬는 날'), h('small', {}, on ? run ? '빠지지 않고 했어요' : '오늘부터 시작해요' : `다음은 ${dowName(Habit.next(x, t))}요일`)), on ? stamp(x) : null), chain);
  }
  function today() {
    const [k, n] = left(), t = T();
    return [h('div', { className: 'hBar' }, h('div', {}, h('b', {}, !n ? '오늘은 쉬는 날이에요' : k === n ? `오늘 ${n}개를 모두 했어요` : `오늘 ${n}개 가운데 ${k}개 했어요`), h('span', {}, `${Habit.text(t, t)} ${dowName(t)}요일`)), h('div', { className: 'hRate' }, h('i', { style: `width:${Habit.pct(k, n)}%` }))), h('div', { className: 'hCards' }, list().map(card))];
  }

  // ---- 한 달 ----
  function monthView() {
    const m = month || mNow(), t = T(), end = min(mLast(m), t), l = list(); if (!day || day.slice(0, 7) !== m) day = m === mNow() ? t : '';
    const one = s => {
      const p = s > t ? [] : plans(s), k = p.filter(x => x.done.has(s)), dots = k.length > 6 ? k.slice(0, 5) : k;
      return h('button', { type: 'button', disabled: s > t, className: 'hDay' + dayCls(s) + (s === t ? ' now' : '') + (s === day ? ' on' : '') + (p.length && k.length === p.length ? ' full' : ''), ariaLabel: `${Habit.text(s, t)}, ${p.length}개 중 ${k.length}개`, onclick: () => { day = s; redraw(); } }, h('span', {}, +s.slice(8)), h('div', {}, dots.map(x => h('u', { style: tint(x) })), k.length > 6 ? h('q', {}, '+' + (k.length - 5)) : null));
    };
    const p = day ? plans(day) : [], rest = day ? l.filter(x => day >= x.start && !p.includes(x)) : [];
    const line = x => { const k = x.done.has(day); return h('button', { type: 'button', style: tint(x), ariaPressed: String(k), onclick: () => check(x, day) }, h('i', { className: 'hTap' + (k ? ' yes' : '') }, k ? tick(15) : null), face(x), h('span', {}, x.name)); };
    return [nav(m, v => { month = v; day = ''; redraw(); }), h('div', { className: 'hCal' }, cells(m, one)),
      day ? h('section', { className: 'hList' }, h('header', {}, h('b', {}, `${Habit.text(day, t)} ${dowName(day)}요일`), h('span', {}, p.length ? `${p.length}개 중 ${p.filter(x => x.done.has(day)).length}개` : rest.length ? '쉬는 날' : '루틴을 시작하기 전')), h('div', {}, p.map(line)), rest.length ? [h('small', {}, '쉬는 날인 루틴'), h('div', { className: 'rest' }, rest.map(line))] : null) : h('p', { className: 'hTip' }, m > mNow() ? '아직 오지 않은 달이에요.' : '날짜를 누르면 그날 한 것이 나와요.'),
      h('p', { className: 'hTip left' }, `${+m.slice(5)}월에 한 횟수`), h('div', { className: 'hKeys' }, l.map(x => h('button', { type: 'button', style: tint(x), onclick: () => pick(x.id) }, h('u', {}), h('span', {}, x.name), h('b', {}, Habit.count(x, m + '-01', end)[1] + '번'))))];
  }

  // ---- 통계 ----
  let paneYear = '';
  function stats() {
    const t = T(), l = list(), all = l.map(x => [x, Habit.total(x, t)]), p = all.reduce((a, x) => a + x[1].p, 0), k = all.reduce((a, x) => a + x[1].k, 0); let full = 0;
    for (let s = first() + '-01'; s <= t; s = Habit.add(s, 1)) { const q = plans(s); if (q.length && q.every(x => x.done.has(s))) full++; }
    const best = all.filter(x => x[1].k).sort((a, b) => b[1].pct - a[1].pct || b[1].k - a[1].k)[0]?.[0], cell = (a, b) => h('div', {}, h('span', {}, a), h('b', {}, b));
    return [h('div', { className: 'hSum' }, cell('지금까지 체크', k + '번'), cell('해낸 비율', Habit.pct(k, p) + '%'), cell('그날 것을 다 한 날', full + '일'), cell('가장 잘 지킨 루틴', best ? `${Habit.face(best.icon)} ${best.name}` : '아직 없어요')),
      h('div', { className: 'hStats' }, all.map(([x, r]) => h('button', { type: 'button', className: who === x.id ? 'on' : '', style: tint(x), onclick: () => pick(x.id) }, h('div', {}, face(x), h('b', {}, x.name), h('em', {}, r.p ? r.pct + '%' : '')), h('p', { className: 'hRate' }, h('i', { style: `width:${r.pct}%` })), h('div', {}, h('span', {}, !r.p ? Habit.plan(x, t) ? '오늘이 첫날이에요' : '아직 하는 날이 안 왔어요' : [r.all ? `총 ${r.p}일 중 ` : `총 ${r.d}일, 하는 날 ${r.p}일 중 `, h('b', {}, r.k + '번')]), h('span', {}, Habit.text(x.start, t) + '부터')))))];
  }

  // ---- 루틴 하나 ----
  let paneMonth = '', paneWas = null;
  function one(x, back) {
    const t = T(), c = tint(x); if (paneWas !== x.id + tab) { paneWas = x.id + tab; paneYear = ''; paneMonth = tab === 'month' ? month : ''; } const m = paneMonth || mNow();
    const head = h('div', { className: 'head hHead' }, h('button', { type: 'button', className: 'hBack', onclick: back, ariaLabel: '닫기' }, h('span', { html: svg('Left', 18) }), tab === 'stats' ? '통계' : '루틴'), h('b', {}), ib('More', '루틴 메뉴', e => more(e, x)), ib('Close', '닫기', back, 'hShut'));
    const cell = (a, b) => h('div', {}, h('span', {}, a), h('b', {}, b)), [run, best] = Habit.runs(x, t), name = sub => h('div', { className: 'hWho' }, face(x), h('div', {}, h('h2', {}, x.name), h('small', {}, sub)));
    if (tab === 'stats') {
      const r = Habit.total(x, t), U = Habit.unit(x), now = Habit.now(x), wait = Habit.wait(x, t), wk = [1, 2, 3, 4, 5, 6, 7].map(w => [w, 0, 0]), ms = new Map();
      for (let s = x.start; s <= t; s = Habit.add(s, 1)) if (Habit.plan(x, s) && !(wait && s === t)) { const k = x.done.has(s), w = wk[Habit.dow(s) - 1], q = s.slice(0, 7), y = ms.get(q) || [0, 0]; w[1]++; y[0]++; if (k) { w[2]++; y[1]++; } ms.set(q, y); }
      const big = r.p ? [h('div', {}, r.all ? ['총 ', h('b', {}, r.p + '일'), ' 가운데'] : [`총 ${r.d}일, 하는 날 `, h('b', {}, r.p + '일'), ' 가운데'], h('br'), h('strong', {}, r.k + '번'), ' 했어요'), h('em', {}, r.pct + '%')]
        : wait ? [h('div', {}, '오늘이 ', h('b', {}, '첫날'), '이에요', h('br'), h('strong', { className: 'ask' }, '첫 동그라미를 찍어 볼까요?')), stamp(x)] : [h('div', {}, '오늘은 쉬는 날이에요', h('br'), h('strong', { className: 'ask' }, `${dowName(Habit.next(x, t))}요일부터 시작해요`))];
      // 다음 목표: 해낸 것은 체크, 다음 것은 테두리가 차오른다
      const g = Habit.goal(x, t), goals = h('section', { className: 'hBox' }, h('header', {}, h('b', {}, g.a), h('span', {}, g.b)), h('div', { className: 'hGoals' }, g.list.map(n => h('div', { className: g.best >= n ? 'yes' : n === g.next ? 'now' : '', style: n === g.next ? `--p:${g.run / n * 100}%` : '' }, h('i', {}, g.best >= n ? tick(20) : h('u', {}, n)), h('span', {}, n + U + (g.best >= n ? ' 해냄' : ''))))));
      // 한 해 기록판: 한 달이 한 줄
      const Y = paneYear || t.slice(0, 4), Y0 = x.start.slice(0, 4), cellY = s => { const y = Habit.did(x, s), c = y ? 'y' : s < x.start ? 'p' : s >= t ? (s === t ? Habit.plan(x, s) : now.includes(Habit.dow(s))) ? 'f' : 'r' : Habit.plan(x, s) ? 'm' : 'r'; return h('i', { className: c + (s === t ? ' t' : ''), title: s < x.start || s > t ? '' : `${Habit.text(s, t)} ${y ? '했어요' : c === 'm' ? '빠졌어요' : c === 'r' ? '쉬는 날' : '아직 안 했어요'}` }); };
      const board = h('div', { className: 'hYear', role: 'img', ariaLabel: `${Y}년에 ${Habit.count(x, Y + '-01-01', min(Y + '-12-31', t))[1]}번 했어요` }, h('span', {}), [...Array(31)].map((_, i) => h('small', {}, (i + 1) % 5 === 0 || !i ? i + 1 : '')), [...Array(12)].map((_, q) => { const m = `${Y}-${Alarm.two(q + 1)}`; return [h('span', { className: m === mNow() ? 'on' : '' }, q + 1 + '월'), ...[...Array(31)].map((_, i) => { const s = `${m}-${Alarm.two(i + 1)}`; return Habit.real(s) ? cellY(s) : h('b', {}); })]; }).flat());
      const turn = n => () => { paneYear = String(+Y + n); pane(); }, key = (c, t) => h('span', {}, h('i', { className: c }), t);
      const year = [h('div', { className: 'hYTop' }, h('h3', {}, Y + '년 기록판'), Y0 < t.slice(0, 4) ? [ib('Left', '이전 해', turn(-1), Y > Y0 ? '' : 'no'), ib('Right', '다음 해', turn(1), Y < t.slice(0, 4) ? '' : 'no')] : null), board, h('p', { className: 'hSay hKey' }, key('y', '한 날'), key('m', '빠진 날'), U === '번' ? key('r', '쉬는 날') : null, key('f', '앞으로 채울 날'))];
      const some = wk.filter(w => w[1]), good = [...some].sort((a, b) => b[2] / b[1] - a[2] / a[1])[0], bad = [...some].sort((a, b) => a[2] / a[1] - b[2] / b[1])[0], say = some.length < 2 ? '' : good[2] / good[1] === bad[2] / bad[1] ? '요일마다 고르게 하고 있어요.' : `${Habit.W[good[0]]}요일에 가장 잘하고, ${Habit.W[bad[0]]}요일에 가장 자주 빠져요.`;
      const [s1, s2] = Habit.soon(x), line = (a, b) => h('p', {}, h('span', {}, a), h('small', {}, Habit.text(b, t) + '부터'));
      const more = r.d < 14 ? h('section', { className: 'hBox hSoon' }, h('b', {}, '기록이 쌓이면 보여 드려요'), line('어느 요일에 잘하는지', s1), line('지난달보다 얼마나 더 했는지', s2))
        : h('div', { className: 'hTwo' }, h('div', {}, h('h3', {}, '요일마다'), h('div', { className: 'hWeek' }, wk.map(([w, p, k]) => { const not = now.includes(String(w)) ? '아직' : '쉼'; return h('div', { title: p ? `${p}일 중 ${k}번` : not === '쉼' ? '쉬는 날' : '아직 기록이 없어요' }, h('em', {}, p ? Habit.pct(k, p) + '%' : not), h('p', {}, h('i', { style: `height:${Habit.pct(k, p)}%` })), h('span', {}, Habit.W[w])); })), h('p', { className: 'hSay' }, say)),
          h('div', {}, h('h3', {}, '달마다'), h('div', { className: 'hMonths' }, [...ms].slice(-12).reverse().map(([q, [p, k]]) => h('div', {}, h('span', {}, (q.slice(0, 4) === t.slice(0, 4) ? '' : q.slice(2, 4) + '년 ') + +q.slice(5) + '월'), h('p', { className: 'hRate' }, h('i', { style: `width:${Habit.pct(k, p)}%` })), h('b', {}, `${p}일 중 ${k}번`)))), h('p', { className: 'hSay' }, Habit.versus(x, t))));
      return [head, h('div', { className: 'body hOne', style: c }, name(r.d === 1 ? '오늘 시작했어요' : `${Habit.text(x.start, t)}에 등록, 오늘로 ${r.d}일째`), h('div', { className: 'hBig' }, big), goals, h('div', { className: 'hThree' }, cell('지금 연속', run + U), cell('최고 연속', best + U), cell('빠진 날', r.p - r.k + '일')), year, more)];
    }
    const [p, k] = Habit.count(x, m + '-01', min(mLast(m), t)), days = Habit.now(x);
    const cell1 = s => { const y = Habit.did(x, s), off = s < x.start || s > t; return h('button', { type: 'button', disabled: off, className: 'hDot' + dayCls(s) + (y ? ' yes' : !Habit.plan(x, s) && s <= t || !Habit.on(x, s) ? ' rest' : '') + (off ? ' far' : '') + (s === t ? ' now' : ''), ariaPressed: String(y), ariaLabel: `${Habit.text(s, t)} ${y ? '했어요' : '안 했어요'}`, onclick: () => check(x, s) }, +s.slice(8)); };
    const time = h('input', { type: 'time', value: x.alarm || '21:00', hidden: !x.alarm, ariaLabel: '알람 시간', onchange: e => { const v = e.target.value.slice(0, 5); if (Habit.time(v) && v !== x.alarm) save(x, { alarm: v }); } });
    return [head, h('div', { className: 'body hOne', style: c }, name(`${Habit.text(x.start, t)}부터 ${Habit.days(days)}`), h('div', { className: 'hThree' }, cell('지금 연속', run + Habit.unit(x)), cell(m === mNow() ? '이번 달' : +m.slice(5) + '월', `${k} / ${p}번`), cell('최고 연속', best + Habit.unit(x))),
      nav(m, v => { paneMonth = v; pane(); }), h('div', { className: 'hCal round' }, cells(m, cell1)), h('p', { className: 'hSay' }, '빠뜨린 날은 날짜를 눌러 체크할 수 있어요.'),
      h('div', { className: 'hSet' }, h('span', {}, '하는 요일'), chips(days, d => save(x, { set: d }))),
      h('div', { className: 'hSet' }, h('span', {}, '알람'), h('div', { className: 'hTime' }, time, h('small', {}, x.alarm ? '이미 체크한 날은 안 울려요' : '꺼져 있어요')), h('button', { type: 'button', className: 'hSwitch' + (x.alarm ? ' on' : ''), role: 'switch', ariaChecked: String(!!x.alarm), ariaLabel: '알람', onclick: () => save(x, { alarm: x.alarm ? '' : time.value.slice(0, 5) || '21:00' }) })))];
  }
  function chips(now, go) {   // 하는 요일. 하나는 남긴다
    return h('div', { className: 'hDows', role: 'group', ariaLabel: '하는 요일' }, [1, 2, 3, 4, 5, 6, 7].map(w => h('button', { type: 'button', className: now.includes(w) ? 'on' : '', ariaPressed: String(now.includes(w)), ariaLabel: Habit.W[w] + '요일', onclick: () => { const d = now.includes(w) ? now.replace(w, '') : [...now + w].sort().join(''); if (!d) return toast('하는 요일이 하루는 있어야 해요.'); go(d); } }, Habit.W[w])));
  }

  // ---- 더하기, 고치기, 지우기 ----
  // some: { name, icon, color, set(요일), alarm, at }. 요일을 바꾸면 오늘부터 그렇게 세고 지난 기록은 그대로 둔다
  function save(x, some) {
    const t = T(), y = { ...x, ...some }, o = {}; if (some.set && some.set !== Habit.now(x)) y.days = [...x.days.filter(d => d[0] < t), [x.start > t ? x.start : t, some.set]];
    o['h:' + x.id] = Habit.write(y); if (y.alarm && (!('z' in y) || y.alarm !== x.alarm)) { const passed = y.alarm <= Alarm.put(new Date()).slice(11); if (passed || x.z) o['z ' + x.id] = passed ? t + ' off' : ''; }   // 이미 지난 시간으로 맞추면 오늘은 울리지 않는다
    if (y.alarm && !x.alarm) askRing(); return put(o);
  }
  const askRing = () => { if (CONFIG.app) { if (!CONFIG.demo && window.Phone && !Phone.canRing()) Phone.askRing(); } else if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => { }); };
  const Starts = ['yellow', 'green', 'blue', 'pink', 'purple', 'orange', 'teal', 'lime', 'rose', 'sky'];
  async function edit(x) {
    if (!x && list().length >= Habit.Free && !await Habit.plus(mail())) return box('네 번째 루틴부터는 유료 기능이에요', h('p', {}, '루틴은 3개까지 무료로 쓸 수 있어요.', h('br'), '결제는 아직 준비 중이라 지금은 더 추가할 수 없어요. 준비되면 알려 드릴게요.', h('br'), h('br'), '이미 만든 루틴과 기록은 그대로 쓸 수 있어요.'), [['확인', true, 1]]);
    if (!x && list().length >= Habit.Most) return toast(`루틴은 ${Habit.Most}개까지 만들 수 있어요.`);
    let icon = x ? x.icon : '', color = x ? x.color : Starts.find(c => !list().some(y => y.color === c)) || 'yellow', days = x ? Habit.now(x) : Habit.All;
    const name = h('input', { value: x?.name || '', maxLength: 30, autocomplete: 'off', placeholder: '예: 영어공부' }), look = h('div', { className: 'hLook' }), dows = h('div', {}), on = h('input', { type: 'checkbox', checked: !!x?.alarm, onchange: () => { time.hidden = !on.checked; } }), time = h('input', { type: 'time', value: x?.alarm || '21:00', hidden: !x?.alarm, ariaLabel: '알람 시간' });
    const draw = () => {
      look.replaceChildren(h('button', { type: 'button', className: 'btn', ariaLabel: '이모티콘 고르기', onclick: () => emojiBox('이모티콘 고르기', f => { icon = f ? f.name : ''; draw(); }, true, icon) }, h('span', { className: 'hFace' }, Habit.face(icon) || '🙂'), icon ? '바꾸기' : '고르기'), h('button', { type: 'button', className: 'btn', ariaLabel: '색 고르기', onclick: e => menu(e, [palette(color, c => { color = c; draw(); })]) }, h('i', { style: `background:${(COLORS.find(c => c[0] === color) || COLORS[0])[3]}` }), '색 바꾸기'));
      dows.replaceChildren(chips(days, d => { days = d; draw(); }));
    }; draw();
    const r = await box(x ? '루틴 고치기' : '루틴 추가', h('div', { className: 'hForm' }, h('label', {}, '루틴 이름', name), h('label', {}, '이모티콘과 색'), look, h('label', {}, '하는 요일'), dows, h('label', { className: 'check' }, on, '알람 받기'), time, h('p', { className: 'tip' }, CONFIG.app ? '이미 체크한 날은 안 울려요. 앱을 닫아도 울려요.' : '이미 체크한 날은 안 울려요. 웹은 열려 있을 때만 울리고, PC용과 폰 앱은 닫아 두어도 울려요.')),
      [['취소', null], [x ? '저장' : '추가', () => { const n = name.value.replace(/\s+/g, ' ').trim(); if (!n) { toast('루틴의 이름을 적어 주세요.'); name.focus(); return; } const a = on.checked ? time.value.slice(0, 5) : ''; if (on.checked && !Habit.time(a)) { toast('알람 시간을 골라 주세요.'); return; } return { name: n, icon, color, alarm: a, set: days }; }, 1]]); if (!r) return;
    if (x) { const y = get(x.id); if (y) save(y, r); return; }
    const id = Habit.id(), at = Math.max(0, ...list().map(y => y.at)) + 1; if (await save({ id, days: [[T(), r.set]], start: T(), alarm: '', at, done: new Set() }, r)) toast('루틴을 추가했어요.');
  }
  function more(e, x) {
    const l = list(), i = l.indexOf(get(x.id)), swap = d => { const r = [...l]; [r[i], r[i + d]] = [r[i + d], r[i]]; put(Object.fromEntries(r.map((y, k) => [y, k + 1]).filter(([y, k]) => y.at !== k).map(([y, k]) => ['h:' + y.id, Habit.write({ ...y, at: k })]))); };
    menu(e, [['고치기', () => edit(get(x.id) || x)], i > 0 && ['앞으로 옮기기', () => swap(-1)], i < l.length - 1 && ['뒤로 옮기기', () => swap(1)], '-', ['지우기', async () => { if (!await sure(`'${x.name}' 루틴을 지울까요?`, '지금까지 체크한 기록도 함께 지워져요. 되돌릴 수 없어요.', '지우기')) return; if (who === x.id) who = null; await work(() => store().dropHabit(x.id)); pane(); }]].filter(Boolean));
  }

  function main(el, top) {
    const was = el.querySelector('.hMain')?.scrollTop || 0, key = tab + day + month; seen = T(); if (who && !get(who)) who = null;
    const tabs = h('div', { className: 'hTabs', role: 'tablist' }, Object.entries(Tabs).map(([k, t]) => h('button', { type: 'button', role: 'tab', ariaSelected: String(k === tab), className: k === tab ? 'on' : '', onclick: () => { tab = k; redraw(); pane(); } }, t)));
    const body = h('div', { className: 'list hMain' }, h('div', { className: 'hTop' }, tabs, h('button', { type: 'button', className: 'hAdd', onclick: () => edit() }, '+ ', h('span', {}, '루틴 '), '추가')),
      !list().length ? h('div', { className: 'none' }, '아직 루틴이 없어요.', h('br'), '노란 단추를 눌러 매일 하고 싶은 것을 하나 넣어 보세요.', h('br'), h('button', { type: 'button', className: 'btn hTry', onclick: () => put(Habit.examples()) }, '예시 세 가지 넣기')) : tab === 'today' ? today() : tab === 'month' ? monthView() : stats());
    el.replaceChildren(...top, body); if (el.hWas?.split('|')[0] === tab) body.scrollTop = was; el.hWas = tab + '|' + key;
  }
  return { main, one, check, get, left, more, edit, get who() { return who; }, set who(v) { who = v; }, set tab(v) { tab = v; }, old: () => !!seen && seen !== T() };
}
