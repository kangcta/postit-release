// 서식 줄에서 여는 창들: 표(칸 수 고르기, 표 창), 이모티콘, 링크. 모양과 규칙은 PC용(src/Table.cs, Emoji.cs, RichEdit.cs)과 같다.
// 화면 부품(h, box, menu 등)은 app.js에서 받는다.
function sheets({ h, box, menu, shut, toast, sure }) {
const Most = 2000;   // 표에 넣을 수 있는 칸 수

// 표의 칸 수를 고르는 판
function tableSize(e, go) {
  const say = h('b', {}, '칸 수를 골라 주세요'), g = h('div', { className: 'size8' }), box = h('div', { style: 'padding:6px' }, say, g, h('small', {}, '맨 윗줄은 제목 칸이에요. 나중에 더하거나 지울 수 있어요.'));
  const cells = Array.from({ length: 80 }, (_, i) => {
    const r = i >> 3, c = i & 7, b = h('button', { type: 'button', ariaLabel: `가로 ${c + 1}칸, 세로 ${r + 1}줄`, onclick: () => { shut(); go(r + 1, c + 1); } });
    b.onpointerenter = b.onfocus = () => { say.textContent = b.ariaLabel; cells.forEach((x, k) => x.classList.toggle('on', k >> 3 <= r && (k & 7) <= c)); }; b.onpointerdown = x => x.preventDefault(); return b;
  });
  g.append(...cells); menu(e, [box], 1);
}

// 표 창: 엑셀처럼 칸에 바로 적는다. t는 { rows, align }이고 저장하면 마크다운 글을 돌려준다.
async function tableBox(t, made) {
  let row = 0, col = 0, changed = false, stay = t.rows.length, merged = (t.merged || []).map(m => ({ ...m })), chosen = null, from = null, sweep = false; const align = [...t.align], body = h('tbody'), auto = CSS.supports('field-sizing', 'content');
  const fit = b => { if (!auto) { b.style.height = 'auto'; b.style.height = b.scrollHeight + 'px'; } };
  const cell = v => { const b = h('textarea', { rows: 1, value: v, oninput: () => { changed = true; fit(b); }, onfocus: () => { [row, col] = b.at; } }); return b; };
  const cells = t.rows.map(r => r.map(cell)), fresh = () => align.map(() => cell(''));
  // 합친 칸 { r, c, h, w }. 글은 왼쪽 위 칸에만 있다
  const of = (r, c) => Md.spotAt(merged, r, c), big = m => m.h * m.w > 1, tint = () => cells.flat().forEach(b => b.parentNode?.classList.toggle('on', !!chosen && Md.meets(chosen, { r: b.at[0], c: b.at[1], h: 1, w: 1 }))), drop = () => { if (chosen) { chosen = null; tint(); } };
  const around = (a, b) => { const r = Math.min(a.r, b.r), c = Math.min(a.c, b.c); return { r, c, h: Math.max(a.r + a.h, b.r + b.h) - r, w: Math.max(a.c + a.w, b.c + b.w) - c }; };
  const choose = (a, b) => { let s = around(a, b); for (let more = true; more;) { more = false; for (const m of merged) if (Md.meets(m, s)) { const w = around(s, m); if (w.h !== s.h || w.w !== s.w) { s = w; more = true; } } } chosen = s; tint(); };   // 합친 칸이 걸치면 다 들어가게 넓힌다
  const go = (r, c) => { ({ r, c } = of(r, c)); const b = cells[r][c]; b.focus(); b.select(); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
  const lay = () => { const r = Math.min(row, cells.length - 1), c = Math.min(col, align.length - 1); chosen = null; body.replaceChildren(...cells.map((l, i) => h('tr', {}, l.map((b, k) => { b.at = [i, k]; b.ariaLabel = `${i + 1}째 줄 ${k + 1}째 칸`; const m = of(i, k); if (m.r !== i || m.c !== k) { b.remove(); return null; } return h('td', { colSpan: m.w, rowSpan: m.h }, b); })))); row = r; col = c; if (body.isConnected) { cells.flat().forEach(fit); go(r, c); } };
  const full = (r, c) => r * c > Most && (toast('칸이 너무 많아 표에 다 넣을 수 없어요.'), true);
  const tool = (name, tip, f) => h('button', { type: 'button', className: 'pill', title: tip, onclick: () => { f(); changed = true; lay(); } }, name);
  // 글이 든 칸이 여럿이면 차례대로 줄을 바꿔 잇는다
  function join() {
    const a = chosen; if (!a || !big(a)) return toast('합칠 칸들을 마우스로 끌어서 고른 뒤 눌러 주세요. 폰에서는 칸을 길게 누른 뒤 끌어요.'); const l = Md.inside(a).map(([r, c]) => cells[r][c]), s = l.map(b => b.value.trim()).filter(Boolean).join('\n'); l.forEach(b => { b.value = ''; }); l[0].value = s;
    merged = merged.filter(m => !Md.meets(m, a)); merged.push(a); row = a.r; col = a.c; stay = Math.max(stay, a.r + a.h);
  }
  function split() { const a = chosen || of(row, col), n = merged.length; merged = merged.filter(m => !Md.meets(m, a)); if (merged.length === n) toast('합친 칸이 아니에요. 합쳐 둔 칸을 누른 뒤 눌러 주세요.'); row = a.r; col = a.c; }
  const tools = h('div', { className: 'chips' }, tool('+ 줄 추가', '지금 칸 아래에 한 줄', () => { if (full(cells.length + 1, align.length)) return; const m = of(row, col), at = m.r + m.h; for (const x of merged) if (x.r >= at) x.r++; else if (x.r + x.h > at) x.h++; cells.splice(row = at, 0, fresh()); stay++; }), tool('+ 칸 추가', '지금 칸 오른쪽에 한 칸', () => { if (full(cells.length, align.length + 1)) return; const m = of(row, col), at = m.c + m.w; for (const x of merged) if (x.c >= at) x.c++; else if (x.c + x.w > at) x.w++; col = at; align.splice(col, 0, ''); cells.forEach(r => r.splice(col, 0, cell(''))); }),
    tool('줄 지우기', '지금 칸이 있는 가로줄', () => { if (cells.length > 1) { for (const m of merged) { if (m.r === row && m.h > 1) cells[row + 1][m.c].value = cells[row][m.c].value; if (m.r > row) m.r--; else if (m.r + m.h > row) m.h--; } cells.splice(row, 1); merged = merged.filter(big); stay = Math.max(1, stay - 1); } }), tool('칸 지우기', '지금 칸이 있는 세로줄', () => { if (align.length > 1) { for (const m of merged) { if (m.c === col && m.w > 1) cells[m.r][col + 1].value = cells[m.r][col].value; if (m.c > col) m.c--; else if (m.c + m.w > col) m.w--; } align.splice(col, 1); cells.forEach(r => r.splice(col, 1)); merged = merged.filter(big); } }),
    tool('칸 합치기', '합칠 칸들을 마우스로 끌어 고른 뒤 누르세요 (Shift를 누른 채 눌러도 골라져요)', join), tool('칸 나누기', '합친 칸을 원래대로 나눠요', split));
  body.addEventListener('keydown', e => {
    if (e.isComposing) return; const b = e.target, r = row, c = col, w = align.length, me = of(r, c); if (e.key === 'Delete' && chosen) { e.preventDefault(); for (const [y, x] of Md.inside(chosen)) cells[y][x].value = ''; changed = true; return drop(); } if (e.key !== 'Shift' && e.key !== 'Control' && e.key !== 'Alt') drop(); const grow = () => { cells.push(fresh()); lay(); };
    if (e.key === 'Tab') { const d = e.shiftKey ? -1 : 1; let n = r * w + c + d; while (n >= 0 && n < cells.length * w) { const m = of(Math.floor(n / w), n % w); if (m.r * w + m.c === n) break; n += d; } if (n < 0) return; e.preventDefault(); if (n >= cells.length * w) { if (full(cells.length + 1, w)) return; grow(); } go(Math.floor(n / w), n % w); }
    else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (e.altKey || e.shiftKey) { b.setRangeText('\n', b.selectionStart, b.selectionEnd, 'end'); changed = true; fit(b); return; } if (r + me.h >= cells.length) { if (full(cells.length + 1, w)) return; grow(); } go(r + me.h, c); }
    else if (e.key === 'Enter') { e.preventDefault(); b.closest('.box').querySelector('.main1').click(); }
    else if (e.key === 'ArrowUp' && r && !b.value.slice(0, b.selectionStart).includes('\n')) { e.preventDefault(); go(r - 1, c); }
    else if (e.key === 'ArrowDown' && r + me.h < cells.length && !b.value.slice(b.selectionEnd).includes('\n')) { e.preventDefault(); go(r + me.h, c); }
  });
  // 누른 채 다른 칸으로 가면 글이 아니라 칸을 고른다. 폰에서는 길게 누른 뒤 끈다
  const hit = e => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('.sheet td')?.firstChild; return b && body.contains(b) ? b : null; }, stop = () => { from = null; sweep = false; clearTimeout(hold); body.classList.remove('sweep'); }; let hold = 0;
  body.addEventListener('pointerdown', e => {
    const b = hit(e); if (!b || e.button) return; if (e.shiftKey && b.at !== undefined && document.activeElement !== b) { e.preventDefault(); return choose(of(row, col), of(...b.at)); }
    drop(); if (e.pointerType === 'mouse') from = b; else { const x = e.clientX, y = e.clientY; hold = setTimeout(() => { from = b; sweep = true; body.classList.add('sweep'); choose(of(...b.at), of(...b.at)); navigator.vibrate?.(15); }, 450); body.onpointermove = m => { if (!sweep && Math.hypot(m.clientX - x, m.clientY - y) > 8) clearTimeout(hold); }; }
  });
  body.addEventListener('dragstart', e => e.preventDefault());   // 골라진 글이 다른 칸으로 끌려가지 않게
  body.addEventListener('touchmove', e => { if (sweep) e.preventDefault(); }, { passive: false }); body.addEventListener('contextmenu', e => { if (sweep) e.preventDefault(); });
  body.addEventListener('pointermove', e => {
    if (!from || e.pointerType === 'mouse' && !(e.buttons & 1)) return; const b = hit(e); if (!b || b === from && !sweep) return;
    if (!sweep) { sweep = true; body.classList.add('sweep'); from.setSelectionRange(from.selectionStart, from.selectionStart); } e.preventDefault(); choose(of(...from.at), of(...b.at)); if (b === from && e.pointerType === 'mouse') drop();
  });
  for (const k of ['pointerup', 'pointercancel']) body.addEventListener(k, stop); body.addEventListener('input', drop);
  // 엑셀에서 복사한 여러 칸은 지금 칸부터 펼쳐 넣는다
  body.addEventListener('paste', e => {
    const s = Md.tabs(e.clipboardData.getData('text/plain'), e.clipboardData.getData('text/html')); if (s.length === 1 && s[0].length === 1) return; e.preventDefault(); const r0 = row, c0 = col, w = Math.max(align.length, c0 + s[0].length);
    if (full(Math.max(cells.length, r0 + s.length), w)) return; while (align.length < w) { align.push(''); cells.forEach(r => r.push(cell(''))); } while (cells.length < r0 + s.length) cells.push(fresh());
    s.forEach((l, i) => l.forEach((v, k) => { cells[r0 + i][c0 + k].value = v; })); const here = { r: r0, c: c0, h: s.length, w: s[0].length }; merged = [...merged.filter(m => !Md.meets(m, here)), ...s.merged.map(m => ({ ...m, r: m.r + r0, c: m.c + c0 }))]; changed = true; lay();
  });
  lay();
  const v = h('div', { onkeydown: e => { if (e.key === 'Escape') { e.stopPropagation(); v.closest('.box').querySelector('.acts button').click(); } } }, tools, h('div', { className: 'sheet' }, h('table', {}, body)), h('p', { className: 'tip' }, 'Tab: 다음 칸, Enter: 아래 칸, Alt+Enter: 칸 안에서 줄 바꾸기. 칸 합치기: 마우스로 여러 칸을 끌어 고른 뒤 단추를 눌러요'));
  const p = box(made ? '표 넣기' : '표 고치기', v, [['취소', async () => !changed || await sure('저장하지 않고 닫을까요?', '표에 적은 내용이 사라져요.', '닫기') ? null : undefined], ['확인', () => {
    const rows = cells.map(r => r.map(b => b.value.trim())); while (rows.length > stay && !merged.some(m => m.r + m.h === rows.length) && rows.at(-1).every(x => !x)) rows.pop(); return Md.toTable(rows, align, merged);
  }, 1]], 1);
  cells.flat().forEach(fit); go(0, 0); return p;
}

// 이모티콘. 목록과 우리말 이름은 PC용과 같다(emoji.txt, tools/web.py가 만든다). icon이면 하나를 고르면 닫힌다.
let faces = null, faceTab = 1;
const FaceTabs = [['최근'], ['얼굴', 0], ['사람', 1], ['동물·자연', 3], ['음식', 4], ['장소·교통', 5], ['활동', 6], ['물건', 7], ['기호', 8], ['깃발', 9]];
async function emojiBox(title, pick, icon, now) {
  try { faces ||= (await (await fetch('emoji.txt')).text()).trim().split('\n').map(l => { const [name, group, text, words] = l.split('\t'); return { name, group: +group, text, words }; }); } catch { return toast('이모티콘을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'); }
  let recent = []; try { recent = JSON.parse(localStorage.getItem('thync-emoji')) || []; } catch { } if (!faceTab && !recent.length) faceTab = 1;
  const find = h('input', { placeholder: '찾기 (예: 돈, 하트, 전화)', ariaLabel: '이모티콘 찾기', oninput: () => draw() }), tabs = h('div', { className: 'chips' }), grid = h('div', { className: 'faces' }); let close = null;
  const one = f => { const b = h('button', { type: 'button', title: f.words.split('|')[0], className: f.name === now ? 'on' : '', onclick: () => { recent = [f.name, ...recent.filter(x => x !== f.name)].slice(0, 40); try { localStorage.setItem('thync-emoji', JSON.stringify(recent)); } catch { } pick(f); if (icon) close(); else b.focus({ preventScroll: true }); } }, f.text); return b; };
  const draw = () => {
    const q = find.value.trim(); tabs.replaceChildren(...FaceTabs.map(([t], i) => h('button', { type: 'button', className: 'pill' + (!q && i === faceTab ? ' day' : ''), onclick: () => { faceTab = i; find.value = ''; draw(); } }, t)));
    const l = q ? faces.filter(f => f.words.includes(q)).sort((a, b) => b.words.split('|').includes(q) - a.words.split('|').includes(q)).slice(0, 200) : faceTab ? faces.filter(f => f.group === FaceTabs[faceTab][1]) : recent.map(n => faces.find(f => f.name === n)).filter(Boolean);
    grid.replaceChildren(...l.length ? l.map(one) : [h('p', {}, q ? '찾는 이모티콘이 없어요. 다른 말로 찾아 보세요.' : '여기에는 최근에 고른 것이 모여요.')]); grid.scrollTop = 0;
  };
  draw(); const body = h('div', {}, find, tabs, grid, icon ? null : h('p', { className: 'tip' }, '여러 개를 이어서 눌러도 돼요.')); close = () => body.closest('.box').querySelector('.main1').click();
  await box(title, body, [...icon && now ? [['기본 아이콘으로', () => { pick(null); return null; }]] : [], ['닫기', null, 1]], 1);
}

// 링크 넣기와 고치기. { name, url }을 돌려주고, 링크를 풀면 url이 빈 글이다.
function linkBox(name, url) {
  const have = !!(name && url), n = h('input', { value: name, maxLength: 300 }), u = h('input', { value: url, inputMode: 'url', autocapitalize: 'off', placeholder: 'https://' });
  const p = box(have ? '링크 고치기' : '링크 넣기', h('div', {}, h('label', {}, '보이는 글자', n), h('label', {}, '주소', u)), [...have ? [['링크 풀기', () => ({ name: n.value.trim() || name, url: '' })]] : [], ['취소', null], [have ? '고치기' : '넣기', () => {
    let v = u.value.trim(); if (!v || /[\s)]/.test(v)) { toast(v ? '주소에 빈칸이나 괄호가 있어요.' : '주소를 적어 주세요.'); return; } if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v; if (/^(javascript|data|vbscript):/i.test(v)) { toast('이 주소는 넣을 수 없어요.'); return; }
    return { name: n.value.trim() || v, url: v };
  }, 1]]); (name ? u : n).select(); return p;
}

return { tableSize, tableBox, emojiBox, linkBox };
}
