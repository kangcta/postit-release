// 찾은 글자에 색 입히기. 화면에만 칠하고(CSS Custom Highlight) 글과 형광펜은 건드리지 않으므로 저장되는 것이 없다. PC용은 src/Glow.cs
const Glow = (() => {
  const can = typeof Highlight === 'function' && !!globalThis.CSS?.highlights, flow = /^(B|I|S|EM|MARK|SPAN|A|CODE|SMALL|STRONG|DEL)$/;
  const wordsOf = q => [...new Set(q.trim().toLowerCase().split(/\s+/).filter(Boolean))];
  const safe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), ruleOf = (l, loose) => new RegExp([...l].sort((a, b) => b.length - a.length).map(w => loose ? [...w].map(safe).join('\\s*') : safe(w)).join('|'), 'giu');
  // 굵은 글씨나 형광펜이 낱말 가운데서 갈려도 한 줄로 이어 찾는다
  function lines(root) {
    const o = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let home = null, now = null;
    for (let t; t = w.nextNode();) { let p = t.parentNode; while (p !== root && flow.test(p.nodeName)) p = p.parentNode; if (p !== home || !now) o.push(now = []), home = p; now.push(t); }
    return o;
  }
  function ranges(root, words, loose) {
    const o = [], rule = ruleOf(words, loose);
    for (const l of lines(root)) {
      const all = l.map(t => t.data).join(''); let i = 0, at = 0;
      for (const m of all.matchAll(rule)) {
        const r = new Range(), end = m.index + m[0].length; while (at + l[i].length <= m.index) at += l[i++].length; r.setStart(l[i], m.index - at);
        let k = i, b = at; while (b + l[k].length < end) b += l[k++].length; r.setEnd(l[k], end - b); o.push(r);
      }
    }
    return o;
  }
  // name: 칠하는 곳마다 하나(목록, 연 문서). roots: 글이 든 요소들. 칠한 자리를 돌려준다
  function paint(name, roots, words) {
    if (!can) return []; const o = words.length ? roots.flatMap(e => ranges(e, words, e.matches('.say'))) : [];
    if (o.length) CSS.highlights.set(name, new Highlight(...o)); else CSS.highlights.delete(name); return o;
  }
  // 찾은 말이 카드에 안 보일 만큼 아래에 있으면 그 줄부터 보여 준다(PC용의 Near)
  function near(text, words) { if (!words.length) return text; const l = text.split('\n'); let i = l.findIndex(x => { x = x.toLowerCase(); return words.some(w => x.includes(w)); }); while (i > 0 && l[i].includes('|') && l[i - 1].includes('|')) i--;   // 표는 첫 줄부터 있어야 표로 보인다
    return i < 6 ? text : '...\n' + l.slice(i - 1).join('\n'); }
  // 제목으로 보기의 한 줄: 찾은 말이 있는 줄을, 그 말이 보이는 데부터. brief: 줄에서 기호를 떼는 함수
  function brief(text, words, brief) {
    const l = words.length ? text.split('\n') : [], has = s => { s = s.toLowerCase(); return Math.min(...words.map(w => s.indexOf(w)).filter(i => i >= 0)); };
    for (let i = 0, n = 0; i < l.length && n < 5; i++) { const on = has(l[i]); if (on === Infinity) continue; n++; const b = brief(on > 120 ? l[i].slice(on - 30) : l[i]), at = has(b); if (at < Infinity) return at > 14 ? '…' + b.slice(at - 8) : b; }
    return brief(text);
  }
  return { can, brief, wordsOf, ranges, paint, near };
})();
