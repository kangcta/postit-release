// 보이는 그대로 고치기: 문단(줄) 하나가 div 하나. 글 규칙은 md.js가 맡고, 여기는 커서와 자판을 맡는다.
class Editor {
  units = new WeakMap(); past = []; next = []; busy = false;
  constructor(root, { change, attach, open }) {
    this.root = root; this.change = change; this.attach = attach;
    root.contentEditable = 'true'; root.spellcheck = false;
    root.addEventListener('compositionstart', () => { this.busy = true; });
    root.addEventListener('compositionend', () => { this.busy = false; this.touched(); });
    root.addEventListener('beforeinput', e => this.before(e));
    root.addEventListener('input', () => { if (!this.busy) { this.shortcut(); this.touched(); } });
    root.addEventListener('keydown', e => this.key(e));
    root.addEventListener('paste', e => this.paste(e));
    root.addEventListener('drop', e => { e.preventDefault(); this.files([...e.dataTransfer.files]); });
    root.addEventListener('dragover', e => e.preventDefault());
    root.addEventListener('click', e => {
      const l = e.target.closest('.l');
      if (l?.classList.contains('task') && e.clientX < l.getBoundingClientRect().left + parseFloat(getComputedStyle(l).paddingLeft)) return this.check(l);
      open(e);
    });
  }
  set(text) { this.root.innerHTML = ''; this.root.append(...this.make(Md.read(text))); this.past = []; this.next = []; this.last = text; this.when = 0; }
  make(us) {
    return us.map(u => { const t = document.createElement('template'); t.innerHTML = Md.row(u); const el = t.content.firstChild; this.units.set(el, u); return el; });
  }

  // ---- 화면 -> 문단들 ----
  segs(node) {
    const r = [];
    const walk = (n, st) => {
      if (n.nodeType === 3) { const t = n.data.replace(/\u200b/g, '').replace(/\u00a0/g, ' ').replace(/\n/g, ' '); if (t) Md.add(r, { ...st, t }); return; }
      if (n.nodeType === 1) {
        if (n.classList.contains('link1')) { for (const g of Md.inline(n.dataset.x)) Md.add(r, g); return; }   // 카드는 보이는 모습일 뿐, 글로는 보통 링크다
        if (n.dataset.x != null) { r.push({ x: n.dataset.x }); return; }
        const g = { ...st }, tag = n.tagName, c = n.style;
        if (/^(B|STRONG)$/.test(tag) || +c.fontWeight >= 600 || c.fontWeight === 'bold') g.b = 1; if (/^(I|EM)$/.test(tag)) g.i = 1; if (/^(S|STRIKE|DEL)$/.test(tag)) g.s = 1;
        if (tag === 'MARK') g.m = n.classList.contains('pink') ? 'pink' : 'yellow'; if (tag === 'CODE') g.k = 1; if (n.dataset.c) g.c = n.dataset.c; if (n.dataset.u) g.u = n.dataset.u;
        n.childNodes.forEach(k => walk(k, g)); return;
      }
      n.childNodes.forEach(k => walk(k, st));
    };
    node.childNodes.forEach(k => walk(k, {})); return r;
  }
  unit(el, prev) {
    let u = this.units.get(el);
    if (!u) { u = prev && el.className === prev.el.className ? { kind: prev.u.kind, pre: prev.u.pre || '', box: prev.u.box } : { kind: 'text', pre: '' }; this.units.set(el, u); }
    return u.kind === 'block' && el.querySelector?.('[data-x]') ? { ...u, segs: this.segs(el) } : u.kind === 'block' ? { kind: 'text', pre: '', segs: this.segs(el) } : { ...u, segs: this.segs(el) };
  }
  tidy() {   // 브라우저가 줄 밖에 만든 글을 줄로 감싼다
    for (const n of [...this.root.childNodes]) if (!(n.nodeType === 1 && n.classList.contains('l'))) {
      if (n.nodeType === 3 && !n.data.trim() || n.nodeName === 'BR') { if (this.root.childNodes.length > 1) { n.remove(); continue; } }
      const d = document.createElement('div'); d.className = 'l text'; n.replaceWith(d); if (n.nodeName === 'BR') d.append(n); else if (n.nodeType === 1) d.append(...n.childNodes); else d.append(n);
    }
    if (!this.root.firstChild) { this.root.append(...this.make([{ kind: 'text', pre: '', segs: [] }])); }
  }
  all() { this.tidy(); let prev = null; return [...this.root.children].map(el => { const u = this.unit(el, prev); prev = { el, u }; return u; }); }
  get text() { return Md.write(this.all()); }

  // ---- 커서: 줄 번호와 글자 번호 ----
  len(segs) { return segs.reduce((n, g) => n + (g.x != null ? 1 : g.t.length), 0); }
  spot(node, off) {
    if (node === this.root) { const el = this.root.children[off]; return el ? [off, 0] : [this.root.children.length - 1, this.len(this.segs(this.root.lastElementChild))]; }
    let el = node; while (el && el.parentNode !== this.root) el = el.parentNode; if (!el) return null;
    const r = document.createRange(); r.setStart(el, 0); r.setEnd(node, off);
    return [[...this.root.children].indexOf(el), this.len(this.segs(r.cloneContents()))];
  }
  sel() {
    const s = getSelection(); if (!s.rangeCount || !this.root.contains(s.anchorNode)) return this.lastSel || null;
    const r = s.getRangeAt(0); const a = this.spot(r.startContainer, r.startOffset), b = this.spot(r.endContainer, r.endOffset); return a && b ? this.lastSel = { a, b, one: r.collapsed } : null;
  }
  point([i, off]) {
    const el = this.root.children[Math.min(i, this.root.children.length - 1)]; let found = null;
    const walk = n => {
      if (found) return;
      if (n.nodeType === 3) { if (off <= n.length) found = [n, off]; else off -= n.length; return; }
      if (n.dataset?.x != null) { const p = n.parentNode, k = [...p.childNodes].indexOf(n); if (off <= 0) found = [p, k]; else if (off === 1) found = [p, k + 1]; else off--; return; }
      n.childNodes.forEach(walk);
    };
    walk(el); return found || [el, el.lastChild?.nodeName === 'BR' ? 0 : el.childNodes.length];
  }
  put(a, b = a) {
    const p = this.point(a), q = this.point(b), s = getSelection(); this.root.focus({ preventScroll: true });
    s.setBaseAndExtent(p[0], p[1], q[0], q[1]); this.lastSel = { a, b, one: a[0] === b[0] && a[1] === b[1] };
    const el = this.root.children[a[0]]; el?.scrollIntoView({ block: 'nearest' });
  }
  cut(segs, from, to = 1e9) {
    const r = []; let at = 0;
    for (const g of segs) { const n = g.x != null ? 1 : g.t.length, x = Math.max(from - at, 0), y = Math.min(to - at, n); at += n; if (y > x) r.push(g.x != null ? g : { ...g, t: g.t.slice(x, y) }); }
    return r;
  }
  replace(from, count, us) { const els = [...this.root.children].slice(from, from + count), fresh = this.make(us), ref = els.at(-1)?.nextSibling || null; els.forEach(e => e.remove()); fresh.forEach(f => this.root.insertBefore(f, ref)); this.draw?.(this.root); }

  // ---- 바뀐 것 알리기와 되돌리기 ----
  touched() {
    const t = this.text; if (t === this.last) return;
    const s = this.sel(), now = Date.now();
    if (now - this.when > 700 || !this.past.length) this.past.push({ t: this.last, at: this.at }); if (this.past.length > 200) this.past.shift();
    this.when = now; this.at = s?.a; this.next = []; this.last = t; this.change(t);
  }
  step(from, to) {
    const s = from.pop(); if (!s) return; to.push({ t: this.last, at: this.at });
    this.root.innerHTML = ''; this.root.append(...this.make(Md.read(s.t))); this.draw?.(this.root); this.last = s.t; this.at = s.at; this.when = 0; if (s.at) this.put(s.at); this.change(s.t);
  }
  undo() { this.step(this.past, this.next); } redo() { this.step(this.next, this.past); }

  // ---- 자판 ----
  drop() {   // 골라 둔 글 지우기
    const s = this.sel(); if (!s || s.one) return s?.a;
    const us = this.all(), [i, x] = s.a, [j, y] = s.b, head = us[i];
    const u = head.kind === 'block' ? { kind: 'text', pre: '' } : { ...head };
    u.segs = [...head.kind === 'block' && !x ? [] : this.cut(head.segs, 0, x), ...this.cut(us[j].segs, y)]; this.replace(i, j - i + 1, [u]); this.put([i, x]); return [i, x];
  }
  enter() {
    const at = this.drop(); if (!at) return; const us = this.all(), [i, x] = at, u = us[i];
    if (u.kind === 'block') { const after = x > 0; this.replace(i, 1, after ? [u, { kind: 'text', pre: '', segs: [] }] : [{ kind: 'text', pre: '', segs: [] }, u]); return this.put(after ? [i + 1, 0] : [i, 0]); }
    const l = this.cut(u.segs, 0, x), r = this.cut(u.segs, x), list = /bullet|num|task|quote/.test(u.kind);
    if (u.kind === 'code' && !u.segs.length && us[i + 1]?.box !== u.box && us[i - 1]?.box === u.box || list && !u.segs.length) { this.replace(i, 1, [{ kind: 'text', pre: '', segs: [] }]); return this.put([i, 0]); }
    const n = { ...u, raw: null, seen: null, segs: r };
    if (u.kind === 'task') n.pre = u.pre.replace(/\[[xX]\]/, '[ ]'); if (u.kind === 'num') n.pre = u.pre.replace(/\d+/, d => +d + 1); if (u.kind === 'head') { if (x) { n.kind = 'text'; n.pre = ''; } }
    if (u.kind === 'code' && u.box.empty) u.box.empty = 0;
    this.replace(i, 1, [{ ...u, segs: l }, n]);
    if (u.kind === 'num') this.count(i + 2, +/\d+/.exec(n.pre)[0], Md.deep(u));
    this.put([i + 1, 0]);
  }
  count(i, n, deep) { const us = this.all(); for (; us[i]?.kind === 'num' && Md.deep(us[i]) === deep; i++) this.replace(i, 1, [{ ...us[i], raw: null, pre: us[i].pre.replace(/\d+/, () => ++n) }]); }
  back() {   // 줄 맨 앞에서 지우기. 처리했으면 true
    const s = this.sel(); if (!s) return; if (!s.one) { this.drop(); return true; }
    const [i, x] = s.a, us = this.all(), u = us[i]; if (x > 0 && u.kind !== 'block') return;
    if (u.kind === 'block') { this.replace(i, 1, [{ kind: 'text', pre: '', segs: [] }]); this.put([i, 0]); return true; }
    if (/head|bullet|num|task|quote/.test(u.kind)) { this.replace(i, 1, [{ kind: 'text', pre: '', segs: u.segs }]); this.put([i, 0]); return true; }
    if (!i) return true;
    const p = us[i - 1]; if (p.kind === 'block') { this.replace(i - 1, 1, []); this.put([i - 1, 0]); return true; }
    const n = this.len(p.segs); this.replace(i - 1, 2, [{ ...p, segs: [...p.segs, ...u.segs] }]); this.put([i - 1, n]); return true;
  }
  del() {
    const s = this.sel(); if (!s) return; if (!s.one) { this.drop(); return true; }
    const [i, x] = s.a, us = this.all(); if (us[i].kind === 'block') return this.back(); if (x < this.len(us[i].segs) || i + 1 >= us.length) return;
    if (us[i + 1].kind === 'block') this.replace(i + 1, 1, []); else this.replace(i, 2, [{ ...us[i], segs: [...us[i].segs, ...us[i + 1].segs] }]); this.put([i, x]); return true;
  }
  before(e) {
    if (this.busy || e.isComposing) return; const t = e.inputType, did = f => { e.preventDefault(); f(); this.touched(); };
    if (t === 'insertParagraph' || t === 'insertLineBreak') did(() => this.enter());
    else if (/^delete.*Backward$/.test(t) || t === 'deleteByCut') { if (this.back()) { e.preventDefault(); this.touched(); } }
    else if (/^delete.*Forward$/.test(t)) { if (this.del()) { e.preventDefault(); this.touched(); } }
    else if (t === 'historyUndo') { e.preventDefault(); this.undo(); } else if (t === 'historyRedo') { e.preventDefault(); this.redo(); }
    else if (t.startsWith('format')) { e.preventDefault(); ({ formatBold: () => this.style('b'), formatItalic: () => this.style('i') })[t]?.(); }
    else if (t === 'insertText') { const s = this.sel(); if (s && !s.one && s.a[0] !== s.b[0]) this.drop(); }
  }
  key(e) {
    if (e.isComposing) return; const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      if (k === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); } else if (k === 'y') { e.preventDefault(); this.redo(); }
      else if (k === 'b') { e.preventDefault(); this.style('b'); } else if (k === 'i') { e.preventDefault(); this.style('i'); } else if (k === 'k') { e.preventDefault(); this.onlink?.(); }
    } else if (e.key === 'Tab') {
      const s = this.sel(); if (!s) return; e.preventDefault(); const us = this.all();
      for (let i = s.a[0]; i <= s.b[0]; i++) { const u = us[i]; if (!/bullet|num|task/.test(u.kind)) continue; this.replace(i, 1, [{ ...u, raw: null, pre: e.shiftKey ? u.pre.replace(/^( {1,2}|\t)/, '') : '  ' + u.pre }]); }
      this.put(s.a, s.b); this.touched();
    }
  }
  // ---- 태그 자동완성(tags.js)이 쓰는 것: 커서 앞의 글, 그 자리, 바꿔 넣기 ----
  get asTags() {
    const spot = () => { const s = getSelection(), n = s.rangeCount && s.isCollapsed && s.anchorNode, el = n && this.root.contains(n) && (n.nodeType === 1 ? n : n.parentNode).closest('.l'); return el && !el.matches('.code,.block') && !(n.nodeType === 1 ? n : n.parentNode).closest('code') ? [el, n, s.anchorOffset] : null; };
    const range = () => { const p = spot(); if (!p) return null; const r = document.createRange(); r.setStart(p[0], 0); r.setEnd(p[1], p[2]); return r; };
    return {
      el: this.root, line: () => range()?.toString().replace(/\u200b/g, '').replace(/\u00a0/g, ' ') ?? null,
      rect: n => { const r = range(), [, node, off] = spot(); if (node.nodeType === 3 && off >= n) r.setStart(node, off - n); else r.collapse(false); return r.getBoundingClientRect(); },
      put: (n, t) => { const s = this.sel(); if (!s?.one) return; const [i, x] = s.a, u = this.all()[i], rest = this.cut(u.segs, x); if (/^\s/.test(rest[0]?.t || '')) t = t.trimEnd(); const segs = []; for (const g of [...this.cut(u.segs, 0, x - n), { t }, ...rest]) Md.add(segs, g); this.replace(i, 1, [{ ...u, raw: null, seen: null, segs }]); const w = document.createTreeWalker(this.root.children[i], 4); let last = null; while (w.nextNode()) last = w.currentNode; if (last) last.data = last.data.replace(/ $/, '\u00a0');   // 줄 끝의 빈칸은 화면에서 사라져 다음 글자가 붙는다
        this.put([i, x - n + t.length]); this.touched(); }
    };
  }
  shortcut() {   // 줄 맨 앞에서 "- "나 "# "를 치면 바로 바뀐다
    const s = this.sel(); if (!s?.one) return; const [i, x] = s.a, u = this.all()[i]; if (u.kind !== 'text' || x > 5) return;
    const t = u.segs.map(g => g.x != null ? '\0' : g.t).join(''), m = /^(#{1,3}|[-*]|\d{1,3}\.|>|\[ ?\]) /.exec(t); if (!m || x !== m[0].length) return;
    const k = m[1], v = k[0] === '#' ? ['head', k + ' '] : k === '>' ? ['quote', '> '] : k[0] === '[' ? ['task', '- [ ] '] : /\d/.test(k) ? ['num', k + ' '] : ['bullet', '- '];
    this.replace(i, 1, [{ kind: v[0], pre: v[1], segs: this.cut(u.segs, x) }]); this.put([i, 0]);
  }
  check(el) {
    const i = [...this.root.children].indexOf(el), u = this.all()[i];
    this.replace(i, 1, [{ ...u, raw: null, pre: /\[ \]/.test(u.pre) ? u.pre.replace('[ ]', '[x]') : u.pre.replace(/\[[xX]\]/, '[ ]') }]); this.touched();
  }

  // ---- 서식 단추 ----
  style(key, value = 1) {   // value가 null이면 지운다
    const s = this.sel(); if (!s || s.one) return false; const us = this.all(), parts = [];
    for (let i = s.a[0]; i <= s.b[0]; i++) { if (/block|code/.test(us[i].kind)) continue; const n = this.len(us[i].segs); parts.push([i, i === s.a[0] ? s.a[1] : 0, i === s.b[0] ? s.b[1] : n]); }
    const on = parts.every(([i, x, y]) => this.cut(us[i].segs, x, y).every(g => g.x != null || !g.t.trim() || g[key] === value));
    for (const [i, x, y] of parts) {
      const mid = this.cut(us[i].segs, x, y).map(g => { if (g.x != null) return g; const c = { ...g }; if (on || value == null) delete c[key]; else c[key] = value; return c; }), segs = [];
      for (const g of [...this.cut(us[i].segs, 0, x), ...mid, ...this.cut(us[i].segs, y)]) Md.add(segs, g);
      this.replace(i, 1, [{ ...us[i], segs }]);
    }
    this.put(s.a, s.b); this.touched(); return true;
  }
  kind(kind, pre) {
    const s = this.sel() || { a: [this.root.children.length - 1, 0], b: [this.root.children.length - 1, 0] }, us = this.all(), list = us.slice(s.a[0], s.b[0] + 1).filter(u => !/block|code/.test(u.kind)), on = list.length && list.every(u => u.kind === kind && (kind !== 'head' || u.pre.trim() === pre.trim())); let n = 0;
    for (let i = s.a[0]; i <= s.b[0]; i++) { const u = us[i]; if (/block|code/.test(u.kind)) continue; this.replace(i, 1, [on ? { kind: 'text', pre: '', segs: u.segs } : { kind, pre: kind === 'num' ? ++n + '. ' : pre, segs: u.segs }]); }
    this.put(s.a, s.b); this.touched();
  }
  heading() {   // 누를 때마다 크게, 중간, 작게, 보통
    const s = this.sel() || { a: [this.root.children.length - 1, 0], b: [this.root.children.length - 1, 0] }, us = this.all(), ok = i => !/block|code/.test(us[i].kind); let n = 0;
    for (let i = s.a[0]; i <= s.b[0]; i++) { if (!ok(i)) continue; n ||= us[i].kind === 'head' ? /#+/.exec(us[i].pre)[0].length + 1 : 1; this.replace(i, 1, [n > 3 ? { kind: 'text', pre: '', segs: us[i].segs } : { kind: 'head', pre: '#'.repeat(n) + ' ', segs: us[i].segs }]); }
    this.put(s.a, s.b); this.touched();
  }
  // 커서가 있는 표의 글. 없으면 null
  tableNow() { const s = this.sel(), u = s && this.all()[s.a[0]], x = u?.kind === 'block' && u.segs[0]?.x; return x && x.includes('\n') && Md.grid(x) ? x : null; }
  putTable(old, md) {
    const us = this.all(), at = this.sel()?.a[0] ?? us.length - 1, is = i => us[i]?.kind === 'block' && us[i].segs[0]?.x === old, i = old == null ? -1 : is(at) ? at : us.findIndex((_, k) => is(k)), t = { kind: 'block', pre: '', segs: [{ x: md }] }, gap = () => ({ kind: 'text', pre: '', segs: [] });
    if (i >= 0) { this.replace(i, 1, [t]); this.put([i, 1]); return this.touched(); }
    // 표 앞뒤는 한 줄 띄운다: 다른 프로그램에서 옆의 글까지 표로 읽지 않게
    const bare = us[at].kind === 'text' && !us[at].segs.length, prev = bare ? us[at - 1] : us[at], next = us[at + 1], fresh = [...bare ? [] : [us[at]], ...prev && (prev.kind === 'block' || prev.segs.length) ? [gap()] : [], t, ...next?.kind === 'text' && !next.segs.length ? [] : [gap()], ...next ? [] : [gap()]];
    this.replace(at, 1, fresh); this.put([at + fresh.indexOf(t) + (next ? 1 : 2), 0]); this.touched();
  }
  // 커서가 있는 링크나 고른 글. 여러 줄이면 첫 줄 자리에 새로 넣는다
  linkNow() {
    const s = this.sel() || { a: [this.root.children.length - 1, 1e9], one: true }, i = s.a[0], u = this.all()[i]; let at = 0;
    for (const g of u.segs) { const n = g.x != null ? 1 : g.t.length; if (g.u && s.a[1] >= at && s.a[1] <= at + n && (s.one || s.b[0] === i && s.b[1] <= at + n)) return { i, from: at, to: at + n, name: g.t, url: g.u }; at += n; }
    const same = !s.one && s.b[0] === i, t = same ? this.cut(u.segs, s.a[1], s.b[1]).map(g => g.x != null ? '' : g.t).join('').trim() : '', from = Math.min(s.a[1], this.len(u.segs)), w = /^https?:\/\/\S+$/.test(t);
    return { i, from, to: same ? s.b[1] : from, name: w ? '' : t, url: w ? t : '' };
  }
  putLink(k, name, url) {
    let i = k.i, u = this.all()[i]; if (!u) return; if (u.kind === 'block') { this.replace(i, 1, [u, { kind: 'text', pre: '', segs: [] }]); u = this.all()[++i]; k = { from: 0, to: 0 }; }
    const segs = [], g = url ? { t: name.replace(/\[/g, '(').replace(/\]/g, ')'), u: url } : { t: name }; for (const x of [...this.cut(u.segs, 0, k.from), g, ...this.cut(u.segs, k.to)]) Md.add(segs, x);
    this.replace(i, 1, [{ ...u, segs }]); this.put([i, k.from + g.t.length]); this.touched();
  }
  insert(md) {   // 커서 자리에 넣는다. 표와 여러 줄은 새 줄로
    const at = this.drop() || [this.root.children.length - 1, 1e9], us = Md.read(md), all = this.all(), [i, x] = at, u = all[i];
    if (us.length === 1 && us[0].kind === 'text' && u.kind !== 'block') { const segs = []; for (const g of [...this.cut(u.segs, 0, x), ...u.kind === 'code' ? [{ t: md }] : us[0].segs, ...this.cut(u.segs, x)]) Md.add(segs, g); this.replace(i, 1, [{ ...u, segs }]); this.put([i, Math.min(x, this.len(u.segs)) + (u.kind === 'code' ? md.length : this.len(us[0].segs))]); }
    else {
      const l = this.cut(u.segs, 0, x), r = this.cut(u.segs, x), fresh = [...l.length || u.kind === 'block' ? [{ ...u, segs: l }] : [], ...us, ...r.length || us.at(-1).kind === 'block' ? [{ kind: 'text', pre: '', segs: r }] : []];
      if (us[0].kind === 'block' && /\n/.test(md) && l.length) fresh.splice(1, 0, { kind: 'text', pre: '', segs: [] });
      this.replace(i, 1, fresh); this.put([i + fresh.length - 1, r.length ? 0 : 1e9]);
    }
    this.touched();
  }
  paste(e) {
    const d = e.clipboardData, text = Md.norm(d.getData('text/plain')), web = d.getData('text/html'); e.preventDefault();
    if (d.files.length && !text) return this.files([...d.files]);
    if (text.includes('\t') && /<table\b/i.test(web)) {   // 엑셀에서 복사한 칸은 표로
      const rows = Md.tabs(text, web), n = rows[0].length; if (n > 1 && rows.length * n <= 2000) return this.insert(Md.toTable(rows, Array(n).fill(''), rows.merged));
    }
    if (text) this.insert(text.replace(/\n$/, ''));
  }
  async files(list) { for (const f of list) { const md = await this.attach(f); if (md) this.insert(md); } }
}
