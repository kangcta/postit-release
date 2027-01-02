// 보이는 그대로 고치기: 문단(줄) 하나가 div 하나. 글 규칙은 md.js가 맡고, 여기는 커서와 자판을 맡는다.
class Editor {
  units = new WeakMap(); past = []; next = []; busy = false; folds = [];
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
    for (const t of ['copy', 'cut']) root.addEventListener(t, e => this.copy(e));
    root.addEventListener('mousedown', e => { if (this.onArrow(e)) e.preventDefault(); });   // 접는 화살표를 누를 때는 커서도 폰의 자판도 그대로 둔다
    root.addEventListener('click', e => {
      const l = e.target.closest('.l'); if (this.onArrow(e)) return this.fold(l);
      if (l?.classList.contains('task') && e.clientX < l.getBoundingClientRect().left + parseFloat(getComputedStyle(l).paddingLeft)) return this.check(l);
      if (this.below(e)) return;
      open(e);
    });
  }
  set(text, keys = []) {
    const us = Md.read(text); if (keys.length) { const r = Md.outline.rows(text.split('\n')); for (const u of us) if (keys.includes(r[u.at].key)) u.shut = true; }
    this.root.innerHTML = ''; this.root.append(...this.make(us)); this.slim([...this.root.children]); this.past = []; this.next = []; this.last = text; this.when = 0; this.settle(true); this.told = this.keys().join(' ');
  }
  make(us) {
    return us.map(u => { const t = document.createElement('template'); t.innerHTML = Md.row(u); const el = t.content.firstChild; this.units.set(el, u); return el; });
  }

  // ---- 접기: 접힌 줄은 문단에 shut, 그래서 안 보이는 줄은 hid. 글은 접어도 그대로다 ----
  onArrow(e) { const l = e.target.closest?.('.l'); return !!l && l.classList.contains('kids') && e.target === l && (e.clientX < l.getBoundingClientRect().left || l.classList.contains('shut') && e.clientX > l.getBoundingClientRect().right - 34); }   // 접은 줄은 글 뒤의 점 세 개도 누를 수 있다
  // 접힌 줄에 딸린 것을 숨기고 화살표를 단다. 보이던 줄이 접힌 줄의 하위로 들어왔으면 그 줄을 펴서, 글이 갑자기 사라지지 않게 한다
  settle(fresh, us = this.all()) {
    const els = [...this.root.children], own = els.map(el => this.units.get(el)), r = Md.outline.ofUnits(us), gone = new Set(), can = new Set(); this.folds = [];
    const some = r.some((x, i) => x.head || x.list && r[i + 1] && (r[i + 1].blank || r[i + 1].deep > x.deep)) || own.some(u => u.hid || u.shut) || this.marked;
    if (!some) return; this.marked = false;
    r.forEach((x, i) => {
      if (!Md.outline.can(r, i)) { own[i].shut = own[i].peek = false; return; } can.add(i); this.marked = true; if (own[i].peek && !own[i].shut) this.folds.push(i); if (!own[i].shut) return; const e = Md.outline.end(r, i);
      if (!fresh && !gone.has(i)) for (let k = i + 1; k <= e; k++) if (!own[k].hid) { own[i].shut = false; return; }
      for (let k = i + 1; k <= e; k++) gone.add(k); this.folds.push(i);
    });
    els.forEach((el, i) => { const c = el.classList; own[i].hid = gone.has(i); c.toggle('hid', gone.has(i)); c.toggle('kids', can.has(i)); c.toggle('shut', !!own[i].shut); });
  }
  // 찾는 동안만: 찾은 글자가 든 접힌 줄을 펴 보이고(peek), 찾기가 끝나면 다시 접는다. 접은 것으로 기억하는 것(folds, keys)은 그대로다. has: 줄의 글을 받아 찾은 글자가 있는지, 없으면 null
  seek(has) {
    this.has = has; const us = this.all(), own = [...this.root.children].map(el => this.units.get(el)); if (!has && !own.some(u => u.peek) || !this.folds.length) return;
    const s = this.sel(), on = document.activeElement === this.root; for (const u of own) if (u.peek) { u.peek = false; u.shut = true; } this.settle(true, us);
    if (has) { const r = Md.outline.ofUnits(us), hit = [...this.root.children].map(el => has(el.textContent)); for (const k of this.folds) { const e = Md.outline.end(r, k); if (hit.some((x, i) => x && i > k && i <= e)) { own[k].shut = false; own[k].peek = true; } } this.settle(true, us); }
    if (!s) return; const at = p => { let i = p[0]; if (!own[i]?.hid) return p; while (i > 0 && own[i].hid) i--; return [i, this.len(us[i].segs)]; }, a = at(s.a), b = at(s.b);   // 커서가 다시 접힌 줄에 있었으면 윗줄로
    if (a !== s.a || b !== s.b) { if (on) this.put(a, b); else this.lastSel = { a, b, one: a[0] === b[0] && a[1] === b[1] }; }
  }
  own(i) { return this.units.get(this.root.children[i]); }
  reveal(i) { const r = Md.outline.ofUnits(this.all()); for (const k of this.folds) if (k < i && Md.outline.end(r, k) >= i) this.own(k).shut = false; this.settle(true); }
  last1(us, i) { return us[i].shut ? Md.outline.end(Md.outline.ofUnits(us), i) : i; }   // 접힌 줄이면 거기 딸린 마지막 줄
  fold(l) {
    const i = [...this.root.children].indexOf(l), us = this.all(), u = this.own(i), s = this.sel(), on = document.activeElement === this.root; u.shut = !u.shut; u.peek = false; this.settle(true);
    if (s && u.shut) { const at = p => this.own(p[0])?.hid ? [i, this.len(us[i].segs)] : p, a = at(s.a), b = at(s.b); if (a !== s.a || b !== s.b) { if (on) this.put(a, b); else this.lastSel = { a, b, one: a[0] === b[0] && a[1] === b[1] }; } }
    this.tell();
  }
  // 접은 줄들의 이름(설정에 적어 둔다)
  keys() { if (!this.folds.length) return []; const t = this.text, us = Md.read(t), r = Md.outline.rows(t.split('\n')); return this.folds.map(i => us[i] && r[us[i].at].key).filter(Boolean); }
  tell() { clearTimeout(this.telling); this.telling = 0; const k = this.keys(), t = k.join(' '); if (t !== this.told) { this.told = t; this.onfold?.(k); } }
  copy(e) {   // 접힌 줄이 끼어 있으면 안 보이는 줄까지 복사한다
    const s = this.sel(); if (!s || s.one || s.a[0] === s.b[0]) return; const us = this.all(), [i, x] = s.a, [j, y] = s.b, all = us[j].shut && y && y >= this.len(us[j].segs), e1 = all ? this.last1(us, j) : j; if (!us.slice(i, e1 + 1).some(u => u.hid)) return;
    const part = us.slice(i, e1 + 1).map((u, k) => k === 0 && x ? { kind: 'text', pre: '', segs: this.cut(u.segs, x) } : i + k === j ? { ...u, segs: this.cut(u.segs, 0, y) } : u);
    e.preventDefault(); e.clipboardData.setData('text/plain', Md.write(part)); if (e.type === 'cut') { this.drop(); this.touched(); }
  }
  // 고른 목록 줄을 하위 줄까지 함께 옮긴다. button: 단추로 눌렀으면 보통 글은 목록으로 만든다
  indent(less, button) {
    const s = this.sel(), us = this.all(); if (!s) { if (button && !less) this.kind('bullet', '- '); return; }
    const some = []; for (let i = s.a[0]; i <= s.b[0]; i++) if (us[i] && !us[i].hid && /bullet|num|task/.test(us[i].kind)) some.push(i);
    if (some.length) { this.move(some[0], some.at(-1), less); this.put(s.a, s.b); this.touched(); } else if (button && !less) this.kind('bullet', '- ');
  }
  move(a, b, less) {
    const us = this.all(), md = Md.write(us), was = Md.read(md); if (was.length !== us.length) return false;
    const l = Md.outline.move(md.split('\n'), was[a].at, was[b].at, less), now = l && Md.read(l.join('\n')); if (!l || now.length !== us.length) return false;
    now.forEach((u, i) => { if (u.kind === 'code' ? u.box.open !== was[i].box?.open : u.raw !== was[i].raw) this.replace(i, 1, [{ ...u, shut: us[i].shut, peek: us[i].peek, hid: us[i].hid }]); }); return true;
  }
  // 들어가 있는 목록 줄을 한 단계 뺀다. 맨 바깥이면 false
  out(i, u) { if (!/bullet|num|task/.test(u.kind) || !Md.deep(u)) return false; if (!this.move(i, i, true)) this.replace(i, 1, [{ ...u, raw: null, pre: u.pre.trimStart() }]); return true; }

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
  // 문단 사이의 빈 줄(slim)은 앞뒤를 바짝 붙여 보인다. 이 모양은 문서를 열 때 정하고, 커서가 드나들거나 글을 쳐도 바꾸지 않는다. 바꾸면 아래 글이 움직인다
  // 엔터로 새로 생긴 빈 줄(fresh)은 처음부터 글이 있는 줄과 같은 자리에 둔다. 안 그러면 첫 글자를 칠 때 줄이 한 번 더 내려간다(PC는 RichEdit.cs의 Dress)
  slim(els) { for (const el of els) { const u = this.units.get(el); if (u.kind === 'text' && !u.segs.length && el.previousElementSibling && el.nextElementSibling) el.classList.add('slim'); } }
  fresh(el) { if (this.born?.has(el) && el.matches('.text:has(>br:only-child)')) { el.classList.remove('slim'); el.classList.add('fresh'); } this.born = null; }
  put(a, b = a) {
    const p = this.point(a), q = this.point(b), s = getSelection(); this.root.focus({ preventScroll: true });
    s.setBaseAndExtent(p[0], p[1], q[0], q[1]); this.lastSel = { a, b, one: a[0] === b[0] && a[1] === b[1] };
    const el = this.root.children[a[0]]; if (el) this.fresh(el); el?.scrollIntoView({ block: 'nearest' });
  }
  cut(segs, from, to = 1e9) {
    const r = []; let at = 0;
    for (const g of segs) { const n = g.x != null ? 1 : g.t.length, x = Math.max(from - at, 0), y = Math.min(to - at, n); at += n; if (y > x) r.push(g.x != null ? g : { ...g, t: g.t.slice(x, y) }); }
    return r;
  }
  replace(from, count, us) { const els = [...this.root.children].slice(from, from + count), fresh = this.make(us), ref = els.at(-1)?.nextSibling || null; els.forEach(e => e.remove()); fresh.forEach(f => this.root.insertBefore(f, ref));
    // 첫 줄은 있던 줄을 고친 것이니 자리를 그대로 잇는다
    const keep = els[0] && fresh[0]?.classList.contains('text') && els[0].classList.contains('text'); if (keep) for (const c of ['slim', 'fresh']) fresh[0].classList.toggle(c, els[0].classList.contains(c));
    const born = keep ? fresh.slice(1) : fresh; this.slim(born); this.born = new Set([...this.born || [], ...born]); this.draw?.(this.root);
  }

  // ---- 바뀐 것 알리기와 되돌리기 ----
  // apart: 서식 단추로 바꾼 것은 바로 앞에 적은 글과 따로 되돌린다
  touched(apart) {
    if (apart) this.when = 0;
    this.born = null; const f = this.folds, us = this.all(), t = Md.write(us); this.settle(false, us); if (t === this.last) return;
    const s = this.sel(), now = Date.now(); if (this.told || this.folds.length) { clearTimeout(this.telling); this.telling = setTimeout(() => this.tell(), 1000); }
    if (now - this.when > 700 || !this.past.length) this.past.push({ t: this.last, at: this.at, f }); if (this.past.length > 200) this.past.shift();
    this.when = now; this.at = s?.a; this.next = []; this.last = t; this.change(t); this.onpast?.();
  }
  step(from, to) {
    const s = from.pop(); if (!s) return; to.push({ t: this.last, at: this.at, f: this.folds });
    const us = Md.read(s.t); for (const i of s.f || []) if (us[i]) us[i].shut = true;
    const old = [...this.root.children], was = this.all().map(u => Md.write([u])), els = this.make(us), now = us.map(u => Md.write([u])), hold = (i, k) => { for (const c of ['slim', 'fresh']) els[k].classList.toggle(c, old[i].classList.contains(c)); return true; }, same = (i, k) => was[i] === now[k] && hold(i, k);   // 안 바뀐 줄은 자리를 그대로 둔다
    let a = 0, z = 0; while (a < was.length && a < now.length && same(a, a)) a++; while (z < was.length - a && z < now.length - a && same(was.length - 1 - z, now.length - 1 - z)) z++;
    this.root.innerHTML = ''; this.root.append(...els); const even = was.length === now.length, born = even ? [] : els.slice(a, els.length - z); if (even) { for (let i = a; i < els.length - z; i++) if (us[i].kind === 'text' && old[i].classList.contains('text')) hold(i, i); } this.slim(born); this.born = new Set(born); this.settle(true); if (this.has) this.seek(this.has); if (s.at && this.own(s.at[0])?.hid) this.reveal(s.at[0]); this.draw?.(this.root); this.last = s.t; this.at = s.at; this.when = 0; if (s.at) this.put(s.at); this.change(s.t);
  }
  undo() { this.step(this.past, this.next); this.onpast?.(); } redo() { this.step(this.next, this.past); this.onpast?.(); }

  // ---- 그림이나 카드만 있는 줄의 아래를 누르면 글을 적을 새 줄을 만든다(PC는 RichEdit.cs의 Below) ----
  // 맨 끝이면 그 아래 빈 곳 어디나, 그림과 그림이 붙어 있으면 그 사이. 적기 전에는 알리지 않아 글이 바뀌지 않고, 안 적고 다른 곳을 누르면 없앤다
  below(e) {
    const s = getSelection(); if (s.rangeCount && !s.isCollapsed && this.root.contains(s.anchorNode)) return false;
    const old = this.spare; this.spare = null; if (old?.every(el => el.parentNode === this.root && !el.textContent.trim() && !el.querySelector('.atom')) && !old.some(el => el.contains(e.target))) old.forEach(el => el.remove());
    const els = [...this.root.children].filter(el => el.offsetHeight), big = el => !el.matches('.shut,.code') && !!el.querySelector('.pic,.link1,.table,.rule,.file') && [...el.childNodes].every(n => n.nodeType === 3 ? !n.data.replace(/\u200b/g, '').trim() : n.matches('.atom,br')), near = e.pointerType === 'touch' ? 12 : 4;
    const i = els.findIndex((el, k) => { const next = els[k + 1]; if (!big(el) || next && !big(next)) return false; const y = el.getBoundingClientRect().bottom; return next ? e.clientY >= y - near && e.clientY <= next.getBoundingClientRect().top + near : e.clientY > y; }); if (i < 0) return false;
    const gap = () => ({ kind: 'text', pre: '', segs: [] }), lead = els[i].querySelector('.table') ? 1 : 0, next = els[i + 1], add = this.make([...lead ? [gap()] : [], gap(), ...next?.querySelector('.table,.rule') ? [gap()] : []]);   // 표 앞뒤와 구분선 앞은 한 줄 띄워야 다른 프로그램에서 글이 섞이지 않는다
    for (const el of add) this.root.insertBefore(el, els[i + 1] ?? null); this.slim(add); this.spare = add; this.born = new Set(add); this.put([[...this.root.children].indexOf(add[lead]), 0]); return true;
  }

  // ---- 자판 ----
  drop() {   // 골라 둔 글 지우기
    const s = this.sel(); if (!s || s.one) return s?.a;
    const us = this.all(), [i, x] = s.a, [j, y] = s.b, head = us[i], e = i !== j && y && y >= this.len(us[j].segs) ? this.last1(us, j) : j;   // 접힌 줄을 통째로 골랐으면 안 보이는 줄까지 지운다
    const u = head.kind === 'block' ? { kind: 'text', pre: '' } : { ...head };
    u.segs = [...head.kind === 'block' && !x ? [] : this.cut(head.segs, 0, x), ...this.cut(us[j].segs, y)]; if (i !== j) { u.shut = u.peek = false; if (!x && !u.segs.length) { u.kind = 'text'; u.pre = ''; } } this.replace(i, e - i + 1, [u]); this.put([i, x]); return [i, x];
  }
  enter() {
    const at = this.drop(); if (!at) return; const us = this.all(), [i, x] = at, u = us[i];
    if (u.kind === 'block') { const after = x > 0; this.replace(i, 1, after ? [u, { kind: 'text', pre: '', segs: [] }] : [{ kind: 'text', pre: '', segs: [] }, u]); return this.put(after ? [i + 1, 0] : [i, 0]); }
    if (u.kind === 'text' && x === 3 && this.len(u.segs) === 3 && u.segs.map(g => g.t).join('') === '---') { this.replace(i, 1, [{ kind: 'text', pre: '', segs: [] }]); this.put([i, 0]); return this.divider(); }   // ---를 치고 엔터를 누르면 구분선
    if (u.kind === 'head' && x) u.shut = u.peek = false;   // 접힌 제목에서는 펴고 바로 아래에 적는다
    const l = this.cut(u.segs, 0, x), r = this.cut(u.segs, x), list = /bullet|num|task|quote/.test(u.kind);
    if (u.kind === 'code' && !u.segs.length && us[i + 1]?.box !== u.box && us[i - 1]?.box === u.box || list && !u.segs.length) { if (this.out(i, u)) return this.put([i, 0]); this.replace(i, 1, [{ kind: 'text', pre: '', segs: [] }]); return this.put([i, 0]); }
    const n = { ...u, raw: null, seen: null, segs: r };
    if (u.kind === 'task') n.pre = u.pre.replace(/\[[xX]\]/, '[ ]'); if (u.kind === 'num') n.pre = u.pre.replace(/\d+/, d => +d + 1); if (u.kind === 'head') { if (x) { n.kind = 'text'; n.pre = ''; } }
    if (u.kind === 'code' && u.box.empty) u.box.empty = 0;
    let to = i + 1; const e = this.last1(us, i);
    if (x || e === i) { n.shut = n.peek = false; to = e + 1; if (e > i) { this.replace(i, 1, [{ ...u, segs: l }]); this.replace(e, 1, [us[e], n]); } else this.replace(i, 1, [{ ...u, segs: l }, n]); }   // 접힌 줄에서는 새 줄이 하위 줄들 뒤에 생긴다
    else this.replace(i, 1, [{ ...u, segs: l, shut: false, peek: false }, n]);
    if (u.kind === 'num') this.count(to + 1, +/\d+/.exec(n.pre)[0], Md.deep(u));
    this.put([to, 0]);
  }
  count(i, n, deep) { const us = this.all(); for (; us[i]; i++) { if (/bullet|num|task/.test(us[i].kind) && Md.deep(us[i]) > deep) continue; if (us[i].kind !== 'num' || Md.deep(us[i]) !== deep) break; this.replace(i, 1, [{ ...us[i], raw: null, pre: us[i].pre.replace(/\d+/, () => ++n) }]); } }
  // x번째 것이 문서 링크나 첨부파일이면 통째로 지운다. 브라우저에 맡기면 줄에 그것만 있을 때 지웠다고 알려 주지 않는다
  wipe(i, u, x) { if (this.cut(u.segs, x, x + 1)[0]?.x == null) return; this.replace(i, 1, [{ ...u, segs: [...this.cut(u.segs, 0, x), ...this.cut(u.segs, x + 1)] }]); this.put([i, x]); return true; }
  back() {   // 줄 맨 앞에서 지우기. 처리했으면 true
    const s = this.sel(); if (!s) return; if (!s.one) { this.drop(); return true; }
    const [i, x] = s.a, us = this.all(), u = us[i]; if (x > 0 && u.kind !== 'block') return this.wipe(i, u, x - 1);
    if (u.kind === 'block') { this.replace(i, 1, [{ kind: 'text', pre: '', segs: [] }]); this.put([i, 0]); return true; }
    if (this.out(i, u)) { this.put([i, 0]); return true; }
    if (/head|bullet|num|task|quote/.test(u.kind)) { this.replace(i, 1, [{ kind: 'text', pre: '', segs: u.segs }]); this.put([i, 0]); return true; }
    if (!i) return true;
    const p = us[i - 1]; if (p.hid) { this.reveal(i - 1); if (p.kind === 'block') return true; } if (p.kind === 'block') { this.replace(i - 1, 1, []); this.put([i - 1, 0]); return true; }
    const n = this.len(p.segs); this.replace(i - 1, 2, [{ ...p, segs: [...p.segs, ...u.segs] }]); this.put([i - 1, n]); return true;
  }
  del() {
    const s = this.sel(); if (!s) return; if (!s.one) { this.drop(); return true; }
    const [i, x] = s.a, us = this.all(); if (us[i].kind === 'block') return this.back(); if (x < this.len(us[i].segs)) return this.wipe(i, us[i], x); if (i + 1 >= us.length) return;
    if (us[i].shut) { this.own(i).shut = false; this.settle(true); if (us[i + 1].kind === 'block') return true; }
    if (us[i + 1].kind === 'block') this.replace(i + 1, 1, []); else this.replace(i, 2, [{ ...us[i], shut: false, peek: false, segs: [...us[i].segs, ...us[i + 1].segs] }]); this.put([i, x]); return true;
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
    } else if (e.key === 'Tab' && !e.altKey) { if (this.sel()) { e.preventDefault(); this.indent(e.shiftKey); } }
  }
  // ---- 태그 자동완성(tags.js)이 쓰는 것: 커서 앞의 글, 그 자리, 바꿔 넣기 ----
  get asTags() {
    const spot = () => { const s = getSelection(), n = s.rangeCount && s.isCollapsed && s.anchorNode, el = n && this.root.contains(n) && (n.nodeType === 1 ? n : n.parentNode).closest('.l'); return el && !el.matches('.code,.block') && !(n.nodeType === 1 ? n : n.parentNode).closest('code') ? [el, n, s.anchorOffset] : null; };
    const range = () => { const p = spot(); if (!p) return null; const r = document.createRange(); r.setStart(p[0], 0); r.setEnd(p[1], p[2]); return r; };
    return {
      el: this.root, line: () => range()?.toString().replace(/\u200b/g, '').replace(/\u00a0/g, ' ') ?? null,
      rect: n => { const r = range(), [, node, off] = spot(); if (node.nodeType === 3 && off >= n) r.setStart(node, off - n); else r.collapse(false); return r.getBoundingClientRect(); },
      put: (n, t, raw) => { const s = this.sel(); if (!s?.one) return; const [i, x] = s.a, u = this.all()[i], rest = this.cut(u.segs, x); if (/^\s/.test(rest[0]?.t || '')) t = t.trimEnd(); const segs = []; for (const g of [...this.cut(u.segs, 0, x - n), raw ? { x: t } : { t }, ...rest]) Md.add(segs, g); this.replace(i, 1, [{ ...u, raw: null, seen: null, segs }]); const w = document.createTreeWalker(this.root.children[i], 4); let last = null; while (w.nextNode()) last = w.currentNode; if (last) last.data = last.data.replace(/ $/, '\u00a0');   // 줄 끝의 빈칸은 화면에서 사라져 다음 글자가 붙는다
        this.put([i, x - n + (raw ? 1 : t.length)]); this.touched(); }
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
    for (let i = s.a[0]; i <= s.b[0]; i++) { if (us[i].hid || /block|code/.test(us[i].kind)) continue; const n = this.len(us[i].segs); parts.push([i, i === s.a[0] ? s.a[1] : 0, i === s.b[0] ? s.b[1] : n]); }
    const on = parts.every(([i, x, y]) => this.cut(us[i].segs, x, y).every(g => g.x != null || !g.t.trim() || g[key] === value));
    for (const [i, x, y] of parts) {
      const mid = this.cut(us[i].segs, x, y).map(g => { if (g.x != null) return g; const c = { ...g }; if (on || value == null) delete c[key]; else c[key] = value; return c; }), segs = [];
      for (const g of [...this.cut(us[i].segs, 0, x), ...mid, ...this.cut(us[i].segs, y)]) Md.add(segs, g);
      this.replace(i, 1, [{ ...us[i], segs }]);
    }
    this.put(s.a, s.b); this.touched(true); return true;
  }
  kind(kind, pre) {
    const s = this.sel() || { a: [this.root.children.length - 1, 0], b: [this.root.children.length - 1, 0] }, us = this.all(), list = us.slice(s.a[0], s.b[0] + 1).filter(u => !u.hid && !/block|code/.test(u.kind)), on = list.length && list.every(u => u.kind === kind && (kind !== 'head' || u.pre.trim() === pre.trim())); let n = 0;
    for (let i = s.a[0]; i <= s.b[0]; i++) { const u = us[i]; if (u.hid || /block|code/.test(u.kind)) continue; const lead = /bullet|num|task/.test(u.kind) && /bullet|num|task/.test(kind) ? /^\s*/.exec(u.pre)[0] : ''; this.replace(i, 1, [on ? { kind: 'text', pre: '', segs: u.segs } : { kind, pre: lead + (kind === 'num' ? ++n + '. ' : pre), segs: u.segs, shut: u.shut, peek: u.peek }]); }
    this.put(s.a, s.b); this.touched(true);
  }
  // level: 1 큰 제목, 2 중간, 3 작은 제목, 0 보통 글. 없으면 누를 때마다 크게, 중간, 작게, 보통
  heading(level) {
    const s = this.sel() || { a: [this.root.children.length - 1, 0], b: [this.root.children.length - 1, 0] }, us = this.all(), ok = i => !us[i].hid && !/block|code/.test(us[i].kind); let n = level === 0 ? 9 : level || 0;
    for (let i = s.a[0]; i <= s.b[0]; i++) { if (!ok(i)) continue; n ||= us[i].kind === 'head' ? /#+/.exec(us[i].pre)[0].length + 1 : 1; this.replace(i, 1, [n > 3 ? { kind: 'text', pre: '', segs: us[i].segs } : { kind: 'head', pre: '#'.repeat(n) + ' ', segs: us[i].segs }]); }
    this.put(s.a, s.b); this.touched(true);
  }
  // 커서가 있는 줄 다음에 구분선을 긋고, 그 아래에서 이어 적는다. 빈 줄이면 그 자리에
  divider() {
    const us = this.all(), at = this.sel()?.b[0] ?? us.length - 1, i = this.last1(us, at), line = { kind: 'block', pre: '', segs: [{ x: '---' }] }, gap = () => ({ kind: 'text', pre: '', segs: [] });
    const bare = us[i].kind === 'text' && !us[i].segs.length, prev = bare ? us[i - 1] : us[i], next = us[i + 1];   // 글 바로 밑에 ---를 적으면 다른 프로그램에서 윗줄이 제목이 되므로 한 줄 띄운다
    const fresh = [...bare ? [] : [us[i]], ...prev?.kind === 'text' && prev.segs.length ? [gap()] : [], line, ...!next || next.kind === 'block' ? [gap()] : []];
    this.replace(i, 1, fresh); this.settle(false); const to = i + fresh.indexOf(line) + 1; if (this.own(to)?.hid) this.reveal(to); this.put([to, 0]); this.touched(true);
  }
  // 지금 줄의 모양: h1 h2 h3 quote text ..
  get shape() { const s = this.sel(), u = this.all()[s ? s.a[0] : this.root.children.length - 1]; return !u ? '' : u.kind === 'head' ? 'h' + (u.pre.split('#').length - 1) : u.kind; }
  // 그림의 크기를 바꾼다. n: 줄 너비의 몇 퍼센트. 0이면 원래 크기
  resize(el, n) {
    const l = el.closest('.l'), i = [...this.root.children].indexOf(l); if (i < 0) return; const s = this.sel(); el.dataset.x = Md.resize(el.dataset.x, n);
    const u = this.all()[i]; this.replace(i, 1, [u]); if (s && document.activeElement === this.root) this.put(s.a, s.b); this.touched(true);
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
      const l = this.cut(u.segs, 0, x), r = this.cut(u.segs, x), fresh = [...l.length || u.kind === 'block' ? [{ ...u, segs: l, shut: false, peek: false }] : [], ...us, ...r.length || us.at(-1).kind === 'block' ? [{ kind: 'text', pre: '', segs: r }] : []];
      if (us[0].kind === 'block' && /\n/.test(md) && l.length) fresh.splice(1, 0, { kind: 'text', pre: '', segs: [] });
      this.replace(i, 1, fresh); this.put([i + fresh.length - 1, r.length ? 0 : 1e9]);
    }
    this.touched();
  }
  paste(e) {
    const d = e.clipboardData, text = Md.norm(d.getData('text/plain')), web = d.getData('text/html'); e.preventDefault();
    if (d.files.length && !text) return this.files([...d.files]);
    if (text.includes('\t') && /<table\b/i.test(web)) {   // 엑셀에서 복사한 칸은 표로
      const rows = Md.tabs(text, web), n = rows[0].length; if (n > 1) return rows.length * n > 2000 ? this.toobig?.() : this.insert(Md.toTable(rows, Array(n).fill(''), rows.merged));
    }
    if (text) this.insert(text.replace(/\n$/, ''));
  }
  async files(list) { for (const f of list) { const md = await this.attach(f); if (md) this.insert(md); } }
}
