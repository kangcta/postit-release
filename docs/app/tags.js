// 글을 적다가 #을 치면 그동안 쓴 태그를 커서 아래에 보여 주고 골라 넣게 한다. PC용 TagHelp.cs와 같은 규칙
'use strict';
const TagFind = (() => {
  // 커서 바로 앞에 적고 있는 태그. "# 제목"처럼 뒤를 띄우면 태그가 아니다. line: 줄의 처음부터 커서까지
  const at = line => (line.match(/`/g) || []).length % 2 ? null : /(?<![^\s(*~>,=])#([\p{L}\p{M}\p{N}_/-]*)$/u.exec(line);
  const Cho = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', Jong = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ', no = c => c.charCodeAt(0) - 0xAC00, han = c => c >= '가' && c <= '힣', choOf = c => han(c) ? Cho[Math.floor(no(c) / 588)] : c, low = s => s.toLowerCase();
  function from(tag, i, typed) {
    for (let k = 0; k < typed.length; k++) {
      if (i + k >= tag.length) return false; const t = low(tag[i + k]), y = low(typed[k]); if (t === y || Cho.includes(y) && choOf(t) === y) continue;
      if (k !== typed.length - 1 || !han(y) || !han(t)) return false; const jong = no(y) % 28;
      if (!jong) return Math.floor(no(t) / 28) === Math.floor(no(y) / 28);   // "가"까지 쳤고 태그는 "간"
      return no(t) === no(y) - jong && i + k + 1 < tag.length && choOf(tag[i + k + 1]) === Jong[jong];   // "부각"까지 쳤는데 태그는 "부가ㄱ…": 받침이 다음 글자의 첫소리다
    }
    return true;
  }
  // 얼마나 맞는지: 0 맨 앞부터, 1 중간에, -1 안 맞음. 초성만 쳐도 되고, 아직 덜 친 글자도 맞춰 본다
  const fit = (tag, typed) => { for (let i = 0; i < Math.max(1, tag.length); i++) if (from(tag, i, typed)) return i ? 1 : 0; return -1; };
  // all: 태그 -> 쓴 횟수
  function search(all, typed, most = 7) {
    const l = [...all]; if (l.some(([t]) => low(t) === low(typed)) && !l.some(([t]) => t.length > typed.length && !fit(t, typed))) return [];   // 다 쳤다
    return l.map(([t, n]) => [t, n, fit(t, typed)]).filter(([t, , f]) => f >= 0 && low(t) !== low(typed)).sort((a, b) => a[2] - b[2] || b[1] - a[1] || a[0].localeCompare(b[0], 'ko')).slice(0, most).map(x => x[0]);
  }
  return { at, fit, search };
})();

// 글을 적는 동안 커서 아래에 뜨는 목록. 태그(#)와 문서 연결([[)이 같이 쓴다
// where: { el, line() -> 커서 앞의 글이나 null, rect(n) -> 커서 앞 n글자의 자리, put(n, 글) -> 커서 앞 n글자를 바꾼다 }
// what: { label, at(커서 앞의 글) -> { len: 바꿀 글자 수, typed } 나 null, all(), search(all, typed) -> 고를 것들, key(하나), draw(하나) -> 보일 것, pick(하나, len) }
function listHelp({ h }, where, what) {
  let pop = null, list = [], on = 0, all = null, off = null; const hide = () => { pop?.remove(); pop = null; all = null; };
  const mark = () => [...pop.children].forEach((b, i) => { b.className = i === on ? 'on' : ''; b.ariaSelected = String(i === on); if (i === on) b.scrollIntoView({ block: 'nearest' }); });
  function pick() { const m = what.at(where.line() ?? ''), t = list[on]; hide(); if (m) what.pick(t, m.len); hide(); }
  function show() {
    const line = where.line(), m = line == null ? null : what.at(line); if (!m) { off = null; return hide(); } if (off === line.length - m.len) return;
    all ||= what.all(m.typed); const now = what.search(all, m.typed); if (!now.length) { pop?.remove(); pop = null; return; }
    if (!pop || now.map(what.key).join('\n') !== list.map(what.key).join('\n')) on = 0; list = now; pop?.remove();
    pop = h('div', { className: 'menu tagpop ' + (what.cls || ''), role: 'listbox', ariaLabel: what.label }, list.map((t, i) => h('button', { type: 'button', role: 'option', tabIndex: -1, onpointerdown: e => { if (e.pointerType === 'touch') return; e.preventDefault(); on = i; pick(); }, onmousedown: e => e.preventDefault(), onclick: () => { if (pop) { on = i; pick(); } }, onpointermove: () => { if (on !== i) { on = i; mark(); } } }, what.draw(t)))); document.body.append(pop); mark();
    // 폰에서는 자판이 올라와 자리가 좁다. 적는 줄을 가리지 않게 넓은 쪽에 두고, 넘치면 밀어서 본다
    const r = where.rect(m.len), under = innerHeight - r.bottom - 12, over = r.top - 12, down = pop.offsetHeight <= under || under >= over; pop.style.maxHeight = Math.max(80, down ? under : over) + 'px'; pop.style.overflowY = 'auto'; pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px'; pop.style.top = (down ? r.bottom + 4 : Math.max(8, r.top - pop.offsetHeight - 4)) + 'px';
  }
  const el = where.el; el.addEventListener('input', show); el.addEventListener('compositionend', show); el.addEventListener('blur', hide);
  document.addEventListener('selectionchange', function f() { if (!el.isConnected) { document.removeEventListener('selectionchange', f); hide(); } else if (pop) show(); });
  // 목록이 열려 있을 때의 글쇠. 편집기보다 먼저 받는다. 한글을 조합하던 중의 엔터는 조합이 끝난 뒤에 온다
  el.addEventListener('keydown', e => {
    if (!pop || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return; const k = e.key;
    if (k === 'ArrowDown' || k === 'ArrowUp') { on = (on + (k === 'ArrowDown' ? 1 : list.length - 1)) % list.length; mark(); } else if (k === 'Enter' || k === 'Tab') pick(); else if (k === 'Escape') { const l = where.line(); off = l.length - what.at(l).len; hide(); what.esc?.(what.at(l)); } else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  el.addEventListener('beforeinput', e => { if (pop && !e.isComposing && e.inputType === 'insertParagraph') { e.preventDefault(); e.stopImmediatePropagation(); pick(); } }, true);
  return { show };
}
// count() -> 태그마다 쓴 횟수
const tagHelp = (ui, where, count) => listHelp(ui, where, { label: '태그', at: l => { const m = !DocFind.at(l) && TagFind.at(l); return m ? { len: m[0].length, typed: m[1] } : null; }, all: count, search: TagFind.search, key: t => t, draw: t => '#' + t, pick: (t, n) => where.put(n, '#' + t + ' ') });

// [[을 치면 문서 제목에서만 찾는다. 아무것도 안 치면 최근에 고친 것. PC용 DocHelp.cs와 같은 규칙
const DocFind = (() => {
  const at = l => { const m = /\[\[([^[\]]{0,60})$/.exec(l); return m && !((l.slice(0, m.index).match(/`/g) || []).length % 2) ? { len: m[0].length, typed: m[1] } : null; };
  // all: 최근에 고친 차례의 { t: 제목, n }. 없는 제목이면 맨 끝에 { make: 제목 }
  function search(all, typed, most = 10) {
    const t = typed.normalize('NFC').trim().replace(/\s+/g, ' '), l = []; if (!t) return all.slice(0, most); const more = [];
    for (const d of all) { const f = TagFind.fit(d.t, t); if (f === 0) { l.push(d); if (l.length === most) break; } else if (f > 0 && more.length < most) more.push(d); }
    const same = d => d.t.toLowerCase() === t.toLowerCase(), r = [...l, ...more].slice(0, most).sort((a, b) => same(b) - same(a)), name = Md.title(t); if (name && !all.some(same)) r.push({ make: t }); return r;
  }
  return { at, search };
})();
