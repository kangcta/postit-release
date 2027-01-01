// 알람의 규칙: "싱크메모 알람.json"의 한 줄을 읽고 적고, 다음 시각을 셈한다. PC용 Alarm.cs와 같다. 시각은 기기의 시계 기준이다.
const Alarm = {
  two: x => String(x).padStart(2, '0'),
  put: d => d ? `${d.getFullYear()}-${Alarm.two(d.getMonth() + 1)}-${Alarm.two(d.getDate())} ${Alarm.two(d.getHours())}:${Alarm.two(d.getMinutes())}` : '',
  get(s) { const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)$/.exec(s || ''); return m ? new Date(m[1], m[2] - 1, m[3], m[4], m[5]) : null; },
  read(id, v) {
    let p = String(v ?? '').split('\n'), todo = null, title = null; if (p[0] === 'todo' && p.length > 8) { [, todo, title] = p; p = p.slice(3); }
    const due = p.length > 5 && Alarm.get(p[2]); if (!due) return null;
    return { id, name: p[0], born: p[1], due, snooze: Alarm.get(p[3]), repeat: p[4], day: parseInt(p[5]) || due.getDate(), todo, title, raw: v };
  },
  write: a => (a.todo != null ? `todo\n${a.todo}\n${a.title || ''}\n` : '') + [a.name, a.born, Alarm.put(a.due), Alarm.put(a.snooze), a.repeat, a.day].join('\n'),
  at: a => a.snooze || a.due,
  // now보다 뒤에 오는 다음 시각. day는 매달 반복에서 고른 날짜(31일이면 30일까지인 달에는 마지막 날)
  next(due, repeat, day, now) {
    let d = new Date(due);
    while (repeat && d <= now) {
      if (repeat === 'day' || repeat === 'week') d.setDate(d.getDate() + (repeat === 'day' ? 1 : 7));
      else if (repeat === 'month') { const y = d.getFullYear(), m = d.getMonth() + 1; d = new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()), d.getHours(), d.getMinutes()); }
      else break;
    }
    return d;
  },
  clock: t => (t.getHours() < 12 ? '오전 ' : '오후 ') + (t.getHours() % 12 || 12) + '시' + (t.getMinutes() ? ` ${t.getMinutes()}분` : ''),
  dayText: t => `${t.getMonth() + 1}월 ${t.getDate()}일(${'일월화수목금토'[t.getDay()]})`,
  again: a => ({ day: '매일', week: '매주', month: '매달' })[a.repeat] || '',
  short: a => { const t = Alarm.at(a), r = Alarm.again(a); return `${Alarm.two(t.getMonth() + 1)}.${Alarm.two(t.getDate())}(${'일월화수목금토'[t.getDay()]}) ${Alarm.two(t.getHours())}:${Alarm.two(t.getMinutes())}${r && ' ' + r}`; },
  text: (a, t = Alarm.at(a)) => { const r = Alarm.again(a); return `${Alarm.dayText(t)} ${Alarm.clock(t)}${r && ', ' + r}`; },
  // 울리는 창의 시각. 놓친 것은 어느 날이었는지 알아야 해서 날짜까지
  when: (a, late) => late || !Alarm.again(a) ? Alarm.text(a, a.due) : `${{ day: '매일', week: `매주 ${'일월화수목금토'[a.due.getDay()]}요일`, month: `매달 ${a.day}일` }[a.repeat]} ${Alarm.clock(a.due)}`,
  // 모아보기의 칸
  groups: ['확인 안 한 알람', '오늘', '내일', '7일 이내', '한 달 이내', '그 이후'],
  group(a, now = new Date()) {
    const t = Alarm.at(a), end = (d, m = 0) => new Date(now.getFullYear(), now.getMonth() + m, now.getDate() + d + 1);
    return t <= now ? 0 : t < end(0) ? 1 : t < end(1) ? 2 : t < end(7) ? 3 : t < end(0, 1) ? 4 : 5;
  }
};
