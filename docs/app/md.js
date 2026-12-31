// 글 규칙: md를 읽고, 보기 좋게 그리고, 다시 md로 적기. PC용 Markdown.cs, RichText.cs, Table.cs, Store.cs와 같은 규칙이다.
// 여기는 화면이나 구글을 모른다. 규칙을 바꿀 때는 PC용과 docs-format.md도 함께 바꾼다.
const Md = (() => {
  const Img = /!\[([^\]]*)\]\(([^)\s]+)\)/, ImgAll = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
  const Task = /^(\s*)([-*+]|\d+[.)])\s+\[([ xX])\](?:(\s+)(.*)|)$/, Head = /^(\s{0,3}(#{1,6})\s+)(.*?)\s*#*\s*$/;
  const Bullet = /^(\s*[-*+]\s+)(.*)$/, Num = /^(\s*(\d+)[.)]\s+)(.*)$/, Rule = /^\s{0,3}((-\s*){3,}|(\*\s*){3,}|(_\s*){3,})$/;
  const TagRe = /(?<![^\s(*~>,=])#(?=[\p{N}_/-]*\p{L})([\p{L}\p{M}\p{N}_/-]+)/uy, TagAll = new RegExp(TagRe.source, 'gu');
  const Paint = /<span style="color:\s*(red|blue|#[0-9a-fA-F]{6});?">(.*?)<\/span>/y, Pink = /<mark style="background:\s*pink;?">(.*?)<\/mark>/y;
  const Tint = /<span style="color:[^"<>]*">|<\/span>|<mark style="background:[^"<>]*">|<\/mark>/g;
  const LinkRe = /\[([^\]]+)\]\(([^)\s]+)\)/y, Bare = /https?:\/\/[^\s<>)\]]+/y;
  const Ruler = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/, NumCell = /^[-+−△▲(]?\s*[₩$]?\s*\d[\d,]*(\.\d+)?\s*(원|천원|만원|백만원|억원|억|만|%|명|건|개)?\s*\)?$/;
  const Signs = '\\`*_{}[]()#+-.!~>|<&"\'=:', Marks = ['**', '__', '~~', '==', '*', '_'];
  const PinkOpen = '<mark style="background:pink">';
  const at = (re, s, i) => { re.lastIndex = i; return re.exec(s); };
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const norm = s => s.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

  // ---- 표 ----
  const isRuler = l => l.includes('|') && Ruler.test(l);
  function split(line) {
    const r = []; let b = ''; line = line.trim();
    for (let i = line[0] === '|' ? 1 : 0; i < line.length; i++) {
      if (line[i] === '\\' && line[i + 1] === '|') { b += '|'; i++; }
      else if (line[i] === '|') { r.push(b); b = ''; if (i === line.length - 1) return clean(r); }
      else b += line[i];
    }
    r.push(b); return clean(r);
  }
  const clean = r => r.map(s => s.trim().replace(/\s*<br\s*\/?>\s*/gi, '\n'));
  function table(lines, i) {
    if (i + 1 >= lines.length || !lines[i].includes('|') || !isRuler(lines[i + 1])) return null;
    const rows = [split(lines[i])], rule = split(lines[i + 1]); let last = i + 1;
    if (rows[0].length !== rule.length) return null;
    while (last + 1 < lines.length && lines[last + 1].trim() && lines[last + 1].includes('|')) rows.push(split(lines[++last]));
    const n = Math.max(...rows.map(r => r.length)), align = rule.map(s => s.endsWith(':') ? s.startsWith(':') ? 'center' : 'right' : s.startsWith(':') ? 'left' : '');
    rows.forEach(r => { while (r.length < n) r.push(''); }); const merged = findMerged(rows);
    const nums = align.concat(Array(n - align.length).fill('')).map((_, c) => isNum(rows, merged, c));
    for (let c = 0; c < n; c++) if (!align[c]) align[c] = nums[c] ? 'right' : 'left';
    return { rows, align, last, merged, nums };
  }
  // 제목 아래가 모두 숫자인 칸인지. 빈칸과 줄표, 가로로 합친 칸은 세지 않는다
  function isNum(rows, merged, c) { const all = rows.slice(1).filter((_, i) => !merged.some(m => m.w > 1 && has(m, i + 1, c))).map(r => r[c].replace(/\*/g, '').trim()).filter(s => s && s !== '-'); return all.length > 0 && all.every(s => NumCell.test(s)); }

  // ---- 합친 칸 { r, c, h, w }: 글은 왼쪽 위 칸에만 있고, 가려진 칸에는 <(왼쪽 칸과 합침)나 ^(위 칸과 합침)를 적는다. docs-format.md, PC용 Table.cs와 같은 규칙 ----
  const has = (m, r, c) => r >= m.r && r < m.r + m.h && c >= m.c && c < m.c + m.w, meets = (a, b) => a.r < b.r + b.h && b.r < a.r + a.h && a.c < b.c + b.w && b.c < a.c + a.w;
  const inside = m => { const o = []; for (let r = m.r; r < m.r + m.h; r++) for (let c = m.c; c < m.c + m.w; c++) o.push([r, c]); return o; }, first = (m, r, c) => r === m.r && c === m.c;
  function findMerged(rows) {
    const by = rows.map(() => []), n = new Map();
    rows.forEach((l, r) => l.forEach((s, c) => { let m = s === '<' && c ? by[r][c - 1] : s === '^' && r ? by[r - 1][c] : null; if (!m) n.set(m = { r, c, h: 1, w: 1 }, 0); by[r][c] = m; n.set(m, n.get(m) + 1); m.h = Math.max(m.h, r - m.r + 1); m.w = Math.max(m.w, c - m.c + 1); }));
    const o = [...n.keys()].filter(m => m.h * m.w > 1 && n.get(m) === m.h * m.w && inside(m).every(([r, c]) => by[r][c] === m));   // 네모가 아니면 그냥 글자
    for (const m of o) for (const [r, c] of inside(m)) if (!first(m, r, c)) rows[r][c] = '';
    for (const l of rows) l.forEach((s, c) => { if (s === '\\<' || s === '\\^') l[c] = s[1]; }); return o;
  }
  // 보이는 칸들. 합치지 않은 칸은 크기가 1
  const spotAt = (merged, r, c) => merged.find(m => has(m, r, c)) || { r, c, h: 1, w: 1 };
  // 엑셀이 함께 복사해 둔 웹문서의 합친 칸. 글이 옆 칸으로 넘쳐 보이는 것(mso-ignore)은 합친 것이 아니다
  function spans(web) {
    const t = web && new DOMParser().parseFromString(web, 'text/html').querySelector('table'), o = [], full = new Set(); if (!t) return o;
    for (const [r, l] of [...t.rows].entries()) { let c = 0; for (const x of l.cells) { while (full.has(r + ' ' + c)) c++; let w = Math.max(1, x.colSpan), h = Math.max(1, x.rowSpan); if (w * h > 2000) return []; for (let y = 1; y < h; y++) for (let k = 0; k < w; k++) full.add((r + y) + ' ' + (c + k)); const at = c; c += w; const cut = /mso-ignore\s*:\s*([a-z-]+)/i.exec(x.getAttribute('style') || '')?.[1] || ''; if (/colspan/i.test(cut)) w = 1; if (/rowspan/i.test(cut)) h = 1; if (w * h > 1) o.push({ r, c: at, h, w }); } } return o;
  }

  // 표 창에서 쓰는 모양: 칸의 글과, 정해 둔 맞춤만(정하지 않은 칸은 빈 글)
  function grid(raw) { const l = raw.split('\n'), t = table(l, 0); if (!t) return null; const r = split(l[1]); return { rows: t.rows, merged: t.merged, align: t.align.map((_, i) => { const s = r[i] || ''; return s.endsWith(':') ? s.startsWith(':') ? 'center' : t.nums[i] ? '' : 'right' : s.startsWith(':') ? 'left' : ''; }) }; }
  function toTable(rows, align, merged = []) {
    const safe = s => s.replace(/\r/g, '').trim().replace(/\|/g, '\\|').replace(/[ \t]*\n[ \t]*/g, '<br>').replace(/\t/g, ' '), row = c => '| ' + c.join(' | ') + ' |';
    const num = c => isNum(rows, merged, c), all = rows.map(r => r.map(safe).map(s => s === '<' || s === '^' ? '\\' + s : s)); for (const m of merged) for (const [r, c] of inside(m)) if (!first(m, r, c)) all[r][c] = c === m.c ? '^' : '<';
    return [row(all[0]), row(align.map((a, c) => a === 'center' ? ':---:' : a === 'right' || !a && num(c) ? '---:' : a === 'left' ? ':---' : '---')), ...all.slice(1).map(row)].join('\n');
  }
  // 엑셀에서 복사한 글: 탭과 줄바꿈으로 나뉘고, 줄바꿈이 든 칸은 "로 묶여 온다
  function tabs(s, web) {
    s = norm(s).replace(/[\n\0]+$/, ''); const rows = [[]]; let i = 0;
    for (;;) {
      const q = /^"((?:[^"]|"")*)"(?=[\t\n]|$)/.exec(s.slice(i)); let v;
      if (q && /[\n\t"]/.test(q[1])) { v = q[1].replace(/""/g, '"'); i += q[0].length; } else { const m = /[\t\n]/.exec(s.slice(i)), e = m ? i + m.index : s.length; v = s.slice(i, e); i = e; }
      rows.at(-1).push(v.trim()); if (i >= s.length) break; if (s[i++] === '\n') rows.push([]);
    }
    const n = Math.max(...rows.map(r => r.length)); rows.forEach(r => { while (r.length < n) r.push(''); });
    // 가려진 칸 자리에 글이 있으면 줄이 어긋난 것이라 합치지 않는다
    rows.merged = spans(web).filter(m => m.r < rows.length && m.c < n).map(m => ({ ...m, h: Math.min(m.h, rows.length - m.r), w: Math.min(m.w, n - m.c) })).filter(m => m.h * m.w > 1 && inside(m).every(([r, c]) => first(m, r, c) || !rows[r][c]));
    // 맨 아래와 맨 오른쪽의 빈칸은 뺀다
    while (rows.length > 1 && !rows.merged.some(m => m.r + m.h === rows.length) && rows.at(-1).every(v => !v)) rows.pop();
    while (rows[0].length > 1 && !rows.merged.some(m => m.c + m.w === rows[0].length) && rows.every(r => !r.at(-1))) rows.forEach(r => r.pop());
    return rows;
  }

  // ---- 줄 안의 꾸밈: {t, b, i, s, m(형광펜), c(글씨 색), k(코드), u(주소), a(자동으로 파란 글), x(통째로 다루는 것)} ----
  function close(s, mk, from) {
    for (let i = from; i + mk.length <= s.length; i++) { if (s[i] === '\\') { i++; continue; } if (s.startsWith(mk, i)) return i; }
    return s.indexOf(mk, from);
  }
  const style = (a, b) => a.c === b.c && a.u === b.u && !a.b === !b.b && !a.i === !b.i && !a.s === !b.s && a.m === b.m && !a.k === !b.k;
  function add(r, g) {
    if (g.x == null && !g.t) return;
    const p = r[r.length - 1];
    if (p && p.x == null && g.x == null && style(p, g) && !p.a === !g.a && !g.u) r[r.length - 1] = { ...p, t: p.t + g.t }; else r.push(g);
  }
  const isFile = u => /^(?:\.\.\/)*(files|싱크메모_첨부파일)\/[^/\\:]+$/.test(u);
  // 다른 문서로 가는 링크: [제목](카테고리/파일 이름.md#만든 시각). 규칙은 docs-format.md "문서끼리 연결", PC용 DocLink.cs와 같다
  const DocRe = /^(?:\.\.\/)*(?!(?:images|files|포스트잇_이미지|싱크메모_첨부파일)\/)((?:[^\/\\:()#\s]+\/)?[^\/\\:()#\s]+)\.md(?:#([^()\s]*))?$/i, BornRe = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/;
  function docOf(u) { const m = DocRe.exec(u); if (!m) return null; let name = m[1]; try { name = decodeURIComponent(name); } catch { } return { name, born: BornRe.test(m[2] || '') ? m[2] : null }; }
  const docLink = (name, born, from) => `[${name.slice(name.lastIndexOf('/') + 1).replace(/\[/g, '(').replace(/\]/g, ')')}](${from ? '../' : ''}${name.split('/').map(escFile).join('/')}.md${born ? '#' + born : ''})`;
  // 글에 든 문서 링크 { name, born, label }. 코드 칸은 뺀다
  function docs(text) {
    const r = []; if (!/\.md[#)]/i.test(text)) return r; let fence = false;
    for (const l of text.split('\n')) { if (l.trimStart().startsWith('```')) { fence = !fence; continue; } if (!fence && l.includes('](')) for (const m of l.replace(/`[^`]+`/g, 'x').matchAll(/(?<![!\\])\[([^\]]+)\]\(([^)\s]+)\)/g)) { const d = docOf(m[2]); if (d) r.push({ ...d, label: m[1] }); } } return r;
  }
  // 문서 링크를 제목만 남긴다. 다른 사람에게 보내는 글에는 링크를 따라갈 문서가 없다. nameOf(링크, 적힌 제목) -> 지금 제목이나 null
  function undoc(text, nameOf) {
    let fence = false; return !/\.md[#)]/i.test(text) ? text : text.split('\n').map(l => l.trimStart().startsWith('```') ? (fence = !fence, l) : fence ? l : l.replace(/`[^`]+`|(?<![!\\])\[([^\]]+)\]\(([^)\s]+)\)/g, (all, t, u) => { const d = u && docOf(u); return d ? (nameOf(d, t) ?? t).replace(/[\\`*_~=<>[\]#|]/g, '\\$&') : all; })).join('\n');
  }
  function inline(s, st = {}, r = []) {
    let buf = '', i = 0, m;
    const flush = () => { if (buf) add(r, { ...st, t: buf }); buf = ''; };
    while (i < s.length) {
      const c = s[i];
      if (c === '\\' && i + 1 < s.length && Signs.includes(s[i + 1])) { buf += s[i + 1]; i += 2; continue; }
      if (c === '!' && (m = Img.exec(s.slice(i))) && m.index === 0) { flush(); r.push({ x: m[0] }); i += m[0].length; continue; }
      if (c === '`') { const e = s.indexOf('`', i + 1); if (e > i + 1) { flush(); add(r, { ...st, t: s.slice(i + 1, e), k: 1 }); i = e + 1; continue; } }
      const mk = Marks.find(k => s.startsWith(k, i));
      if (mk && !(mk[0] === '_' && i > 0 && /[\p{L}\p{N}]/u.test(s[i - 1]))) {
        const a = i + mk.length, e = close(s, mk, a);
        if (e > a && s[a] !== ' ' && s[e - 1] !== ' ') {
          flush(); const x = { ...st };
          if (mk === '~~') x.s = 1; else if (mk === '==') x.m = 'yellow'; else if (mk.length === 2) x.b = 1; else x.i = 1;
          inline(s.slice(a, e), x, r); i = e + mk.length; continue;
        }
      }
      if (c === '<' && (m = at(Pink, s, i))) { flush(); inline(m[1], { ...st, m: 'pink' }, r); i += m[0].length; continue; }
      if (c === '<' && (m = at(Paint, s, i))) { flush(); inline(m[2], { ...st, c: m[1].toLowerCase() }, r); i += m[0].length; continue; }
      if (c === '[' && (m = at(LinkRe, s, i))) { flush(); r.push(isFile(m[2]) || docOf(m[2]) ? { x: m[0] } : { ...st, t: m[1], u: m[2] }); i += m[0].length; continue; }
      if (c === '#' && (m = at(TagRe, s, i)) || c === 'h' && (m = at(Bare, s, i))) { flush(); add(r, { ...st, t: m[0], a: 1 }); i += m[0].length; continue; }
      buf += c; i++;
    }
    flush(); return r;
  }

  // ---- 문단: 한 줄이 문단 하나. kind: text head bullet num task quote code block ----
  function one(line) {
    const l = line.trimEnd(), u = { kind: 'text', pre: '' }; let body = l, m;
    if (Rule.test(l)) return whole(line);
    if (m = Head.exec(line)) { u.kind = 'head'; u.pre = m[1]; body = m[3]; }
    else if (m = Task.exec(l)) { u.kind = 'task'; body = m[5] || ''; u.pre = l.slice(0, l.length - body.length); }
    else if (m = Bullet.exec(line)) { u.kind = 'bullet'; u.pre = m[1]; body = m[2].trimEnd(); }
    else if (m = Num.exec(line)) { u.kind = 'num'; u.pre = m[1]; body = m[3].trimEnd(); }
    else if (l.trimStart()[0] === '>') { u.kind = 'quote'; body = l.trimStart().replace(/^[> ]+/, ''); u.pre = l.slice(0, l.length - body.length); }
    if (u.kind === 'task' && !body) u.pre = line;
    u.segs = inline(body); u.raw = line;
    if (u.kind === 'task' && !/\s$/.test(u.pre)) u.pre += ' ';
    u.seen = body_(u, u.segs); return u;
  }
  const whole = md => ({ kind: 'block', pre: '', segs: [{ x: md }], raw: md });
  function read(text) {
    const r = [], lines = text.split('\n'); let box = null, n = 0;
    lines.forEach((l, i) => {
      if (i < n) return;
      if (l.trimStart().startsWith('```')) {
        if (!box) { box = { open: l, count: 0 }; if (i === lines.length - 1) { box.empty = 1; r.push({ kind: 'code', box, segs: [], at: i }); } return; }
        box.close = l; if (!box.count) { box.empty = 1; r.push({ kind: 'code', box, segs: [], at: i }); }
        box = null; return;
      }
      let u, t;
      if (box) { box.count++; u = { kind: 'code', box, segs: l ? [{ t: l }] : [] }; }
      else if (t = table(lines, i)) { u = whole(lines.slice(i, t.last + 1).join('\n')); n = t.last + 1; }
      else u = one(l);
      u.at = i; r.push(u);
    });
    return r;
  }
  function write(all) {
    const o = []; let box = null;
    all.forEach((u, i) => {
      if (box && u.box !== box) { o.push(box.close || '```'); box = null; }
      if (u.kind === 'code') {
        if (!box) { box = u.box; o.push(box.open); }
        const code = u.segs.map(g => g.x ?? g.t).join('');
        if (!(box.empty && !code && all[i + 1]?.box !== box && all[i - 1]?.box !== box)) o.push(code);
      } else o.push(line(u));
    });
    if (box && box.close) o.push(box.close);
    return o.join('\n');
  }
  // 고치지 않은 줄은 적혀 있던 그대로 저장한다
  function line(u) {
    if (u.kind === 'block') return u.segs.map(g => g.x ?? g.t).join('\n');
    const now = body_(u, u.segs);
    return u.raw != null && now === u.seen ? u.raw : u.pre + now;
  }
  function body_(u, segs) { const s = written(u, segs); return u.kind === 'head' && s.trimEnd().endsWith('#') ? s.trimEnd() + ' #' : s; }
  // 적은 것을 다시 읽어 화면과 같은지 확인하고, 다르면 기호 앞에 \를 붙인다
  function written(u, segs) {
    const a = build(segs, false, true); if (fits(u, a, segs)) return a;
    let b = build(segs, true, true); if (!fits(u, b, segs)) b = lead(b); if (fits(u, b, segs)) return b;
    const l = lead(a); if (fits(u, l, segs)) return l;
    let p = build(segs, true, false); if (!fits(u, p, segs)) p = lead(p); return p;
  }
  function lead(s) {
    const m = /^(\s*)(\d+)([.)].*)$/.exec(s); if (m) return m[1] + m[2] + '\\' + m[3];
    const n = s.length - s.trimStart().length; return n < s.length && Signs.includes(s[n]) && s[n] !== '\\' ? s.slice(0, n) + '\\' + s.slice(n) : s;
  }
  function fits(u, s, want) {
    const line = u.pre + s + (u.kind === 'head' && s.trimEnd().endsWith('#') ? ' #' : ''), l = line.trimEnd(); let k = 'text', body = l, m;
    if (l.trimStart().startsWith('```') || isRuler(l) || Rule.test(l)) return false;
    if (m = Head.exec(line)) { k = 'head'; body = m[3]; } else if (m = Task.exec(l)) { k = 'task'; body = m[5] || ''; }
    else if (m = Bullet.exec(line)) { k = 'bullet'; body = m[2]; } else if (m = Num.exec(line)) { k = 'num'; body = m[3]; }
    else if (l.trimStart()[0] === '>') { k = 'quote'; body = l.trimStart().replace(/^[> ]+/, ''); }
    return k === u.kind && same(inline(body), want);
  }
  function same(a, b) {
    const x = chars(a), y = chars(b);
    return x.length === y.length && x.every((p, i) => p[0] === y[i][0] && (!p[0].trim() || p[1].x != null || style(p[1], y[i][1])));
  }
  function chars(l) {
    const r = []; for (const g of l) if (g.x != null) r.push(['\0' + g.x, g]); else for (const c of g.t) r.push([c, g]);
    while (r.length && !r[0][0].trim()) r.shift(); while (r.length && !r[r.length - 1][0].trim()) r.pop(); return r;
  }
  // 바깥에서 안으로: 글씨 색, 형광펜, 취소선, 굵게와 기울임
  function build(l, escape, styled, depth = 0) {
    if (depth === 4 || !styled) return l.map(g => g.x != null ? g.x : g.u ? '[' + g.t.replace(/\[/g, '(').replace(/\]/g, ')') + '](' + g.u + ')'
      : g.k && !g.t.includes('`') ? '`' + g.t + '`' : !escape || g.a ? g.t : g.t.replace(/[\\`*_~=<[]/g, '\\$&')).join('');
    const key = g => g.x != null ? '' : depth === 0 ? g.c || '' : depth === 1 ? !g.m ? '' : g.m === 'pink' ? PinkOpen : '==' : depth === 2 ? g.s ? '~~' : '' : (g.b ? '**' : '') + (g.i ? g.b ? '_' : '*' : '');
    let o = '';
    for (let i = 0; i < l.length;) {
      const k = key(l[i]); let j = i + 1;
      while (j < l.length && (key(l[j]) === k || k && l[j].x != null && (q => q && key(q) === k)(l.slice(j).find(g => g.x == null)))) j++;
      const t = build(l.slice(i, j), escape, styled, depth + 1), core = t.replace(/^[ \t]+|[ \t]+$/g, ''); i = j;
      if (!k || !core) { o += t; continue; }
      const n = t.indexOf(core);
      o += t.slice(0, n) + (depth === 0 ? '<span style="color:' + k + '">' + core + '</span>' : k + core + (k === '**_' ? '_**' : k === PinkOpen ? '</mark>' : k)) + t.slice(n + core.length);
    }
    return o;
  }

  // ---- 화면에 그리기 (모든 글자는 esc를 거친다) ----
  const safe = u => /^(https?:|mailto:)/i.test(u) ? u : null;
  const fileOf = u => { const m = /^(?:\.\.\/)*(images|files|포스트잇_이미지|싱크메모_첨부파일)\/([^/\\:]+)$/.exec(u); if (!m) return null; try { return m[1] + '/' + decodeURIComponent(m[2]); } catch { return m[1] + '/' + m[2]; } };
  // 링크 카드: 줄에 링크 하나만 있고 그 주소의 제목과 그림을 알면(cardOf) 카드로 그린다. PC용 Preview.cs와 같은 규칙
  const LoneRe = /^\s*(?:\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|(https?:\/\/[^\s<>]+))\s*$/i;
  const lone = l => { const m = LoneRe.exec(l); return m && { label: m[1], url: m[2] || m[3] }; };
  function urls(text) {
    const r = new Set(); let fence = false; if (!text.includes('://')) return r;
    for (const l of text.split('\n')) { if (l.trimStart().startsWith('```')) { fence = !fence; continue; } const k = !fence && lone(l); if (k) r.add(k.url); } return r;
  }
  const look = { cardOf: () => null, docOf: () => null };   // docOf(문서 링크, 적힌 제목) -> 지금 제목. 못 찾으면 null
  function card(x) {
    const k = lone(x), i = k && look.cardOf(k.url); if (!i) return ''; let host = ''; try { host = new URL(k.url).hostname.replace(/^(www|m)\./, ''); } catch { return ''; }
    const pic = /^[A-Za-z0-9+/=]+$/.test(i.Image || '') ? `<img src="data:image/jpeg;base64,${i.Image}" alt="">` : '';
    return `<a class="atom link1" contenteditable="false" data-x="${esc(x)}" href="${esc(k.url)}" target="_blank" rel="noopener noreferrer">${pic}<span><b>${esc(k.label && !/^\s*https?:/i.test(k.label) ? k.label : i.Title)}</b>${i.Text ? `<small>${esc(i.Text)}</small>` : ''}<small>${esc(host)}</small></span></a>`;
  }
  // 그림의 크기: 대괄호 안의 끝에 "=50%"처럼 적는다(docs-format.md "그림의 크기"). 줄의 너비에 견준 것이고, 없으면 원래 크기
  const SizeRe = /\s*=(\d{1,3})%$/, sizeOf = alt => { const m = SizeRe.exec(alt), n = m ? +m[1] : 0; return n >= 5 && n < 100 ? n : 0; };
  const resize = (x, n) => x.replace(/^!\[([^\]]*)\]/, (_, alt) => { const t = alt.replace(SizeRe, ''); return `![${t}${n ? (t ? ' ' : '') + '=' + n + '%' : ''}]`; });
  function atom(x) {
    let m;
    if (m = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(x)) { const f = fileOf(m[2]), n = f && sizeOf(m[1]); return `<span class="atom pic" contenteditable="false" data-x="${esc(x)}"${f ? ` data-pic="${esc(f)}"` : ''}${n ? ` style="max-width:${n}%"` : ''}>${f ? '그림을 불러오는 중' : '[이미지] ' + esc(m[1].replace(SizeRe, '') || m[2])}</span>`; }
    if ((m = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(x)) && docOf(m[2])) { const t = look.docOf(docOf(m[2]), m[1]); return `<span class="atom doc1${t == null ? ' lost' : ''}" contenteditable="false" data-x="${esc(x)}" data-doc="${esc(m[2])}">${esc(t ?? m[1])}</span>`; }
    if (m) return `<span class="atom file" contenteditable="false" data-x="${esc(x)}" data-file="${esc(fileOf(m[2]) || '')}">${esc(m[1].replace(/^📎\s*/u, ''))}</span>`;
    if (Rule.test(x)) return `<span class="atom rule" contenteditable="false" data-x="${esc(x)}"></span>`;
    const t = table(x.split('\n'), 0);
    if (t) return `<div class="atom table" contenteditable="false" data-x="${esc(x)}"><table>${t.rows.map((r, i) => '<tr>' + r.map((c, k) => { const m = spotAt(t.merged, i, k); return !first(m, i, k) ? '' : `<t${i ? 'd' : 'h'}${m.w > 1 ? ` colspan="${m.w}"` : ''}${m.h > 1 ? ` rowspan="${m.h}"` : ''}${m.w === 1 && t.nums[k] ? ' class="n"' : ''} style="text-align:${t.align[k]}">${c.split('\n').map(s => html(inline(s))).join('<br>')}</t${i ? 'd' : 'h'}>`; }).join('') + '</tr>').join('')}</table></div>`;
    return `<span class="atom" contenteditable="false" data-x="${esc(x)}">${esc(x)}</span>`;
  }
  function html(segs) {
    return segs.map(g => {
      if (g.x != null) return atom(g.x);
      let h = esc(g.t);
      if (g.k) h = `<code>${h}</code>`;
      if (g.u) { const u = safe(g.u); h = `<a data-u="${esc(g.u)}"${u ? ` href="${esc(u)}" target="_blank" rel="noopener noreferrer"` : ''}>${h}</a>`; }
      else if (g.a) h = g.t[0] === '#' ? `<span class="tag" data-tag="${esc(g.t.slice(1))}">${h}</span>` : `<a class="auto" href="${esc(g.t)}" target="_blank" rel="noopener noreferrer">${h}</a>`;
      if (g.i) h = `<i>${h}</i>`; if (g.b) h = `<b>${h}</b>`; if (g.s) h = `<s>${h}</s>`;
      if (g.m) h = `<mark class="${g.m}">${h}</mark>`;
      if (g.c) h = `<span data-c="${esc(g.c)}" style="color:${g.c === 'red' ? '#D32F2F' : g.c === 'blue' ? '#1565C0' : /^#[0-9a-f]{6}$/i.test(g.c) ? g.c : 'inherit'}">${h}</span>`;
      return h;
    }).join('');
  }
  const deep = u => { let n = 0; for (const c of /^\s*/.exec(u.pre || '')[0]) n += c === '\t' ? 4 : 1; return n; };
  const cls = u => 'l ' + u.kind + (u.kind === 'head' ? ' h' + (u.pre.match(/#/g) || []).length : '') + (u.kind === 'task' && /\[[xX]\]/.test(u.pre) ? ' done' : '');
  function row(u) {
    const n = deep(u), mark = u.kind === 'num' ? /\d+/.exec(u.pre)[0] + '.' : '';
    const src = u.kind === 'text' && u.raw != null && u.segs.some(g => g.u || g.a) && body_(u, u.segs) === u.seen ? card(u.raw.trim()) : '';
    return `<div class="${cls(u)}"${mark ? ` data-n="${mark}"` : ''}${n || mark.length > 3 ? ` style="${n ? `margin-left:${n * .45}em` : ''}${mark.length > 3 ? `;padding-left:${1.75 + (mark.length - 3) * .6}em` : ''}"` : ''}>${src || html(u.segs) || '<br>'}</div>`;
  }
  const render = (text, most = 1e9, cardOf) => { const was = look.cardOf; if (cardOf) look.cardOf = cardOf; try { return read(text).slice(0, most).map(row).join(''); } finally { look.cardOf = was; } };

  // ---- 목록의 단계: 하위 항목, 들여쓰기와 내어쓰기, 접기. 제목도 그 아래 글을 접는다. PC용 Outline.cs와 같은 규칙 ----
  const outline = (() => {
    const deepOf = l => { let n = 0; for (const c of /^\s*/.exec(l)[0]) n += c === '\t' ? 4 : 1; return n; };
    // deep: 앞 빈칸 수(탭은 4), wide: 기호의 너비(하위 항목은 이만큼 들어간다), inner: 코드 상자 안의 줄, pic: 그림이 든 줄은 접지 않는다
    function of(line) {
      const r = { deep: deepOf(line), num: -1 }, l = line.trimEnd(); let m; if (!l) { r.blank = true; return r; }
      if (Rule.test(l)) return r; if (m = Head.exec(line)) { r.head = m[2].length; r.body = m[3].trim(); r.pic = Img.test(r.body); return r; }   // head: 제목의 크기 1~6
      if (m = Task.exec(l)) r.body = m[5] || ''; else if (m = Bullet.exec(line)) r.body = m[2]; else if (m = Num.exec(line)) r.body = m[3]; else return r;
      r.list = true; r.body = r.body.trim(); r.pic = Img.test(r.body); m = /^\s*(?:[-*+]|(\d+)[.)])/.exec(line); r.wide = m[1] ? m[1].length + 2 : 2; if (m[1] && +m[1] < 2 ** 31) r.num = +m[1]; return r;
    }
    // 줄의 글을 짧은 이름으로 바꾼다(FNV-1a). 설정 파일에 메모의 글이 그대로 남지 않게
    const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(16).padStart(8, '0'); };
    function rows(lines) {
      let fence = -1; const seen = new Map();
      return lines.map(l => {
        const edge = l.trimStart().startsWith('```'); let r;
        if (fence >= 0) { r = { deep: fence, num: -1, inner: !edge }; if (edge) fence = -1; } else { r = of(l); if (edge) fence = r.deep; }
        if (r.list || r.head) { const k = (r.head ? 'h' : '') + hash(r.body), n = (seen.get(k) || 0) + 1; seen.set(k, n); r.key = n === 1 ? k : k + '.' + n; } return r;
      });
    }
    // i번째 줄에 딸린 마지막 줄. 딸린 것이 없으면 i
    // 제목은 크기가 같거나 더 큰 제목이 나올 때까지. 목록은 제목을 넘지 않는다
    function end(r, i) { let last = i; const h = r[i].head; if (!r[i].list && !h) return i; for (let k = i + 1; k < r.length; k++) { if (r[k].blank) continue; if (h ? r[k].head && r[k].head <= h : r[k].head || r[k].deep <= r[i].deep) break; last = k; } return last; }
    // 맨 첫 줄의 제목이 문서 끝까지 거느리면 문서의 제목이므로 접지 않는다
    const whole1 = (r, i, e) => { for (let k = 0; k < i; k++) if (!r[k].blank) return false; for (let k = e + 1; k < r.length; k++) if (!r[k].blank) return false; return true; };
    const can = (r, i) => { if (!r[i].list && !r[i].head || r[i].pic) return false; const e = end(r, i); return e > i && !(r[i].head && whole1(r, i, e)); };
    function hidden(r, keys) { const o = new Set(); r.forEach((x, i) => { if (x.key && keys.includes(x.key) && can(r, i)) for (let k = i + 1, e = end(r, i); k <= e; k++) o.add(k); }); return o; }
    // 줄마다 바로 위 형제의 자리. 없으면 -1
    function before(r) {
      const up = [];
      return r.map((x, i) => { let o = -1; if (x.blank) return o; while (up.length && r[up.at(-1)].deep > x.deep) up.pop(); if (up.length && r[up.at(-1)].deep === x.deep) { const p = up.pop(); if (x.list) o = p; } if (x.list) up.push(i); return o; });
    }
    // a~b 줄과 거기 딸린 줄을 옮긴다. 들여쓰기는 바로 위 형제의 하위로 한 단계만. 바뀐 것이 없으면 null
    function move(lines, a, b, less) {
      const r = rows(lines), was = before(r), moved = new Set(), top = new Set(), o = [...lines];
      for (let i = a; i <= b && i < r.length; i++) {
        if (!r[i].list || moved.has(i)) continue; const d = r[i].deep, e = end(r, i); let to = d, k = i - 1;
        if (less) { if (!d) continue; while (k >= 0 && (r[k].blank || r[k].deep >= d)) k--; to = k < 0 ? 0 : r[k].deep; }
        else {
          while (k >= 0 && (r[k].blank || r[k].deep > d)) k--;
          if (k < 0 || !r[k].list) to = d || 2; else if (r[k].deep === d) { to = d + r[k].wide; for (let j = k + 1; j < i; j++) if (r[j].list) { to = r[j].deep; break; } }
        }
        for (let j = i; j <= e; j++) moved.add(j); if (to === d) continue; top.add(i);
        for (let j = i; j <= e; j++) { if (r[j].blank) continue; r[j].deep = Math.max(0, r[j].deep + to - d); if (!r[j].inner) o[j] = ' '.repeat(r[j].deep) + o[j].trimStart(); }
      }
      if (!top.size) return null; const now = before(r), num = r.map(x => x.num);   // 번호 목록은 1, 2, 3으로 이어지던 것만 다시 잇는다
      r.forEach((x, i) => {
        if (x.num < 0) return; const p = now[i], q = was[i];
        if (top.has(i)) num[i] = p >= 0 && r[p].num >= 0 ? num[p] + 1 : 1;
        else if ((p !== q || p >= 0 && num[p] !== r[p].num) && p >= 0 && r[p].num >= 0 && q >= 0 && r[q].num >= 0 && x.num === r[q].num + 1) num[i] = num[p] + 1;
        if (num[i] !== x.num) o[i] = o[i].replace(/\d+/, num[i]);
      });
      return o;
    }
    // 화면의 문단들로 만든 줄 정보. 글로 적지 않고 바로 만들어 빠르다
    const ofUnits = us => us.map(u => { const t = u.kind === 'code' ? u.box.open : u.pre + (u.segs[0]?.x ?? u.segs[0]?.t ?? ''), list = /^(bullet|num|task)$/.test(u.kind), head = u.kind === 'head' ? u.pre.split('#').length - 1 : 0; return { deep: deepOf(t), list, head, blank: u.kind !== 'code' && !list && !t.trim() && u.segs.length < 2, pic: (list || !!head) && u.segs.some(g => g.x != null && g.x[0] === '!') }; });
    return { rows, end, can, hidden, move, ofUnits };
  })();

  // ---- 제목, 태그, 한 줄 보기 ----
  const strip = l => l.replace(Tint, '').replace(/\*\*|__|~~|==|`/g, '');
  const onlyTags = l => { const t = l.replace(TagAll, ''); return t !== l && !t.replace(/[ ,]/g, '').trim(); };
  function sanitize(s) {
    s = s.replace(/[\x00-\x1f\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '');
    if (s.length > 40) s = s.slice(0, /[\uD800-\uDBFF]/.test(s[39]) ? 39 : 40).replace(/^[ .]+|[ .]+$/g, '');
    return /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(s) ? '메모 ' + s : s;
  }
  function title(text) {
    let tags = '';
    for (const raw of text.split('\n')) {
      let l = raw.replace(ImgAll, '').replace('[📎 ', '[').replace(/<br>/g, ' ').trim().replace(/^(#{1,6}\s+|>\s*|[-*+]\s+\[[ xX]\]\s*|[-*+]\s+|\d+[.)]\s+)+/, '');
      l = strip(l.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')).replace(/\\/g, '');
      const only = onlyTags(l); l = sanitize(l);
      if (only) { tags = tags || l; continue; }
      if (l.replace(/[-_* ]/g, '')) return l;
    }
    return tags;
  }
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const isTitle = (leaf, t) => t !== '' && new RegExp('^' + reEsc(t) + '( \\d+)?$', 'i').test(leaf);
  function tags(text) {
    const r = []; let fence = false;
    for (const l of text.split('\n')) {
      if (l.trimStart().startsWith('```')) { fence = !fence; continue; }
      if (fence || !l.includes('#')) continue;
      for (const m of l.replace(/`[^`]+`|!?\[[^\]]*\]\([^)]*\)|https?:\/\/\S+/g, 'x').matchAll(TagAll)) if (!r.some(t => t.toLowerCase() === m[1].toLowerCase())) r.push(m[1]);
    }
    return r;
  }
  function brief(text, name) {
    let first = true;
    for (const one of text.replace(/\[📎 /g, '[').split('\n')) {
      let l = one.trim();
      if (!l || onlyTags(l) || l.startsWith('```') || /^[-*_]{3,}$/.test(l) || isRuler(l)) continue;
      if (l[0] === '|') l = split(l).filter(c => c && c !== '<' && c !== '^').join('  ').replace(/\n/g, ' ');
      l = strip(l.replace(ImgAll, '[사진]').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^(#{1,6}|[-*+]|\d+\.|>)\s+(\[[ xX]\]\s*)?/, '')).trim();
      if (!l) continue;
      if (first && isTitle(name, sanitize(l))) { first = false; continue; }
      return l.slice(0, 200);
    }
    return '';
  }
  // 카테고리 안의 문서는 images, files 앞에 ../ 가 붙는다
  const fixLinks = (text, cat) => text.replace(/\]\((?:\.\.\/)*(images|files|포스트잇_이미지|싱크메모_첨부파일)\//g, '](' + (cat ? '../' : '') + '$1/');
  const escFile = f => f.replace(/[%\s()#[\]]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
  const sameText = (a, b) => fixLinks(a, '') === fixLinks(b, '');
  const locked = t => /^```thync-lock$/m.test(t);
  return { outline, onlyTags, read, write, one, inline, html, render, row, cls, esc, norm, title, isTitle, sanitize, tags, brief, fixLinks, sameText, locked, table, escFile, style, add, safe, deep, urls, lone, fileOf, grid, toTable, tabs, spotAt, meets, inside, look, docOf, docLink, docs, undoc, sizeOf, resize };
})();
if (typeof module !== 'undefined') module.exports = Md;
