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
  clock: t => Alarm.clock(new Date(2000, 0, 1, t.slice(0, 2), t.slice(3))), hm: t => `${+t.slice(0, 2) < 12 ? '오전' : '오후'} ${+t.slice(0, 2) % 12 || 12}:${t.slice(3)}`, time: t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t),
  days: d => d === Habit.All ? '매일' : [...d].map(k => Habit.W[k]).join(', '),
  // 한 줄: 이름, 이모티콘, 색, 하는 요일(바뀐 날마다), 알람, 차례. 읽을 수 없으면 null
  read(id, v) {
    const p = String(v ?? '').split('\n'), days = (p[3] || '').split(',').map(x => x.split('=')).filter(x => Habit.real(x[0]) && /^[1-7]+$/.test(x[1] || '')).sort((a, b) => a[0] < b[0] ? -1 : 1); if (!p[0].trim() || !days.length) return null;
    return { id, name: p[0], icon: p[1] || '', color: p[2] || 'yellow', days, alarm: Habit.time(p[4]) ? p[4] : '', at: parseFloat(p[5]) || 0, start: days[0][0], done: new Set(), unit: '', goal: 0, notes: new Map(), hide: false, life: [] };
  },
  write: x => [x.name, x.icon, x.color, x.days.map(d => d.join('=')).join(','), x.alarm, x.at].join('\n'),
  // 파일 하나를 루틴들로. 차례대로, 체크한 날(done)과 미룬 알람(z)까지
  all(map) {
    const m = new Map(); for (const [k, v] of Object.entries(map)) if (k.startsWith('h:')) { const x = Habit.read(k.slice(2), v); if (x) m.set(x.id, x); }
    for (const [k, v] of Object.entries(map)) { const i = k.indexOf(' '); if (i < 1 || k.startsWith('h:')) continue; if (k.startsWith('z ')) { const x = m.get(k.slice(2)); if (x) x.z = v; } else {
      const x = m.get(k.slice(0, i)), a = k.slice(i + 1); if (!x) continue; if (Habit.real(a)) { if (v === '1') x.done.add(a); continue; }
      if (a === 'u') { const [u, g = ''] = String(v).split('\n'); x.unit = u.trim(); x.goal = x.unit ? Habit.hun(g) : 0; }
      else if (a === 'v') x.hide = v === '0';   // 바탕화면 메모와 위젯에서 뺀 루틴
      else if (a === 's') x.life = String(v).split(',').map(d => d.split('=')).filter(d => Habit.real(d[0]) && /^[sdg]$/.test(d[1])).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);   // 멈춘 날(s), 이룬 날(d), 다시 시작한 날(g)
      else if (a[0] === 'n' && a[11] === ' ' && Habit.real(a.slice(1, 11)) && v) { const d = a.slice(1, 11), [n, w = '', c] = String(v).split('\n'), l = x.notes.get(d) || [], at = a.slice(12, 14) + ':' + a.slice(14, 16); l.push({ key: k, at: Habit.time(c) ? c : Habit.time(at) ? at : '', n: Habit.hun(n), memo: w.trim() }); x.notes.set(d, l); }
    } }
    for (const x of m.values()) { for (const s of x.done) if (s < x.start) x.done.delete(s); for (const s of x.notes.keys()) if (s < x.start) x.notes.delete(s); }   // 시작한 날을 늦추면 그 앞의 기록은 파일에만 남는다
    for (const x of m.values()) for (const l of x.notes.values()) l.sort((a, b) => (a.at || '99') < (b.at || '99') ? -1 : (a.at || '99') > (b.at || '99') ? 1 : a.key < b.key ? -1 : 1);
    return [...m.values()].sort((a, b) => a.at - b.at || (a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : 1));
  },
  // 시작한 날을 s로 옮긴 요일 목록, 옮기면 숨겨지는 기록의 날 수. PC용 Habit.Begin, Hidden과 같다
  begin: (x, s) => [[s, Habit.set(x, s) || x.days[0][1]], ...x.days.slice(1).filter(d => d[0] > s)], hidden: (x, s) => new Set([...x.done, ...x.notes.keys()].filter(d => d < s)).size,
  set: (x, s) => { let d = ''; for (const [at, w] of x.days) if (at <= s) d = w; return d; }, now: x => x.days.at(-1)[1],
  on: (x, s) => Habit.set(x, s).includes(Habit.dow(s)), did: (x, s) => s >= x.start && x.done.has(s), plan: (x, s) => s >= x.start && (Habit.on(x, s) && Habit.going(x, s) || x.done.has(s)),   // 쉬는 날에 한 것은 하는 날로 친다
  // 멈추거나 이룬 루틴. 끝낸 날부터 다시 시작한 날 앞까지는 하는 날이 아니라서 빠진 날로 세지 않는다. going: 그날 하고 있었는지, ended: 지금 끝나 있으면 그날과 이뤘는지, last: 마지막으로 한 날(끝낸 날에 체크를 안 했으면 그 앞날)
  // turn: 오늘 w로 바꾼 목록. 같은 날 두 번 바꾸면 마지막 것만 남고, 멈춤과 이룸을 서로 바꿀 때는 끝낸 날이 그대로다. PC용 Habit.Going, Ended, Last, Turn과 같다
  going: (x, s) => { let k = 'g'; for (const [at, w] of x.life) if (at <= s) k = w; return k === 'g'; }, ended: x => { const e = x.life.at(-1); return e && e[1] !== 'g' ? { day: e[0], won: e[1] === 'd' } : null; }, last: (x, t) => { const e = Habit.ended(x); return !e || e.day > t ? t : x.done.has(e.day) || e.day <= x.start ? e.day : Habit.add(e.day, -1); },
  turn(x, w, t) { const e = Habit.ended(x); if (e && w !== 'g') return [...x.life.slice(0, -1), [e.day, w]].map(d => d.join('=')).join(','); const l = x.life.filter(d => d[0] < t); if ((l.at(-1)?.[1] || 'g') !== w) l.push([t, w]); return l.map(d => d.join('=')).join(','); },
  // 멈췄다가 다시 시작한 것들: [멈춘 날, 다시 시작한 날, 쉰 날수], 그것을 적은 글 [제목, 줄들]. 지금 멈춰 있는 것은 넣지 않는다. PC용 Habit.Rests, RestText와 같다
  rests(x) { const r = []; let a = ''; for (const [at, w] of x.life) if (w !== 'g') a ||= at; else if (a) { r.push([a, at, Habit.num(at) - Habit.num(a)]); a = ''; } return r; },
  restText(x, t) { const r = Habit.rests(x); return !r.length ? null : r.length < 2 ? [`${r[0][2]}일 쉬었다가 ${Habit.text(r[0][1], t)}에 다시 시작했어요`, [`${Habit.text(r[0][0], t)}에 멈췄어요`]] : [`${r.length}번 멈춰서 모두 ${r.reduce((a, k) => a + k[2], 0)}일 쉬었어요`, r.map(k => `${Habit.text(k[0], t)}에 멈추고 ${k[2]}일 뒤 ${Habit.text(k[1], t)}에 다시 시작`).reverse()]; },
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
  total(x, t) { const e = Habit.ended(x); if (e && e.day < t) t = e.day; const [p, k] = Habit.count(x, x.start, t), d = Habit.long(x, Habit.last(x, t)), n = p - Habit.wait(x, t); return { p: n, k, d, pct: Habit.pct(k, n), all: p === d }; },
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
  // ---- 숫자와 메모 남기기('기록까지') ---- x.unit이 있으면 그런 루틴이다. 숫자는 소수 두 자리까지라 100을 곱한 정수로 센다
  // 설정은 '<id> u', 적은 것은 하나마다 '<id> n<날짜> <시각과 아무 글자>'라서 옛 버전과 여러 기기가 함께 써도 남는다. PC용 Habit의 Hun, Amt, Sum, Quick, Note, Recent와 같다
  Units: ['L', '잔', 'km', '분', '쪽', '회'], Steps: { L: [25, 50, 100], 잔: [100, 200, 300], km: [100, 300, 500], 분: [1000, 2000, 3000], 쪽: [500, 1000, 2000], 회: [500, 1000, 2000] },
  hun(t) { const m = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(String(t).replace(/[,\s]/g, '')); return m ? m[1] * 100 + +(m[2] || '').padEnd(2, '0') : 0; },
  raw: n => Math.floor(n / 100) + (n % 100 ? '.' + Alarm.two(n % 100).replace(/0$/, '') : ''), amt: n => Habit.raw(n).replace(/^\d+/, d => d.replace(/\B(?=(\d{3})+$)/g, ',')),
  sum: (x, s) => (x.notes.get(s) || []).reduce((a, k) => a + k.n, 0), full: (x, s) => x.goal ? Habit.sum(x, s) >= x.goal : x.notes.has(s), short: (x, s) => Habit.amt(Habit.sum(x, s)) + (x.goal ? ' / ' + Habit.amt(x.goal) : '') + x.unit,
  // 적기. 목표를 채우면(목표가 없으면 무엇이든 적으면) 체크까지 한다. 고치거나 지워서 목표 아래로 내려가면 체크도 뺀다
  noteAdd(x, s, n, memo, now = new Date()) { const o = { [`${x.id} n${s} ${s === Habit.day(now) ? Alarm.put(now).slice(11).replace(':', '') : '9999'}${Habit.id().slice(0, 4)}`]: (n ? Habit.raw(n) : '') + '\n' + memo }; if (!x.done.has(s) && (!x.goal || Habit.sum(x, s) + n >= x.goal)) o[x.id + ' ' + s] = '1'; return o; },
  // 적은 것을 고치거나(c: '08:10'처럼 고친 시각) 지운다(n이 null)
  noteSet(x, s, key, n, memo, c) { const o = { [key]: n === null ? '' : `${n ? Habit.raw(n) : ''}\n${memo}\n${c}` }, l = (x.notes.get(s) || []).filter(k => k.key !== key), good = x.goal ? l.reduce((a, k) => a + k.n, n || 0) >= x.goal : n !== null || l.length > 0; if (good && !x.done.has(s)) o[x.id + ' ' + s] = '1'; else if (!good && x.done.has(s) && Habit.full(x, s)) o[x.id + ' ' + s] = '0'; return o; },
  // 자주 쓰는 양 셋: 최근에 쓴 것부터, 모자라면 단위에 맞는 양으로
  quick(x) { const r = []; for (const s of [...x.notes.keys()].sort().reverse()) for (const k of [...x.notes.get(s)].reverse()) if (k.n && !r.includes(k.n) && r.length < 3) r.push(k.n); for (const n of Habit.Steps[x.unit] || [100, 500, 1000]) if (!r.includes(n) && r.length < 3) r.push(n); return r.sort((a, b) => a - b); },
  // 카드의 작은 글
  note(x, t) {
    const n = Habit.sum(x, t), done = x.done.has(t); if (x.goal && n >= x.goal) return '목표를 채웠어요'; if (done) return n || x.notes.has(t) ? x.goal ? '여기까지 하고 체크했어요' : '오늘도 적었어요' : '숫자 없이 체크했어요'; if (x.goal && n) return `목표까지 ${Habit.amt(x.goal - n)}${x.unit}`;
    const last = [...x.notes.keys()].filter(s => s < t && Habit.sum(x, s)).sort().pop(); return last ? `${last === Habit.add(t, -1) ? '어제는' : '지난번은'} ${Habit.amt(Habit.sum(x, last))}${x.unit}` : x.goal ? `목표는 ${Habit.amt(x.goal)}${x.unit}` : '아직 안 적었어요';
  },
  // 이번 달 합계, 하루 평균(하는 날로 나눔, 소수 한 자리), 최근 14일, 그 가운데 목표를 채운(목표가 없으면 적은) 날
  recent(x, t) {
    const a = Habit.month(t, 0); let all = 0; for (const s of x.notes.keys()) if (s >= a && s <= t) all += Habit.sum(x, s); const d = Math.max(1, Habit.count(x, a, t)[0] - (Habit.wait(x, t) && !Habit.sum(x, t) ? 1 : 0)), last = [...Array(14)].map((_, i) => Habit.sum(x, Habit.add(t, i - 13)));
    return { all, avg: Math.floor((2 * all + 10 * d) / (20 * d)) * 10, last, hit: last.filter((n, i) => x.goal ? n >= x.goal : x.notes.has(Habit.add(t, i - 13))).length };
  },
  // 그날 적은 메모들을 한 줄로. 같은 것은 한 번만
  memos: (x, s) => [...new Set((x.notes.get(s) || []).map(k => k.memo).filter(Boolean))].join(', '),
  next: (x, today) => { for (let i = 1; i < 8; i++) if (Habit.now(x).includes(Habit.dow(Habit.add(today, i)))) return Habit.add(today, i); },
  // 오늘 울릴 시각. 이미 했거나 쉬는 날이거나 오늘은 닫았으면 null. 그날 못 본 것은 밤 12시가 지나면 없던 것으로 한다
  rings(x, now = new Date()) { const s = Habit.day(now); if (!x.alarm || !Habit.plan(x, s) || Habit.did(x, s)) return null; const z = x.z?.startsWith(s + ' ') ? x.z.slice(11) : ''; return z === 'off' ? null : Alarm.get(s + ' ' + (Habit.time(z) ? z : x.alarm)); },
  later(now = new Date()) { const t = new Date(+now + 6e5), s = Habit.day(now); return Habit.day(t) === s ? Alarm.put(t) : s + ' off'; },
  face: v => { try { return v ? String.fromCodePoint(...v.split('-').map(h => parseInt(h, 16))) + (v.includes('-') ? '' : '\uFE0F') : ''; } catch { return ''; } },
  // 처음 시작하는 사람에게만 한 번 넣는 예시(사용자 결정). ID가 정해져 있어 두 기기가 함께 넣어도 한 벌이고, start 표시가 있는 파일에는 다시 넣지 않아 지운 것이 되살아나지 않는다. PC용 Habit.Examples와 같다. 숫자도 적을 수 있다는 것을 알리려고 물 마시기와 달리기는 기록까지(사용자 결정)
  examples: (today = Habit.day()) => ({ start: '1', ...Object.fromEntries([['물 마시기', '1f4a7', 'sky', '1234567'], ['영어공부', '1f524', 'blue', '1234567'], ['달리기', '1f3c3', 'yellow', '135']].map(([n, i, c, d], k) => ['h:e0000' + (k + 1), [n, i, c, today + '=' + d, '', k + 1].join('\n')])), 'e00001 u': 'L\n2', 'e00003 u': 'km\n3' }), example: k => /^h:e0000[1-3]$/.test(k),
  id: () => [...crypto.getRandomValues(new Uint8Array(3))].map(b => b.toString(16).padStart(2, '0')).join('')
};

// 화면 셋: 오늘, 한 달, 통계. 루틴을 누르면 오른쪽 칸(좁은 화면에서는 그 위)에 그 루틴만 나온다
function habitScreen({ h, svg, ib, toNow, box, sure, menu, palette, toast, emojiBox, work, store, redraw, pane, mail, shut }) {
  let tab = 'today', month = '', day = '', who = null, seen = '';   // month: '2027-01', day: 한 달에서 고른 날, who: 고른 루틴의 ID
  const Tabs = { today: '오늘', month: '한 달', stats: '통계' }, hue = x => COLORS.find(c => c[0] === x.color) || COLORS[0], all = () => store().habits, list = () => all().filter(x => !Habit.ended(x)), get = id => all().find(x => x.id === id), T = () => Habit.day();
  const tint = x => { const c = hue(x); return `--b:${c[2]};--t:${c[3]};--c:${c[4]}`; }, tick = s => h('span', { className: 'hTick', html: svg('Check', s) }), face = x => h('span', { className: 'hFace' }, Habit.face(x.icon) || '✔');
  const put = o => work(async () => { await store().setHabits(o); return true; });
  const check = (x, s, v = !x.done.has(s)) => put({ [x.id + ' ' + s]: v ? '1' : '0' });
  const tap = (x, s) => x.unit ? write(x.id, s) : check(x, s);   // '기록까지' 루틴은 적는 창을 연다
  const pick = id => { who = id; redraw(); pane(); }, dowName = s => Habit.W[Habit.dow(s)];
  const plans = s => all().filter(x => Habit.plan(x, s)), left = () => { const l = list().filter(x => Habit.plan(x, T())); return [l.filter(x => x.done.has(T())).length, l.length]; };
  const mText = m => `${m.slice(0, 4)}년 ${+m.slice(5)}월`, mAdd = (m, n) => { const d = new Date(Date.UTC(m.slice(0, 4), m.slice(5) - 1 + n, 1)); return d.toISOString().slice(0, 7); }, mLast = m => Habit.add(mAdd(m, 1) + '-01', -1), mNow = () => T().slice(0, 7);
  const first = () => all().reduce((a, x) => x.start < a ? x.start : a, T()).slice(0, 7), min = (a, b) => a < b ? a : b;
  // 화살표는 늘 보인다. 시작하기 전 달과 앞으로 올 달도 넘겨 본다
  const nav = (m, go) => h('div', { className: 'hNav' }, h('b', {}, mText(m)), ib('Left', '이전 달', () => go(mAdd(m, -1))), toNow(() => go(mNow())), ib('Right', '다음 달', () => go(mAdd(m, 1))));
  // 달력의 칸. 왼쪽 메뉴의 달력처럼 일요일부터
  const cells = (m, one) => { const a = m + '-01', gap = Habit.dow(a) % 7, r = [...'일월화수목금토'].map((w, i) => h('small', { className: ['sun', , , , , , 'sat'][i] || '' }, w)); for (let i = 0; i < gap; i++) r.push(h('i', {})); for (let s = a; s <= mLast(m); s = Habit.add(s, 1)) r.push(one(s)); return r; };
  const dayCls = s => ({ 7: ' sun', 6: ' sat' })[Habit.dow(s)] || '';

  // ---- 오늘 ----
  function stamp(x) {
    const k = x.done.has(T()); if (x.unit && !k) return h('button', { type: 'button', className: 'hRing', style: `--p:${x.goal ? Math.min(100, Habit.sum(x, T()) / x.goal * 100) : 0}%`, ariaLabel: x.name + ' 기록하기', onclick: e => { e.stopPropagation(); write(x.id, T()); } }, h('i', {}, '+')); return h('button', { type: 'button', className: 'hStamp' + (k ? ' yes' : ''), ariaPressed: String(k), ariaLabel: `${x.name} ${x.unit ? '기록하기' : k ? '체크 빼기' : '체크하기'}`, onclick: e => { e.stopPropagation(); tap(x, T()); } }, k ? tick(26) : '체크');
  }
  function card(x) {
    const t = T(), on = Habit.plan(x, t), [run] = Habit.runs(x, t), mon = Habit.add(t, 1 - Habit.dow(t));
    const chain = h('div', { className: 'hChain' }, [0, 1, 2, 3, 4, 5, 6].map(i => { const s = Habit.add(mon, i), k = Habit.did(x, s), rest = s < x.start || !Habit.plan(x, s); return h('div', { className: s === t ? 'now' : '' }, h('i', { className: (k ? 'yes' : rest ? 'rest' : '') + (s > t ? ' far' : '') }, k ? tick(11) : null), h('small', {}, dowName(s))); }));
    return h('div', { className: 'hCard' + (who === x.id ? ' on' : '') + (on ? '' : ' off'), style: tint(x), role: 'button', tabIndex: 0, ariaLabel: x.name + ' 기록 보기', onclick: () => pick(x.id), onkeydown: e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(x.id); } }, oncontextmenu: e => { if (finger) e.preventDefault(); else more(e, x); } },
      h('header', {}, face(x), h('b', {}, x.name), x.alarm ? h('span', { className: 'hBell', title: `${Habit.clock(x.alarm)}에 알려요`, html: svg('Bell', 15) }) : null),
      h('div', { className: 'hBody' }, on && x.unit ? h('div', {}, h('b', { className: 'hNum' }, Habit.amt(Habit.sum(x, t)), h('em', {}, (x.goal ? ' / ' + Habit.amt(x.goal) : '') + x.unit)), h('small', {}, Habit.note(x, t))) : h('div', {}, h('b', {}, on ? Habit.streak(x, run) : '쉬는 날'), h('small', {}, on ? run ? '빠지지 않고 했어요' : '오늘부터 시작해요' : `다음은 ${dowName(Habit.next(x, t))}요일`)), on ? stamp(x) : null), chain);
  }
  function today() {
    const [k, n] = left(), t = T();
    return [h('div', { className: 'hBar' }, h('div', {}, h('b', {}, !n ? '오늘은 쉬는 날이에요' : k === n ? `오늘 ${n}개를 모두 했어요` : `오늘 ${n}개 가운데 ${k}개 했어요`), h('span', {}, `${Habit.text(t, t)} ${dowName(t)}요일`)), h('div', { className: 'hRate' }, h('i', { style: `width:${Habit.pct(k, n)}%` }))), lift(h('div', { className: 'hCards' }, list().map(card)))];
  }

  // ---- 한 달 ----
  function monthView() {
    const m = month || mNow(), t = T(), end = min(mLast(m), t), l = list(); if (!day || day.slice(0, 7) !== m) day = m === mNow() ? t : '';
    const one = s => {
      const p = s > t ? [] : plans(s), k = p.filter(x => x.done.has(s)), dots = k.length > 6 ? k.slice(0, 5) : k;
      return h('button', { type: 'button', disabled: s > t, className: 'hDay' + dayCls(s) + (s === t ? ' now' : '') + (s === day ? ' on' : '') + (p.length && k.length === p.length ? ' full' : ''), ariaLabel: `${Habit.text(s, t)}, ${p.length}개 중 ${k.length}개`, onclick: () => { day = s; redraw(); } }, h('span', {}, +s.slice(8)), h('div', {}, dots.map(x => h('u', { style: tint(x) })), k.length > 6 ? h('q', {}, '+' + (k.length - 5)) : null));
    };
    const p = day ? plans(day) : [], rest = day ? l.filter(x => day >= x.start && !p.includes(x)) : [];
    const line = x => { const k = x.done.has(day), b = h('button', { type: 'button', style: tint(x), ariaPressed: String(k), onclick: () => tap(x, day) }, h('i', { className: 'hTap' + (k ? ' yes' : '') }, k ? tick(15) : null), face(x), h('span', {}, x.name), Habit.sum(x, day) ? h('b', { className: 'hAmt' }, Habit.amt(Habit.sum(x, day)) + x.unit) : null);
      return !x.unit || !x.notes.has(day) ? b : h('div', { className: 'hWhens' }, b, x.notes.get(day).map(k => h('button', { type: 'button', className: 'hWhen', onclick: () => write(x.id, day) }, h('small', {}, k.at ? Habit.hm(k.at) : ''), h('span', {}, k.memo), h('small', {}, k.n ? Habit.amt(k.n) + x.unit : '')))); };
    return [nav(m, v => { month = v; day = ''; redraw(); }), h('div', { className: 'hCal' }, cells(m, one)),
      day ? h('section', { className: 'hList' }, h('header', {}, h('b', {}, `${Habit.text(day, t)} ${dowName(day)}요일`), h('span', {}, p.length ? `${p.length}개 중 ${p.filter(x => x.done.has(day)).length}개` : rest.length ? '쉬는 날' : '루틴을 시작하기 전')), h('div', {}, p.map(line)), rest.length ? [h('small', {}, '쉬는 날인 루틴'), h('div', { className: 'rest' }, rest.map(line))] : null) : h('p', { className: 'hTip' }, m > mNow() ? '아직 오지 않은 달이에요.' : '날짜를 누르면 그날 한 것이 나와요.'),
      h('p', { className: 'hTip left' }, `${+m.slice(5)}월에 한 횟수`), h('div', { className: 'hKeys' }, all().map(x => [x, Habit.count(x, m + '-01', end)[1]]).filter(([x, k]) => k || !Habit.ended(x)).map(([x, k]) => h('button', { type: 'button', style: tint(x), onclick: () => pick(x.id) }, h('u', {}), h('span', {}, x.name), h('b', {}, k + '번'))))];
  }

  // ---- 통계 ----
  const since = e => { const n = Habit.num(T()) - Habit.num(e.day); return n > 0 ? ['멈춘 지 ', h('b', {}, n + '일째')] : ['오늘 멈췄어요']; };
  let paneYear = '';
  function stats() {
    const t = T(), every = all().map(x => [x, Habit.total(x, t), Habit.ended(x)]), p = every.reduce((a, x) => a + x[1].p, 0), k = every.reduce((a, x) => a + x[1].k, 0); let full = 0;
    for (let s = first() + '-01'; s <= t; s = Habit.add(s, 1)) { const q = plans(s); if (q.length && q.every(x => x.done.has(s))) full++; }
    const best = every.filter(x => x[1].k).sort((a, b) => b[1].pct - a[1].pct || b[1].k - a[1].k)[0]?.[0], cell = (a, b) => h('div', {}, h('span', {}, a), h('b', {}, b));
    return [h('div', { className: 'hSum' }, cell('지금까지 체크', k + '번'), cell('해낸 비율', Habit.pct(k, p) + '%'), cell('그날 것을 다 한 날', full + '일'), cell('가장 잘 지킨 루틴', best ? `${Habit.face(best.icon)} ${best.name}` : '아직 없어요')),
      // 진행 중, 이룬 루틴, 멈춘 루틴. 뒤의 둘은 접을 수 있고, 접은 것은 다음에 켤 때도 그대로다
      ...[['', '진행 중', x => !x[2]], ['d', '이룬 루틴', x => x[2]?.won], ['s', '멈춘 루틴', x => x[2] && !x[2].won]].map(([id, n, f]) => [id, n, every.filter(f)]).filter(g => g[2].length).flatMap(([id, n, g]) => { const off = !!id && shut().includes(id), count = h('span', {}, g.length + '개'); return [
        h('h3', { className: 'hKind' }, id ? h('button', { type: 'button', className: off ? 'shut' : '', ariaExpanded: String(!off), title: off ? '펼치기' : '접기', onclick: () => { shut(off ? shut().replace(id, '') : shut() + id); redraw(); document.querySelector(`.hKind [data-kind="${id}"]`)?.focus(); } }, h('span', { className: 'ar', html: svg('Down', 15) }), n, count) : [n, count]),
        off ? null : h('div', { className: 'hStats' }, g.map(([x, r, e]) => h('button', { type: 'button', className: (who === x.id ? 'on' : '') + (e && !e.won ? ' off' : ''), style: tint(x), onclick: () => pick(x.id) }, h('div', {}, face(x), h('b', {}, x.name), h('em', {}, e?.won ? h('span', { className: 'hWon' }, tick(15), '이룸') : r.p ? r.pct + '%' : '')), h('p', { className: 'hRate' }, h('i', { style: `width:${r.pct}%` })),
          h('div', {}, h('span', {}, !r.p ? e ? '체크한 날이 없어요' : Habit.plan(x, t) ? '오늘이 첫날이에요' : '아직 하는 날이 안 왔어요' : [r.all ? `총 ${r.p}일 중 ` : `총 ${r.d}일, 하는 날 ${r.p}일 중 `, h('b', {}, r.k + '번')]), h('span', {}, !e ? [h('b', {}, r.d + '일째'), ' 진행 중'] : e.won ? `${Habit.text(e.day, t)}에 이뤘어요` : since(e)))))) ]; })].filter(Boolean);
  }

  // ---- 카드를 끌어서 순서 옮기기 ---- 마우스는 바로 끌고, 손가락은 화면 넘기기와 헷갈리지 않게 길게 누른 뒤 끈다. 끄는 동안에는 화면을 다시 그리지 않는다(moving)
  let finger = false, moving = false;
  const order = l => { const o = Object.fromEntries(l.map((y, k) => [y, k + 1]).filter(([y, k]) => y.at !== k).map(([y, k]) => ['h:' + y.id, Habit.write({ ...y, at: k })])); if (Object.keys(o).length) return put(o); };
  function lift(box) {
    box.addEventListener('touchmove', e => { if (moving) e.preventDefault(); }, { passive: false });
    box.addEventListener('pointerdown', e => {
      finger = e.pointerType === 'touch'; const el = e.target.closest('.hCard'); if (!el || e.button || !e.isPrimary || moving) return; const ids = list().map(x => x.id), cards = [...box.children], sx = e.clientX, sy = e.clientY, scroll = box.closest('.list'); let x = sx, y = sy, dx, dy, on = false, timer, frame;
      const place = () => { el.style.transform = ''; const r = el.getBoundingClientRect(); const b = box.getBoundingClientRect(), left = Math.max(b.left - 6, Math.min(b.right - r.width + 6, x - dx)); el.style.transform = `translate(${left - r.left}px,${y - dy - r.top}px) scale(1.03)`; };
      const start = () => { on = moving = true; const r = el.getBoundingClientRect(); dx = sx - r.left; dy = sy - r.top; el.classList.add('lift'); box.classList.add('lifting'); try { box.setPointerCapture(e.pointerId); } catch { } place(); frame = requestAnimationFrame(edge); };
      // 잡은 카드는 그대로 두고 나머지를 앞뒤로 보낸다. 잡은 것을 빼면 손가락을 놓친다
      const seat = () => {
        const now = [...box.children], at = now.indexOf(el), to = now.findIndex(c => { if (c === el || c.getAnimations().length) return false; const r = c.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }); if (to < 0) return; const was = new Map(now.map(c => [c, c.getBoundingClientRect()]));
        if (to > at) for (const c of now.slice(at + 1, to + 1)) box.insertBefore(c, el); else { let next = el.nextSibling; for (const c of now.slice(to, at)) box.insertBefore(c, next); }
        for (const c of now) if (c !== el) { const a = was.get(c), b = c.getBoundingClientRect(); if (a.left !== b.left || a.top !== b.top) c.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: 'none' }], { duration: 130, easing: 'ease-out' }); }
      };
      const edge = () => { if (!on) return; if (scroll) { const r = scroll.getBoundingClientRect(), v = y < r.top + 60 ? -8 : y > r.bottom - 60 ? 8 : 0, was = scroll.scrollTop; if (v) { scroll.scrollTop += v; if (scroll.scrollTop !== was) { place(); seat(); place(); } } } frame = requestAnimationFrame(edge); };
      const move = v => { if (v.pointerId !== e.pointerId) return; x = v.clientX; y = v.clientY; const far = Math.hypot(x - sx, y - sy); if (!on) { if (finger) { if (far > 10) end(); return; } if (far < 6) return; start(); } v.preventDefault(); seat(); place(); };
      const end = v => {
        clearTimeout(timer); cancelAnimationFrame(frame); removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (!on) return; on = moving = false; el.classList.remove('lift'); box.classList.remove('lifting'); el.style.transform = '';
        // 놓을 때 카드 열기나 체크가 눌리지 않게
        const eat = c => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 60);
        const l = v?.type === 'pointerup' ? [...box.children].map(c => ids[cards.indexOf(c)]).map(get).filter(Boolean) : []; if (l.length === list().length) order(l); redraw();
      };
      if (finger) timer = setTimeout(start, 380); addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
    }); return box;
  }

  // ---- 숫자와 메모 ----
  let logs = 7;   // 통계에 보이는 '적은 것'의 날 수
  function log(x, t) {
    const u = x.unit, days = [...x.notes.keys()].filter(s => s <= t).sort().reverse(), label = s => s === t ? '오늘' : s === Habit.add(t, -1) ? '어제' : Habit.text(s, t);
    return [h('h3', {}, '적은 것'), h('div', { className: 'hLog' }, days.slice(0, logs).map(s => h('button', { type: 'button', onclick: () => write(x.id, s) }, h('small', {}, label(s)), h('span', {}, Habit.memos(x, s)), h('b', {}, Habit.sum(x, s) ? Habit.amt(Habit.sum(x, s)) + u : ''))), days.length > logs ? h('button', { type: 'button', className: 'more', onclick: () => { logs += 30; pane(); } }, '더 보기') : null)];
  }
  function record(x, t) {
    const r = Habit.recent(x, t), u = x.unit, most = Math.max(...r.last, x.goal) * 1.1 || 1;
    return [h('div', { className: 'hBig hTwin' }, h('div', {}, `${+t.slice(5, 7)}월에 모두`, h('br'), h('strong', {}, Habit.amt(r.all) + u)), h('div', {}, '하루 평균', h('br'), h('strong', {}, Habit.amt(r.avg) + u))),
      h('section', { className: 'hBox' }, h('header', {}, h('b', {}, '최근 14일'), h('span', {}, `${x.goal ? '목표를 채운' : '적은'} 날 ${r.hit}일`)), x.goal ? h('p', { className: 'hAim' }, `점선은 하루 목표 ${Habit.amt(x.goal)}${u}`) : null,
        h('div', { className: 'hChart', role: 'img', ariaLabel: '최근 14일에 적은 양' }, r.last.map((n, i) => h('i', { className: !n ? 'z' : x.goal && n < x.goal ? 'lo' : '', style: `height:${n / most * 100}%`, title: `${Habit.text(Habit.add(t, i - 13), t)} ${Habit.amt(n)}${u}` })), x.goal ? h('u', { style: `bottom:${x.goal / most * 100}%` }) : null), h('div', { className: 'hDates' }, r.last.map((_, i) => h('span', { className: i === 13 ? 'on' : '' }, +Habit.add(t, i - 13).slice(8))))), ...log(x, t)];
  }
  // 적는 창. 양을 고르거나 직접 쓰고, 한 줄 메모는 안 적어도 된다
  async function write(id, s) {
    const X = () => get(id), t = T(); if (!X()?.unit) return; let pick = 0, own = false, no = null; const u = X().unit, el = h('div', { className: 'hWrite', style: tint(X()) }), num = h('input', { inputMode: 'decimal', maxLength: 9, autocomplete: 'off', ariaLabel: `얼마나 했는지(${u})`, placeholder: '숫자' }), memo = h('input', { maxLength: 200, autocomplete: 'off', ariaLabel: '한 줄 메모', placeholder: '한 줄 메모 (안 적어도 돼요)' }), top = h('div', {}), list = h('div', { className: 'hLog' }), quick = h('div', { className: 'hQuick' }), type = h('label', { className: 'hType', hidden: true }, num, h('b', {}, u));
    const q = Habit.quick(X()), wrong = '숫자는 1.5처럼 적어 주세요. 소수는 두 자리까지 돼요.', tidy = e => e.value.replace(/\s+/g, ' ').trim();
    // 적은 줄을 누르면 시간, 숫자, 메모를 고치거나 지운다. 시간은 적은 때가 저절로 들어간다
    async function fix(k) {
      const c = h('input', { type: 'time', value: k.at }), n = h('input', { value: k.n ? Habit.raw(k.n) : '', inputMode: 'decimal', maxLength: 9, autocomplete: 'off' }), m = h('input', { value: k.memo, maxLength: 200, autocomplete: 'off' });
      const a = await box('기록 고치기', h('div', { className: 'hForm' }, h('label', {}, '시간', c), h('label', {}, `숫자(${u})`, n), h('label', {}, '메모', m)), [['취소', null], ['지우기', { drop: true }], ['저장', () => { const v = Habit.hun(n.value); if (n.value.trim() && !v) { toast(wrong); n.focus(); return; } if (!v && !tidy(m)) { toast('숫자나 메모를 적어 주세요.'); return; } return { n: v, m: tidy(m), c: c.value.slice(0, 5) }; }, 1]]);
      if (a && X()) { await put(Habit.noteSet(X(), s, k.key, a.drop ? null : a.n, a.m, a.c)); draw(); }
    }
    const draw = () => {
      const x = X(); if (!x) return; const n = Habit.sum(x, s), g = x.goal;
      top.replaceChildren(h('p', { className: 'hSum1' }, h('b', {}, Habit.amt(n)), h('span', {}, (g ? '/ ' + Habit.amt(g) : '') + u)), ...g ? [h('p', { className: 'hRate' }, h('i', { style: `width:${Math.min(100, n / g * 100)}%` })), h('p', { className: 'hCap' }, h('span', {}, n >= g ? '목표를 채웠어요' : `목표까지 ${Habit.amt(g - n)}${u}`), h('span', {}, Habit.pct(n, g) + '%'))] : []);
      quick.replaceChildren(...q.map(v => h('button', { type: 'button', className: !own && pick === v ? 'on' : '', ariaPressed: String(!own && pick === v), onclick: () => { own = false; pick = pick === v ? 0 : v; draw(); quick.children[q.indexOf(v)].focus(); } }, '+' + Habit.amt(v))), h('button', { type: 'button', className: 'in' + (own ? ' on' : ''), ariaPressed: String(own), onclick: () => { own = !own; pick = 0; draw(); (own ? num : quick.lastChild).focus(); } }, '직접')); type.hidden = !own;
      list.replaceChildren(...(x.notes.get(s) || []).map(k => h('button', { type: 'button', title: '고치기', onclick: () => fix(k) }, h('small', {}, k.at ? Habit.hm(k.at) : ''), h('span', {}, k.memo), h('b', {}, k.n ? Habit.amt(k.n) + u : ''), h('i', { html: svg('Right', 13) }))));
      const done = x.done.has(s), full = Habit.full(x, s); if (no) no.textContent = !done ? '체크만 하기' : full ? '닫기' : '체크 빼기';
    };
    el.append(top, quick, type, memo, list); const go = () => { const n = own ? Habit.hun(num.value) : pick, m = tidy(memo); if (own && num.value.trim() && !n) { toast(wrong); num.focus(); return; } if (!n && !m) { toast('양을 고르거나 메모를 적어 주세요.'); return; } return { n, m }; };
    const ask = box(`${Habit.face(X().icon) || '✔'} ${X().name}${s === t ? '' : ', ' + Habit.text(s, t)}`, el, [['체크만 하기', () => { const x = X(), done = x?.done.has(s); return !x || done && Habit.full(x, s) ? null : { check: !done }; }], ['적기', go, 1]]);
    no = el.closest('.box').querySelector('.acts .btn'); draw(); quick.firstChild.focus(); const r = await ask;
    const x = X(); if (!r || !x) return; if ('check' in r) return check(x, s, r.check); const was = x.done.has(s); if (await put(Habit.noteAdd(x, s, r.n, r.m))) toast(!was && X()?.done.has(s) && x.goal ? '목표를 채웠어요. 체크도 해 두었어요.' : '적었어요.');
  }

  // ---- 멈추기, 이루기, 다시 시작하기 ---- 지우지 않고 목록, 바탕화면 메모, 위젯, 알람에서만 빠진다. 기록은 통계에 남는다
  async function finish(x, won) {
    if (!await sure(won ? `'${x.name}' 목표를 이뤘나요?` : `'${x.name}' 루틴을 멈출까요?`, `기록은 그대로 남아요. 오늘 목록과 바탕화면, 위젯, 알람에서만 빠지고, 통계의 '${won ? '이룬' : '멈춘'} 루틴'에서 볼 수 있어요. 언제든 다시 시작할 수 있어요.`, won ? '이뤘어요' : '멈추기')) return;
    const y = get(x.id); if (!y) return; if (who === x.id && tab !== 'stats') who = null; if (await put({ [x.id + ' s']: Habit.turn(y, won ? 'd' : 's', T()) })) toast(won ? "축하해요! 통계의 '이룬 루틴'에 담았어요." : "통계의 '멈춘 루틴'으로 옮겼어요."); pane();
  }
  const swap = x => put({ [x.id + ' s']: Habit.turn(x, Habit.ended(x).won ? 's' : 'd', T()) }).then(pane);
  async function again(x) {
    if (list().length >= Habit.Free && !await Habit.plus(mail())) return paid('지금 하는 루틴 하나를 멈추면 이 루틴을 다시 시작할 수 있어요.');
    const y = get(x.id), t = T(); if (!y || !Habit.ended(y)) return; const o = { [x.id + ' s']: Habit.turn(y, 'g', t) }; if (y.alarm && y.alarm <= Alarm.put(new Date()).slice(11)) o['z ' + x.id] = t + ' off'; if (await put(o)) toast('오늘부터 다시 시작해요.'); pane();
  }
  const span = (x, z) => x.start === z ? `${Habit.text(z, T())} 하루 동안` : `${Habit.text(x.start, T())}부터 ${Habit.text(z, T())}까지 ${Habit.long(x, z)}일 동안`;
  const paid = last => box('네 번째 루틴부터는 유료 기능이에요', h('p', {}, '지금 하는 루틴은 3개까지 무료로 쓸 수 있어요.', h('br'), '결제는 아직 준비 중이라 지금은 더 추가할 수 없어요. 준비되면 알려 드릴게요.', h('br'), h('br'), last), [['확인', true, 1]]);
  function ending(x, e, r) {
    let sum = 0, n = 0; for (const s of x.notes.keys()) { const k = Habit.sum(x, s); if (k) { sum += k; n++; } } const d = Habit.text(e.day, T());
    return [h('div', { className: 'hBig hEnd' + (e.won ? ' won' : '') }, h('div', {}, e.won ? `🏆 ${d}에` : `${d}에 멈췄어요`, h('br'), h('strong', {}, e.won ? '목표를 이뤘어요' : since(e).map(k => k.textContent ?? k).join('')), h('br'), h('small', {}, r.p ? `하는 날 ${r.p}일 가운데 ${r.k}번 했어요` : '체크한 날이 없어요')), r.p ? h('em', {}, r.pct + '%') : null),
      x.unit && sum ? h('div', { className: 'hBig hTwin' }, h('div', {}, '모두 한 양', h('br'), h('strong', {}, Habit.amt(sum) + x.unit)), h('div', {}, '적은 날 평균', h('br'), h('strong', {}, Habit.amt(Math.floor((2 * sum + 10 * n) / (20 * n)) * 10) + x.unit))) : null,
      h('div', { className: 'hBack2' }, h('button', { type: 'button', className: 'btn', onclick: () => again(x) }, '다시 시작하기'), h('small', {}, '쉬던 날은 빠진 날로 세지 않아요.'))];
  }

  // ---- 루틴 하나 ----
  let paneMonth = '', paneWas = null;
  function one(x, back) {
    const e = Habit.ended(x), t = e && e.day < T() ? e.day : T(), z = Habit.last(x, T()), c = tint(x); if (paneWas !== x.id + tab) { paneWas = x.id + tab; paneYear = ''; paneMonth = tab === 'month' ? month : e ? z.slice(0, 7) : ''; } const m = paneMonth || mNow();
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
      const Y = paneYear || t.slice(0, 4), Y0 = x.start.slice(0, 4), cellY = s => { const y = Habit.did(x, s), c = y ? 'y' : s < x.start || e && s > z ? 'p' : s >= t ? (s === t ? Habit.plan(x, s) : now.includes(Habit.dow(s))) ? 'f' : 'r' : Habit.plan(x, s) ? 'm' : 'r'; return h('i', { className: c + (s === t && !e ? ' t' : ''), title: s < x.start || s > z ? '' : `${Habit.text(s, t)} ${y ? '했어요' : c === 'm' ? '빠졌어요' : c === 'r' ? '쉬는 날' : '아직 안 했어요'}` }); };
      const board = h('div', { className: 'hYear', role: 'img', ariaLabel: `${Y}년에 ${Habit.count(x, Y + '-01-01', min(Y + '-12-31', t))[1]}번 했어요` }, h('span', {}), [...Array(31)].map((_, i) => h('small', {}, (i + 1) % 5 === 0 || !i ? i + 1 : '')), [...Array(12)].map((_, q) => { const m = `${Y}-${Alarm.two(q + 1)}`; return [h('span', { className: m === mNow() ? 'on' : '' }, q + 1 + '월'), ...[...Array(31)].map((_, i) => { const s = `${m}-${Alarm.two(i + 1)}`; return Habit.real(s) ? cellY(s) : h('b', {}); })]; }).flat());
      const turn = n => () => { paneYear = String(+Y + n); pane(); }, key = (c, t) => h('span', {}, h('i', { className: c }), t);
      const year = [h('div', { className: 'hYTop' }, h('h3', {}, Y + '년 기록판'), Y0 < t.slice(0, 4) ? [ib('Left', '이전 해', turn(-1), Y > Y0 ? '' : 'no'), ib('Right', '다음 해', turn(1), Y < t.slice(0, 4) ? '' : 'no')] : null), board, h('p', { className: 'hSay hKey' }, key('y', '한 날'), key('m', '빠진 날'), U === '번' || x.life.length > 1 ? key('r', '쉬는 날') : null, e ? null : key('f', '앞으로 채울 날'))];
      const some = wk.filter(w => w[1]), good = [...some].sort((a, b) => b[2] / b[1] - a[2] / a[1])[0], bad = [...some].sort((a, b) => a[2] / a[1] - b[2] / b[1])[0], say = some.length < 2 ? '' : good[2] / good[1] === bad[2] / bad[1] ? '요일마다 고르게 하고 있어요.' : `${Habit.W[good[0]]}요일에 가장 잘하고, ${Habit.W[bad[0]]}요일에 가장 자주 빠져요.`;
      const [s1, s2] = Habit.soon(x), line = (a, b) => h('p', {}, h('span', {}, a), h('small', {}, Habit.text(b, t) + '부터'));
      const more = r.d < 14 ? e ? null : h('section', { className: 'hBox hSoon' }, h('b', {}, '기록이 쌓이면 보여 드려요'), line('어느 요일에 잘하는지', s1), line('지난달보다 얼마나 더 했는지', s2))
        : h('div', { className: 'hTwo' }, h('div', {}, h('h3', {}, '요일마다'), h('div', { className: 'hWeek' }, wk.map(([w, p, k]) => { const not = now.includes(String(w)) ? '아직' : '쉼'; return h('div', { title: p ? `${p}일 중 ${k}번` : not === '쉼' ? '쉬는 날' : '아직 기록이 없어요' }, h('em', {}, p ? Habit.pct(k, p) + '%' : not), h('p', {}, h('i', { style: `height:${Habit.pct(k, p)}%` })), h('span', {}, Habit.W[w])); })), h('p', { className: 'hSay' }, say)),
          h('div', {}, h('h3', {}, '달마다'), h('div', { className: 'hMonths' }, [...ms].slice(-12).reverse().map(([q, [p, k]]) => h('div', {}, h('span', {}, (q.slice(0, 4) === t.slice(0, 4) ? '' : q.slice(2, 4) + '년 ') + +q.slice(5) + '월'), h('p', { className: 'hRate' }, h('i', { style: `width:${Habit.pct(k, p)}%` })), h('b', {}, `${p}일 중 ${k}번`)))), e ? null : h('p', { className: 'hSay' }, Habit.versus(x, t))));
      const rest = Habit.restText(x, T());
      return [head, h('div', { className: 'body hOne', style: c }, name(e ? span(x, z) : r.d === 1 ? '오늘 시작했어요' : `${Habit.text(x.start, t)}에 시작, 오늘로 ${r.d}일째`), e ? ending(x, e, r) : x.unit && x.notes.size ? record(x, t) : h('div', { className: 'hBig' }, big), e ? null : goals, h('div', { className: 'hThree' }, cell(!e ? '지금 연속' : e.won ? '이룰 때 연속' : '멈출 때 연속', run + U), cell('최고 연속', best + U), cell('빠진 날', r.p - r.k + '일')), rest && h('section', { className: 'hBox hRest' }, h('b', {}, rest[0]), rest[1].map(s => h('p', {}, s))), year, more, e && x.unit && x.notes.size ? log(x, T()) : null)];
    }
    const [p, k] = Habit.count(x, m + '-01', min(mLast(m), t)), days = Habit.now(x);
    const cell1 = s => { const y = Habit.did(x, s), off = s < x.start || s > z; return h('button', { type: 'button', disabled: off, className: 'hDot' + dayCls(s) + (y ? ' yes' : !Habit.plan(x, s) && s <= t || !Habit.on(x, s) ? ' rest' : '') + (off ? ' far' : '') + (s === t && !e ? ' now' : ''), ariaPressed: String(y), ariaLabel: `${Habit.text(s, t)} ${y ? '했어요' : '안 했어요'}`, onclick: () => tap(x, s) }, +s.slice(8)); };
    const time = h('input', { type: 'time', value: x.alarm || '21:00', hidden: !x.alarm, ariaLabel: '알람 시간', onchange: e => { const v = e.target.value.slice(0, 5); if (Habit.time(v) && v !== x.alarm) save(x, { alarm: v }); } });
    return [head, h('div', { className: 'body hOne', style: c }, name(e ? span(x, z) : `${Habit.text(x.start, t)}부터 ${Habit.days(days)}`), e ? ending(x, e, Habit.total(x, t))[0] : null, h('div', { className: 'hThree' }, cell(!e ? '지금 연속' : e.won ? '이룰 때 연속' : '멈출 때 연속', run + Habit.unit(x)), cell(m === mNow() ? '이번 달' : +m.slice(5) + '월', `${k} / ${p}번`), cell('최고 연속', best + Habit.unit(x))),
      nav(m, v => { paneMonth = v; pane(); }), h('div', { className: 'hCal round' }, cells(m, cell1)), h('p', { className: 'hSay' }, x.unit ? '날짜를 누르면 그날 것을 적거나 고칠 수 있어요.' : '빠뜨린 날은 날짜를 눌러 체크할 수 있어요.'),
      e ? ending(x, e, Habit.total(x, t))[2] : [h('div', { className: 'hSet' }, h('span', {}, '하는 요일'), chips(days, d => save(x, { set: d }))),
      h('div', { className: 'hSet' }, h('span', {}, '알람'), h('div', { className: 'hTime' }, time, h('small', {}, x.alarm ? '이미 체크한 날은 안 울려요' : '꺼져 있어요')), h('button', { type: 'button', className: 'hSwitch' + (x.alarm ? ' on' : ''), role: 'switch', ariaChecked: String(!!x.alarm), ariaLabel: '알람', onclick: () => save(x, { alarm: x.alarm ? '' : time.value.slice(0, 5) || '21:00' }) }))])];
  }
  function chips(now, go) {   // 하는 요일. 하나는 남긴다
    return h('div', { className: 'hDows', role: 'group', ariaLabel: '하는 요일' }, [1, 2, 3, 4, 5, 6, 7].map(w => h('button', { type: 'button', className: now.includes(w) ? 'on' : '', ariaPressed: String(now.includes(w)), ariaLabel: Habit.W[w] + '요일', onclick: () => { const d = now.includes(w) ? now.replace(w, '') : [...now + w].sort().join(''); if (!d) return toast('하는 요일이 하루는 있어야 해요.'); go(d); } }, Habit.W[w])));
  }

  // ---- 더하기, 고치기, 지우기 ----
  // some: { name, icon, color, set(요일), start(시작한 날), alarm, at }. 요일을 바꾸면 오늘부터 그렇게 세고 지난 기록은 그대로 둔다
  function save(x, some) {
    const t = T(), y = { ...x, ...some }, o = {}; if (some.start && some.start !== x.start) y.days = Habit.begin(x, some.start); if (some.set && some.set !== Habit.now(x)) y.days = [...y.days.filter(d => d[0] < t), [y.start > t ? y.start : t, some.set]];
    o['h:' + x.id] = Habit.write(y); if (y.alarm && (!('z' in y) || y.alarm !== x.alarm)) { const passed = y.alarm <= Alarm.put(new Date()).slice(11); if (passed || x.z) o['z ' + x.id] = passed ? t + ' off' : ''; }   // 이미 지난 시간으로 맞추면 오늘은 울리지 않는다
    if ((y.unit || '') !== (x.unit || '') || (y.goal || 0) !== (x.goal || 0)) o[x.id + ' u'] = y.unit ? y.unit + '\n' + (y.goal ? Habit.raw(y.goal) : '') : '';   // 체크만으로 바꿔도 적어 둔 것은 남는다
    if (y.alarm && !x.alarm) askRing(); return put(o);
  }
  const askRing = () => { if (CONFIG.app) { if (!CONFIG.demo && window.Phone && !Phone.canRing()) Phone.askRing(); } else if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => { }); };
  const Starts = ['yellow', 'green', 'blue', 'pink', 'purple', 'orange', 'teal', 'lime', 'rose', 'sky'];
  const Oldest = () => Habit.add(T(), -3653);
  async function edit(x) {
    if (!x && list().length >= Habit.Free && !await Habit.plus(mail())) return paid('이미 만든 루틴과 기록은 그대로 쓸 수 있어요.');
    if (!x && all().length >= Habit.Most) return toast(`루틴은 ${Habit.Most}개까지 만들 수 있어요.`);
    let icon = x ? x.icon : '', color = x ? x.color : Starts.find(c => !list().some(y => y.color === c)) || 'yellow', days = x ? Habit.now(x) : Habit.All, much = !!x?.unit, unit = x?.unit || 'L', own = !!x?.unit && !Habit.Units.includes(x.unit);
    const name = h('input', { value: x?.name || '', maxLength: 30, autocomplete: 'off', placeholder: '예: 영어공부' }), look = h('div', { className: 'hLook' }), dows = h('div', {}), how = h('div', { className: 'hTabs hHow', role: 'group', ariaLabel: '기록 방식' }), rec = h('div', { className: 'hRec' }), other = h('input', { value: own ? x.unit : '', maxLength: 6, autocomplete: 'off', ariaLabel: '단위 직접 입력', placeholder: '예: 보' }), goal = h('input', { value: x?.goal ? Habit.raw(x.goal) : '', inputMode: 'decimal', maxLength: 9, autocomplete: 'off', ariaLabel: '하루 목표' }), on = h('input', { type: 'checkbox', checked: !!x?.alarm, onchange: () => { time.hidden = !on.checked; } }), time = h('input', { type: 'time', value: x?.alarm || '21:00', hidden: !x?.alarm, ariaLabel: '알람 시간' });
    const end = x && Habit.ended(x)?.day || T(), from = h('input', { type: 'date', value: x?.start || '', min: Oldest(), max: end, ariaLabel: '시작한 날' }), fromTip = h('p', { className: 'tip', role: 'status', hidden: true }); from.oninput = () => { const s = from.value, n = x && Habit.real(s) && s > x.start ? Habit.hidden(x, s) : 0; fromTip.textContent = n ? `그 앞의 기록 ${n}일은 숨겨져요. 지우는 것은 아니라서 날짜를 되돌리면 다시 보여요.` : x && Habit.real(s) && s < x.start ? '늘어난 날은 달력에서 눌러 체크할 수 있어요. 체크하기 전에는 빠진 날로 세요.' : ''; fromTip.hidden = !fromTip.textContent; };
    const draw = () => {
      look.replaceChildren(h('button', { type: 'button', className: 'btn', ariaLabel: '이모티콘 고르기', onclick: () => emojiBox('이모티콘 고르기', f => { icon = f ? f.name : ''; draw(); }, true, icon) }, h('span', { className: 'hFace' }, Habit.face(icon) || '🙂'), icon ? '바꾸기' : '고르기'), h('button', { type: 'button', className: 'btn', ariaLabel: '색 고르기', onclick: e => menu(e, [palette(color, c => { color = c; draw(); })]) }, h('i', { style: `background:${(COLORS.find(c => c[0] === color) || COLORS[0])[3]}` }), '색 바꾸기'));
      how.replaceChildren(...[['체크만', false], ['기록까지', true]].map(([t, v]) => h('button', { type: 'button', className: much === v ? 'on' : '', ariaPressed: String(much === v), onclick: () => { much = v; draw(); } }, t)));
      rec.hidden = !much; const mark = h('b', {}, own ? other.value : unit); other.oninput = () => { mark.textContent = other.value; }; other.hidden = !own;
      rec.replaceChildren(h('label', {}, '단위'), h('div', { className: 'hUnits' }, Habit.Units.map(u => h('button', { type: 'button', className: !own && unit === u ? 'on' : '', ariaPressed: String(!own && unit === u), onclick: () => { own = false; unit = u; draw(); } }, u)), h('button', { type: 'button', className: own ? 'on' : '', ariaPressed: String(own), onclick: () => { own = true; draw(); other.focus(); } }, '직접 입력')), other, h('label', {}, '하루 목표'), h('div', { className: 'hType' }, goal, mark, h('small', {}, '비워 두어도 돼요')));
      dows.replaceChildren(chips(days, d => { days = d; draw(); }));
    }; draw();
    const r = await box(x ? '루틴 고치기' : '루틴 추가', h('div', { className: 'hForm' }, h('label', {}, '루틴 이름', name), h('label', {}, '이모티콘과 색'), look, h('label', {}, '기록 방식'), how, rec, h('label', {}, '하는 요일'), dows, x ? [h('label', {}, '시작한 날', from), fromTip] : null, h('label', { className: 'check' }, on, '알람 받기'), time, h('p', { className: 'tip' }, CONFIG.app ? '이미 체크한 날은 안 울려요. 앱을 닫아도 울려요.' : '이미 체크한 날은 안 울려요. 웹은 열려 있을 때만 울리고, PC용과 폰 앱은 닫아 두어도 울려요.')),
      [['취소', null], [x ? '저장' : '추가', () => { const n = name.value.replace(/\s+/g, ' ').trim(); if (!n) { toast('루틴의 이름을 적어 주세요.'); name.focus(); return; } const a = on.checked ? time.value.slice(0, 5) : ''; if (on.checked && !Habit.time(a)) { toast('알람 시간을 골라 주세요.'); return; } const u = own ? other.value.replace(/\s+/g, ' ').trim() : unit, g = goal.value.trim(); if (much && !u) { toast('단위를 적어 주세요.'); other.focus(); return; } if (much && g && !Habit.hun(g)) { toast('목표는 2나 1.5처럼 숫자로 적어 주세요.'); goal.focus(); return; }
        const s = from.value; if (x && s !== x.start && (!Habit.real(s) || s > end || s < Oldest())) { toast(Habit.real(s) && s > T() ? '시작한 날은 오늘까지만 고를 수 있어요.' : Habit.real(s) && s > end ? '시작한 날은 끝낸 날까지만 고를 수 있어요.' : Habit.real(s) ? '시작한 날은 10년 전까지만 고를 수 있어요.' : '시작한 날을 골라 주세요.'); from.focus(); return; }
        return { name: n, icon, color, alarm: a, set: days, ...(x && { start: s }), unit: much ? u : '', goal: much ? Habit.hun(g) : 0 }; }, 1]]); if (!r) return;
    if (x) { const y = get(x.id); if (y) save(y, r); return; }
    const id = Habit.id(), at = Math.max(0, ...all().map(y => y.at)) + 1; if (await save({ id, days: [[T(), r.set]], start: T(), alarm: '', at, done: new Set(), life: [] }, r)) toast('루틴을 추가했어요.');
  }
  function more(e, x) {
    const y = get(x.id) || x, o = Habit.ended(y);
    menu(e, [['고치기', () => edit(get(x.id) || x)], ...o ? [['다시 시작하기', () => again(x)], [o.won ? '멈춘 루틴으로 옮기기' : '이룬 루틴으로 옮기기', () => swap(get(x.id) || x)]] : [['목표를 이뤘어요', () => finish(x, true)], ['멈추기', () => finish(x)]], '-', ['지우기', async () => { if (!await sure(`'${x.name}' 루틴을 지울까요?`, '지금까지 체크한 기록도 함께 지워져요. 되돌릴 수 없어요.' + (Habit.ended(get(x.id) || x) ? '' : " 기록을 남기려면 지우지 말고 '멈추기'를 눌러 주세요."), '지우기')) return; if (who === x.id) who = null; await work(() => store().dropHabit(x.id)); pane(); }]].filter(Boolean));
  }

  // 바탕화면 메모(PC)와 폰 위젯은 하나씩이고, 거기에 담을 루틴을 고른다. 모든 기기가 같다
  async function choose() {
    const l = list(), on = new Set(l.filter(x => !x.hide).map(x => x.id)), el = h('div', { className: 'hPick' }), draw = () => el.replaceChildren(h('p', {}, '고른 루틴만 PC의 바탕화면 메모와 폰의 위젯에 보여요. 알람은 그대로 울려요.'), ...l.map((x, i) => { const k = on.has(x.id); return h('button', { type: 'button', style: tint(x), role: 'checkbox', ariaChecked: String(k), onclick: () => { k ? on.delete(x.id) : on.add(x.id); draw(); el.querySelectorAll('button')[i].focus(); } }, h('i', { className: 'hTap' + (k ? ' yes' : '') }, k ? tick(15) : null), face(x), h('span', {}, x.name)); }));
    draw(); if (!await box('바탕화면과 위젯에 보일 루틴', el, [['취소', null], ['저장', true, 1]])) return; const o = Object.fromEntries(l.filter(x => get(x.id) && x.hide === on.has(x.id)).map(x => [x.id + ' v', on.has(x.id) ? '1' : '0'])); if (Object.keys(o).length && await put(o)) toast('저장했어요.');
  }
  // 엑셀로 내보내기. 폰에서는 저장한 뒤에 보내기와 열기를 묻는 창이 나온다(phone.js의 save)
  function excel() {
    const l = all(); if (!l.length) return; const u = URL.createObjectURL(HabitExcel.file(l)); h('a', { href: u, download: HabitExcel.fileName() }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000); if (!CONFIG.app) toast('엑셀 파일을 저장했어요. 받은 파일(다운로드) 폴더에 있어요.');
  }

  function main(el, top) {
    const was = el.querySelector('.hMain')?.scrollTop || 0, key = tab + day + month; seen = T(); if (who && !get(who)) who = null;
    const tabs = h('div', { className: 'hTabs', role: 'tablist' }, Object.entries(Tabs).map(([k, t]) => h('button', { type: 'button', role: 'tab', ariaSelected: String(k === tab), className: k === tab ? 'on' : '', onclick: () => { tab = k; redraw(); pane(); } }, t)));
    const body = h('div', { className: 'list hMain' }, h('div', { className: 'hTop' }, tabs, h('button', { type: 'button', className: 'hAdd', onclick: () => edit() }, '+ ', h('span', {}, '루틴 '), '추가'), all().length ? ib('More', '더 보기', e => menu(e, [list().length ? ['바탕화면과 위젯에 보일 루틴', choose] : null, ['엑셀로 내보내기', excel]].filter(Boolean))) : null),
      !all().length ? h('div', { className: 'none' }, '아직 루틴이 없어요.', h('br'), '노란 단추를 눌러 매일 하고 싶은 것을 하나 넣어 보세요.', h('br'), h('button', { type: 'button', className: 'btn hTry', onclick: () => put(Habit.examples()) }, '예시 세 가지 넣기')) : tab === 'today' ? list().length ? today() : h('div', { className: 'none' }, '지금 하고 있는 루틴이 없어요.', h('br'), "멈추거나 이룬 루틴은 '통계'에 있어요.") : tab === 'month' ? monthView() : stats());
    el.replaceChildren(...top, body); if (el.hWas?.split('|')[0] === tab) body.scrollTop = was; el.hWas = tab + '|' + key;
  }
  return { main, one, check, write, get, get moving() { return moving; }, left, more, edit, get who() { return who; }, set who(v) { who = v; }, set tab(v) { tab = v; }, old: () => !!seen && seen !== T() };
}
