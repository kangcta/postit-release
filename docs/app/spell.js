// 맞춤법 검사: 옵션에서 켜면 자료(약 100MB)를 이 기기에 내려받고, 그 뒤로는 기기 안에서만 검사한다. 글은 어디로도 보내지 않는다.
// 규칙은 spell/core.js와 spell/words.txt, 검사는 화면과 따로 도는 spell/worker.js. PC용은 src/Spell.cs, src/SpellView.cs. 저절로 고치지 않고, 골라서 고친다.
const Spell = {
  from: '/spell/1/',   // 내려받을 자료가 있는 곳(tools/spell.py). 서버를 옮겨도 이 주소를 지킬 것
  can: !CONFIG.app && typeof Worker === 'function' && !!globalThis.caches && typeof DecompressionStream === 'function' && !matchMedia('(pointer:coarse) and (hover:none)').matches,   // 메모리를 많이 써서 휴대폰에서는 켜지 않는다
  worker: null, jobs: new Map(), n: 0, rest: 0,
  ask(m, tell) {
    if (!this.worker) { this.worker = new Worker('spell/worker.js', { type: 'module' }); this.worker.onmessage = ({ data: d }) => { const j = this.jobs.get(d.id); if (!j) return; if (d.at != null) return j.tell?.(d.at, d.all); this.jobs.delete(d.id); if (d.bad) j.no(Error(d.bad)); else j.ok(d.ok); this.idle(); }; this.worker.onerror = e => { e.preventDefault?.(); this.close('검사를 켜지 못했어요'); }; }
    clearTimeout(this.rest); const id = ++this.n; return new Promise((ok, no) => { this.jobs.set(id, { ok, no, tell }); this.worker.postMessage({ ...m, id }); });
  },
  // 3분 동안 안 쓰면 꺼서 메모리를 돌려준다. 다시 켜는 데 몇 초 걸린다
  idle() { clearTimeout(this.rest); if (!this.jobs.size) this.rest = setTimeout(() => this.close(), Spell.Rest); }, Rest: 180000,
  close(why = '멈춤') { clearTimeout(this.rest); this.worker?.terminate(); this.worker = null; const l = [...this.jobs.values()]; this.jobs.clear(); for (const j of l) j.no(Error(why)); },
  have() { return this.ask({ do: 'have' }).catch(() => false); },
  async get(tell) { const r = await this.ask({ do: 'get', from: new URL(this.from, location.href).href }, tell); try { const c = await caches.open('thync-app'); for (const k of await c.keys()) if (new URL(k.url).pathname.startsWith(this.from)) await c.delete(k); } catch { } navigator.storage?.persist?.().catch(() => { }); return r; },
  stop() { this.worker?.postMessage({ do: 'stop' }); },
  async drop() { this.close(); this.known.clear(); for (const k of await caches.keys()) if (k.startsWith('thync-spell-')) await caches.delete(k); },
  known: new Map(),   // 문단의 글 -> 고칠 곳들. 바뀐 문단만 다시 검사한다
  async look(list, skip) {
    const need = [...new Set(list)].filter(t => /[가-힣]/.test(t) && !this.known.has(t));
    for (let i = 0; i < need.length; i += 20) { const part = need.slice(i, i + 20), r = await this.ask({ do: 'check', list: part, skip: [] }); part.forEach((t, k) => this.known.set(t, r[k])); }
    while (this.known.size > 4000) this.known.delete(this.known.keys().next().value); return list.map(t => (this.known.get(t) || []).filter(e => !skip.includes(e.was)));
  },
  // 문단의 글. 그림, 링크 카드, 코드처럼 건드리지 않을 것은 한 글자(\ufffc)로 두어 자리를 맞춘다
  plain: u => u.kind === 'code' || u.kind === 'block' ? '' : u.segs.map(g => g.x != null ? '\ufffc' : g.k ? '\ufffc'.repeat(g.t.length) : g.t).join(''),
  // 앞뒤의 같은 글자는 두고 바뀌는 데만: [시작, 끝, 새 글]
  part({ a, b, was, fix }) { let i = 0, j = 0; while (i < was.length && i < fix.length && was[i] === fix[i]) i++; while (j < was.length - i && j < fix.length - i && was[was.length - 1 - j] === fix[fix.length - 1 - j]) j++; return [a + i, b - j, fix.slice(i, fix.length - j)]; }
};

// 연 문서의 검사: 오른쪽 아래 단추와 목록. ed: Editor, on: { h, svg, ib, toast, live(), skip(), addSkip(말), dropSkip(말) }
class SpellView {
  list = []; open = false; busy = false; picked = new Set(); timer = 0; turn = 0; shown = false; failed = '';
  constructor(ed, on) {
    const { h, svg } = on; this.ed = ed; this.on = on; this.btn = h('button', { className: 'spell1', type: 'button', onclick: () => this.open ? this.close() : this.start() }); this.btn.onpointerdown = e => e.preventDefault();
    this.panel = h('section', { className: 'spell2', ariaLabel: '맞춤법 검사', hidden: true, onkeydown: e => { if (e.key === 'Escape') { e.stopPropagation(); this.close(); } } }); this.el = h('div', { className: 'spells' }, this.panel, this.btn); this.draw(); if (on.live()) this.soon(600);
  }
  get watching() { return this.open || this.on.live(); }
  start() { this.open = true; this.picked.clear(); this.draw(); this.run(); }
  close() { this.open = false; if (!this.on.live()) { this.list = []; this.shown = false; } this.draw(); this.paint(); }
  end() { clearTimeout(this.timer); this.turn++; this.dead = true; this.list = []; this.paint(); }
  // 글이 바뀌었다. 손을 멈추고 1초 뒤에 바뀐 문단만 검사한다
  touch() { if (this.watching) this.soon(1000); }
  soon(ms) { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), ms); }
  async run() {
    clearTimeout(this.timer); if (this.dead || !this.watching) return; if (this.ed.busy) return this.soon(500);   // 한글을 조합하는 중에는 기다린다
    const turn = ++this.turn, us = this.ed.all().map(Spell.plain); this.busy = true; this.failed = ''; this.draw(); let r = null; try { r = await Spell.look(us, this.on.skip()); } catch (e) { if (turn === this.turn) this.failed = /자료 없음/.test(e.message) ? 'gone' : 'bad'; }
    if (this.dead || turn !== this.turn) return; this.busy = false; if (r) { const keys = new Set(); this.list = r.flatMap((l, i) => l.map(e => { let k = i + '\n' + us[i] + '\n' + e.a; keys.add(k); return { ...e, i, k }; })); for (const k of this.picked) if (!keys.has(k)) this.picked.delete(k); this.shown = true; } this.draw(); this.paint();
  }
  paint() {
    if (typeof Highlight !== 'function' || !globalThis.CSS?.highlights) return; const o = [];
    for (const e of this.list) { const el = this.ed.root.children[e.i]; if (!el || el.classList.contains('hid')) continue; try { const a = this.ed.point([e.i, e.a]), b = this.ed.point([e.i, e.b]), r = new Range(); r.setStart(...a); r.setEnd(...b); if (r.toString().replace(/\u00a0/g, ' ') === e.was) o.push(r); } catch { } }
    if (o.length) CSS.highlights.set('spell', new Highlight(...o)); else CSS.highlights.delete('spell');
  }
  draw() {
    const { h, svg } = this.on, n = this.list.length, b = this.btn; b.className = 'spell1' + (this.shown && n ? ' bad1' : '') + (this.busy ? ' busy1' : ''); b.replaceChildren(this.shown && n ? String(n) : this.shown && !this.busy ? h('span', { html: svg('Check', 18) }) : '가'); b.title = b.ariaLabel = this.open ? '맞춤법 목록 닫기' : this.shown ? n ? `맞춤법 고칠 곳 ${n}개 보기` : '맞춤법 고칠 곳 없음' : '맞춤법 검사'; b.ariaExpanded = String(this.open);
    this.panel.hidden = !this.open; if (!this.open) return this.panel.replaceChildren(); const top = this.panel.querySelector('ul')?.scrollTop || 0, was = document.activeElement?.closest?.('.spell2') && document.activeElement.dataset.k;
    const say = this.failed === 'gone' ? '내려받은 자료가 없어요. 옵션에서 맞춤법 검사를 껐다가 다시 켜 주세요.' : this.failed ? '검사하지 못했어요. 잠시 뒤 다시 눌러 주세요.' : !this.shown ? '검사하는 중이에요. 처음에는 몇 초 걸려요.' : n ? '' : '고칠 곳을 찾지 못했어요.', all = n && this.picked.size === n, go = h('button', { className: 'btn main1', type: 'button', disabled: !this.picked.size, onclick: () => this.fix() }, this.picked.size ? `${this.picked.size}개 고치기` : '고칠 것을 골라 주세요'); go.dataset.k = 'go';
    const tick = (k, on1, go, ...t) => { const i = h('input', { type: 'checkbox', checked: on1, onchange: go }); i.dataset.k = k; return h('label', {}, i, ...t); };
    this.panel.replaceChildren(h('header', {}, h('b', {}, n ? `맞춤법 고칠 곳 ${n}개` : '맞춤법 검사'), h('button', { className: 'ib', type: 'button', title: '닫기', ariaLabel: '닫기', html: svg('Close', 18), onclick: () => this.close() })),
      ...say ? [h('p', { role: 'status' }, say)] : [tick('all', all, () => { if (all) this.picked.clear(); else for (const e of this.list) this.picked.add(e.k); this.draw(); }, '전체 선택'),
        h('ul', {}, this.list.map(e => h('li', {}, tick(e.k, this.picked.has(e.k), x => { x.target.checked ? this.picked.add(e.k) : this.picked.delete(e.k); this.draw(); }, h('span', {}, h('s', {}, e.was), h('b', {}, '→ ' + e.fix))), h('button', { className: 'ib', type: 'button', title: '글에서 보기', ariaLabel: `'${e.was}' 글에서 보기`, html: svg('Search', 16), onclick: () => this.go(e) }), h('button', { className: 'ib', type: 'button', title: '이 말은 앞으로 알리지 않기', ariaLabel: `'${e.was}' 앞으로 알리지 않기`, html: svg('Close', 16), onclick: () => this.skip(e) })))), go, h('small', {}, '컴퓨터가 찾은 것이라 틀릴 수 있어요. 맞는 것만 골라 고치세요.')]);
    const ul = this.panel.querySelector('ul'); if (ul) ul.scrollTop = top; if (was) [...this.panel.querySelectorAll('[data-k]')].find(x => x.dataset.k === was)?.focus({ preventScroll: true });
  }
  go(e) { this.ed.reveal(e.i); this.ed.put([e.i, e.a], [e.i, e.b]); this.paint(); }
  skip(e) { this.on.addSkip(e.was); this.run(); this.on.toast(`'${e.was}'은(는) 앞으로 알리지 않아요.`, '되돌리기', () => { this.on.dropSkip(e.was); if (!this.dead) this.run(); }); }
  // 고른 것만 고친다. 검사한 뒤 글이 바뀐 문단은 건드리지 않는다. 한 번에 되돌릴 수 있다
  fix() {
    const us = this.ed.all(), by = new Map(); let n = 0; for (const e of this.list) if (this.picked.has(e.k)) by.set(e.i, [...by.get(e.i) || [], e]);
    for (const [i, l] of by) {
      const u = us[i]; if (!u) continue; const now = Spell.plain(u); let segs = u.segs;
      for (const e of l.sort((x, y) => y.a - x.a)) { if (now.slice(e.a, e.b) !== e.was) continue; const [a, b, t] = Spell.part(e), near = this.ed.cut(segs, a < b ? a : Math.max(0, a - 1), a < b ? a + 1 : Math.max(1, a))[0], r = []; let joint = false; const add = g => { const p = r.at(-1); if (joint && p?.u && p.x == null && g.x == null && Md.style(p, g)) r[r.length - 1] = { ...p, t: p.t + g.t }; else Md.add(r, g); joint = false; };   // 자른 링크는 다시 한 링크로
        for (const g of this.ed.cut(segs, 0, a)) add(g); joint = true; if (t) add({ ...near?.x != null ? {} : near, t }); joint = true; for (const g of this.ed.cut(segs, b)) add(g); segs = r; n++; }
      this.ed.replace(i, 1, [{ ...u, raw: null, seen: null, segs }]);
    }
    this.picked.clear(); this.ed.settle(true); this.ed.touched(true); this.on.toast(n ? `${n}개를 고쳤어요.` : '글이 바뀌어서 고치지 않았어요. 다시 검사할게요.', n ? '되돌리기' : null, () => { if (!this.dead) this.ed.undo(); }); this.run();
  }
}
