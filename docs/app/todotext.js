// 할일 문서의 글: 구글 할일을 메모 글로 바꾼다. PC용(TodoText.cs)과 한 글자도 다르지 않게 적어야 기기끼리 서로 고쳐 적기를 되풀이하지 않는다.
const TodoText = (() => {
  const Title = '내 할일', DoneHead = '## 완료한 할일', Most = 300, TooMany = '  > ...외 ', Days = '일월화수목금토', two = x => String(x).padStart(2, '0');
  const Task = /^(\s*)([-*+]|\d+[.)])\s+\[([ xX])\](?:\s+(.*)|)$/, bullet = /^([-*+]|\d+[.)])\s+/, keep = /^(#{1,6}\s|!\[|\||```|([-*_])\2{2,}$)/;
  const due = /\s*\((~|마감)\s*(?:(\d{4})\s*[/.년-]\s*)?(\d{1,2})\s*[/.월-]\s*(\d{1,2})\s*[일.]?\s*(?:[일월화수목금토])?\)$/;
  const real = (y, m, d) => { const t = new Date(y, m - 1, d); return y >= 1900 && t.getMonth() === m - 1 && t.getDate() === d ? t : null; }, iso = t => `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())}`, today = () => iso(new Date());

  // 해를 안 적은 날짜는 오늘에서 가장 가까운 쪽으로 본다
  function guess(m, d) {
    const n = new Date(), now = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()), far = t => Math.abs(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) - now); let best = null;
    for (let y = n.getFullYear() - 1; y <= n.getFullYear() + 1; y++) { const t = real(y, m, d); if (t && (!best || far(t) < far(best))) best = t; }
    return best;
  }
  function dateText(s, mark) {
    const p = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''), t = p && real(+p[1], +p[2], +p[3]); if (!t) return '';
    const g = guess(+p[2], +p[3]); return ` ${mark}${g && iso(g) === s ? '' : +p[1] + '/'}${+p[2]}/${+p[3]} ${Days[t.getDay()]})`;
  }
  const dueText = s => dateText(s, '(~'), deadText = s => dateText(s, '(마감 ');
  // 제목 끝에 적힌 날짜와 마감일을 떼어 낸다
  function takeDates(x, title) {
    for (let i = 0; i < 2; i++) {
      const m = due.exec(title), t = m && (m[2] ? real(+m[2], +m[3], +m[4]) : guess(+m[3], +m[4])); if (!t) break;
      title = title.slice(0, m.index).trim(); if (m[1] === '마감') x.dead = iso(t); else x.due = iso(t);
    }
    x.title = title;
  }
  const cleanTitle = t => { t = (t || '').replace(/\s+/g, ' ').trim(); return due.test(t) ? t.replaceAll('(~', '( ~').replaceAll('(마감', '( 마감') : t; };
  const cleanNotes = t => Md.norm(t || '').split('\n').map(l => l.trimEnd()).join('\n').replace(/^\n+|\n+$/g, '');

  // parts: 문서 안의 칸 [{ label, list }]. 목록 하나만 고른 문서는 label이 비어 있고 칸 제목을 적지 않는다
  function parse(text, parts) {
    const p = { top: [], under: new Map(), todos: [] }, ls = text.split('\n'), part = l => parts.find(s => s.label && l === '## ' + s.label); let i = 0, list = parts[0]?.list ?? null, open = null, below = false, fence = false, last = null;
    while (i < ls.length && !ls[i].trim()) i++;
    if (i < ls.length) { const l = ls[i].trimEnd(); if (!Task.test(l) && l !== DoneHead && !part(l)) { p.top.push(l); i++; } }   // 첫 줄은 문서 제목
    const free = l => { if (last) last.free.push(l); else if (open != null) p.under.set(open, [...p.under.get(open) || [], l]); else p.top.push(l); };
    for (; i < ls.length; i++) {
      const l = ls[i].trimEnd(); let t = l.trim(), m;
      if (t.startsWith('```')) { fence = !fence; free(l); continue; } if (fence) { free(l); continue; }
      if (!t || l.startsWith(TooMany)) continue;
      if (l === DoneHead) { below = true; last = open = null; continue; }
      if (m = part(l)) { list = open = m.list; below = false; last = null; continue; }
      if (m = Task.exec(l)) { last = { done: m[3] !== ' ', below, list, notes: '', free: [] }; takeDates(last, (m[4] || '').trim()); p.todos.push(last); continue; }
      if (t[0] === '>' && last && !last.free.length) { t = t.slice(1).replace(/^ /, ''); last.notes += (last.notes ? '\n' : '') + t; continue; }
      if (t[0] === '>' || keep.test(t) || Md.onlyTags(t)) { free(l); continue; }
      t = t.replace(bullet, '').trim(); if (!t || t === '-') continue;
      last = { list, below, notes: '', free: [] }; takeDates(last, t); p.todos.push(last);   // 네모 없이 그냥 적은 줄도 할일로 본다
    }
    return p;
  }
  // 글에서 읽은 할일이 어느 할일인지 제목으로 찾아 id를 붙인다
  function name(lines, all) {
    const left = [...all];
    for (let step = 0; step < 3; step++) for (const t of lines) if (t.id == null) {
      const i = left.findIndex(x => x.title === t.title && (step > 1 || !!x.done === !!t.done) && (step > 0 || (x.due || '') === (t.due || '') && (t.below || x.list === t.list)));
      if (i >= 0) t.id = left.splice(i, 1)[0].id;
    }
  }
  const byDone = (a, b) => (a.doneAt || '') !== (b.doneAt || '') ? (a.doneAt || '') < (b.doneAt || '') ? 1 : -1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  // was: 지금 글을 읽은 것(할일이 아닌 줄을 옮겨 적는다). todos: 목록 id -> 할일들
  function write(was, parts, todos) {
    const open = new Map(parts.map(s => [s.list, todos.get(s.list).filter(t => !t.done).slice(0, Most)])), shown = new Set([...open.values()].flat().map(t => t.id));
    const top = [...was.top], under = new Map(), after = new Map(), put = (m, k, v) => m.set(k, [...m.get(k) || [], ...v]);
    for (const [k, v] of was.under) if (open.has(k)) under.set(k, [...v]); else top.push(...v);
    let at = null, where = null;
    for (const t of was.todos) {   // 할일이 아닌 줄은 바로 위 할일을 따라간다. 그 할일이 없어졌으면 그 앞의 것에 붙인다
      if (t.list !== where) { where = t.list; at = null; } if (t.id != null && shown.has(t.id)) at = t.id;
      if (!t.free.length) continue; if (at != null) put(after, at, t.free); else if (parts.length > 1 && where != null && open.has(where)) put(under, where, t.free); else top.push(...t.free);
    }
    const o = []; if (!top.length || !was.top.length) o.push('# ' + Title); o.push(...top, '');
    for (const s of parts) {
      if (s.label) { if (o.at(-1) !== '') o.push(''); o.push('## ' + s.label); } o.push(...under.get(s.list) || []);
      for (const t of open.get(s.list)) {
        const pad = t.parent != null && shown.has(t.parent) ? '  ' : ''; o.push(pad + '- [ ] ' + t.title + dueText(t.due) + deadText(t.dead));
        if (t.notes) o.push(...t.notes.split('\n').map(n => (pad + '  > ' + n).trimEnd())); o.push(...after.get(t.id) || []);
      }
      const over = todos.get(s.list).filter(t => !t.done).length - open.get(s.list).length; if (over > 0) o.push(`${TooMany}${over}개는 Google Tasks에서 볼 수 있어요`);
    }
    const done = parts.flatMap(s => todos.get(s.list)).filter(t => t.done).sort(byDone).slice(0, 50);
    if (done.length) { if (o.at(-1) !== '') o.push(''); o.push(DoneHead, ...done.map(t => '- [x] ' + t.title)); }
    return o.join('\n').replace(/\n+$/, '');
  }
  // 글의 첫 제목을 정해진 제목으로 바꾼다
  function withTitle(text) { const l = text.split('\n'); if (/^#{1,6}(\s|$)/.test(l[0]) && !l[0].startsWith('## ') || !l[0].trim()) l[0] = '# ' + Title; else l.unshift('# ' + Title); return l.join('\n'); }
  // 지금 글을 구글의 것에 맞춰 다시 적은 글
  function redraw(text, seen, parts, todos) { const was = parse(withTitle(text), seen); name(was.todos, [...todos.values()].flat()); return write(was, parts, todos); }
  // 문서에 따로 적어 둔, 할일이 아닌 줄
  function rest(text, parts) { const p = parse(withTitle(text), parts); return [...p.top.slice(1), ...[...p.under.values()].flat(), ...p.todos.flatMap(t => t.free)].join('\n').trim(); }
  return { Title, takeDates, DoneHead, parse, write, redraw, rest, name, byDone, cleanTitle, cleanNotes, dueText, deadText, today };
})();
