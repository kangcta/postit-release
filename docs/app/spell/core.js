// 맞춤법과 띄어쓰기 규칙. 글 한 문단을 받아 고칠 곳을 찾는다. PC용 src/Spell.cs와 한 가지도 다르지 않게 고친다(test/spell-same.sh가 견준다).
// 띄어쓰기는 Kiwi(kiwi)가 나눈 것을 그대로 믿지 않고, 여러 번 확인된 것만 알린다. 맞는 글을 틀렸다고 하지 않는 것이 먼저다.
//   kiwi.space(글, true/false), kiwi.tokenize(글) -> [{ position, tag, str }]
const Han = /[가-힣]/, Gap = /[ \u00a0]/;
// 낱말 목록(words.txt). keep: 띄어쓰기를 건드리지 않을 말
export function words(txt) {
  const marked = []; marked.keep = [];
  for (const l of txt.split('\n')) { if (!l || l[0] === '#') continue; if (l[0] === '=') { marked.keep.push(l.slice(1).trim()); continue; } const [a, b] = l.replace(/\r$/, '').split('\t'); if (!b) continue; const head = a[0] === '^', tail = a.endsWith('$'); marked.push({ w: a.slice(head ? 1 : 0, tail ? -1 : undefined), to: b, head, tail }); }
  return marked.sort((x, y) => y.w.length - x.w.length || (x.w < y.w ? -1 : x.w > y.w ? 1 : 0));
}
const vowel = c => { const n = c.charCodeAt(0) - 0xac00; return n < 0 || n > 11171 ? -1 : Math.floor(n % 588 / 28); };
const coda = c => { const n = c.charCodeAt(0) - 0xac00; return n < 0 || n > 11171 ? -1 : n % 28; };
const Rules = [
  [/됬/g, () => '됐'], [/되(?=요|서|야(?!지기))/g, () => '돼'], [/돼(?=는|고(?!기)|니|므로|면|었|어)/g, () => '되'],
  [/(면|안|도|안 |면 |도 )되(?=[.!?~]|$)/g, (m, a) => a + '돼'],
  // 해야한다 -> 해야 한다
  [/(해|어|아|여|가|와|워|져|려|내|돼|써|춰|둬|줘|봐|나|사|서|켜)야(?=한다|합니다|해요|했|하는|할 |함|하며|하고|하지|하나|된다|됩니다|돼|되는)/g, (m, a) => a + '야 '],
  // 할수있다 -> 할수 있다(앞은 띄어쓰기가 띄운다)
  [/([가-힣])( ?)수(?=[있없][어다는을습음지던고으이])/g, (m, a, b) => coda(a) === 8 ? a + b + '수 ' : m],
  // 가던지 말던지 -> 가든지 말든지
  [/([가-힣])던지 ([가-힣]{1,4})던지/g, (m, a, b) => `${a}든지 ${b}든지`],
  // 할께 -> 할게
  [/([가-힣])께(?=요|[.!?~ ]|$)/g, (m, a) => coda(a) === 8 && !/[딸별들]/.test(a) ? a + '게' : m],
  // 율과 률: 받침이 없거나 ㄴ이면 율, 다른 받침이면 률
  [/([가-힣])률(?=[은는이가을를에의도과와로 ,.)]|$)/g, (m, a) => coda(a) === 0 || coda(a) === 4 ? a + '율' : m],
];
// 한 번에 하나씩 바꿀 자리들: [{ a, b, s }]
function spell(t, list) {
  const o = [], used = new Uint8Array(t.length), put = (a, b, s) => { for (let i = a; i < b; i++) if (used[i]) return; for (let i = a; i < b; i++) used[i] = 1; o.push({ a, b, s }); };
  for (const { w, to, head, tail } of list) for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) {
    const e = i + w.length; if (head && i && Han.test(t[i - 1]) || tail && e < t.length && Han.test(t[e])) continue; put(i, e, to);
  }
  for (const [re, f] of Rules) { re.lastIndex = 0; for (let m; (m = re.exec(t));) { const s = f(...m); if (s !== m[0]) put(m.index, m.index + m[0].length, s); if (!m[0]) re.lastIndex++; } }
  return o.sort((x, y) => x.a - y.a);
}
// 빈칸을 뺀 글자 번호마다 앞에 빈칸이 있는지
const gaps = t => { const o = new Set(); let n = 0; for (const c of t.split('')) if (/\s/.test(c)) o.add(n); else n++; return o; };
const Josa = /^(J|E|XS|VCP)/, Bound = /^(NNB|VV|VA|VX|MAG|NNG|NNP|NP)/;
const at = (l, p) => l.find(x => x.position === p), before = (l, p) => { let r = null; for (const x of l) { if (x.position >= p) break; r = x; } return r; };

export function check(text, kiwi, list, skip = new Set()) {
  if (text.length > 2000 || !Han.test(text)) return [];
  // 주소, 태그, 문서 링크, 숨은 글자는 그대로 둔다
  const keep = new Uint8Array(text.length); for (const m of text.matchAll(/(https?:\/\/|www\.)\S+|\S+@\S+|#[^\s#]+|\[\[[^\]]*\]\]|[\x00-\x1f\ufffc]+/g)) keep.fill(1, m.index, m.index + m[0].length);
  for (const w of list.keep || []) for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) keep.fill(1, i, i + w.length);
  const free = (a, b) => { for (let i = Math.max(0, a); i < Math.min(b, keep.length); i++) if (keep[i]) return false; return true; };
  // 1) 낱말을 바꾼 글 t. from: t의 글자마다 원래 글의 자리
  let t = ''; const from = [], turn = []; let i = 0;
  for (const e of spell(text, list)) { if (!free(e.a, e.b)) continue; while (i < e.a) { from.push(i); t += text[i++]; } for (let k = 0; k < e.s.length; k++) from.push(Math.min(e.a + k, e.b - 1)); t += e.s; i = e.b; turn.push([e.a, e.b]); }
  while (i < text.length) { from.push(i); t += text[i++]; }
  // 2) 띄어쓰기. flip: t에서 뺄 빈칸(-)과 띄울 자리(+)
  const cut = new Set(), add = new Set(), base = t.replace(/[\x00-\x1f\ufffc\u00a0]/g, ' ');
  if (kiwi) {
    const now = gaps(base), apart = gaps(kiwi.space(base, false)), loose = gaps(kiwi.space(base, true)), index = []; let n = 0; for (let k = 0; k < base.length; k++) { index.push(n); if (!/\s/.test(base[k])) n++; }
    let toks = null; const tokens = () => toks ||= kiwi.tokenize(base);
    for (let k = 1; k < base.length; k++) {
      const p = index[k]; if (/\s/.test(base[k]) || !Han.test(base[k]) || !Han.test(base[k - 1]) || !apart.has(p) || now.has(p)) continue;
      const l = tokens(), x = at(l, k), y = before(l, k); if (!x || !y || !Bound.test(x.tag) || !free(from[k] - 1, from[k] + 1)) continue;
      if (/^NN[GP]|^NP/.test(x.tag) && !/^(ETM|JKB|JKO|JKS|JX|EC)/.test(y.tag)) continue;   // 이름씨끼리는 붙여 써도 된다(종합소득세)
      if (/^(VV|VA|VX)/.test(x.tag) && !/^(EC|JK|JX)/.test(y.tag)) continue;
      if (/^EC/.test(y.tag) && !coda(base[k - 1]) && [0, 1, 4, 5, 6, 9, 14].includes(vowel(base[k - 1]))) continue;   // 보내주다, 정리해두다는 붙여 써도 된다
      if (x.tag === 'NNB' && (!/^(ETM|MM|EP)/.test(y.tag) || base[k] === '데' || base[k] === '지' && !/^지[가는도]? ?(\d|한|두|세|네|몇|얼마|오래|벌써|꽤)/.test(base.slice(k)))) continue; if (y.tag === 'MM' && /^(한번|한편|그때|이때|그날|이날|이번|저번|그중|이중|그동안|여러분|온종일|한동안|그것|이것|저것|아무것|이분|그분|저분|이쪽|그쪽|저쪽|한쪽|양쪽|이곳|그곳|저곳|각각|매년|매월)/.test(base.slice(y.position))) continue;
      if (x.tag === 'MAG') continue; add.add(k);
    }
    for (let k = 1; k < base.length - 1; k++) {
      if (base[k] !== ' ' || !Han.test(base[k - 1]) || !Han.test(base[k + 1]) || loose.has(index[k]) || !free(from[k] - 1, from[k] + 2)) continue;
      const s = base.slice(0, k) + base.slice(k + 1); if (gaps(kiwi.space(s, false)).has(index[k])) continue;   // 붙여도 다시 띄우지 않을 때만
      const l = kiwi.tokenize(s), x = at(l, k), y = before(l, k); if (!x || !y || !Josa.test(x.tag) || /^밖에/.test(s.slice(k))) continue;
      if (!/^(N|XR|XS|ETN)/.test(y.tag) && !(y.tag === 'JKB' && x.tag === 'JX' && !Han.test(s[k + x.str.length] || ' '))) continue; if (x.tag === 'XSN' && !/^(들|뿐|님)/.test(x.str)) continue; cut.add(k);
    }
  }
  // 3) 어절끼리 묶어서 돌려준다
  const o = [], edge = k => /\s/.test(base[k]) && !cut.has(k), dirty = new Set(); for (const [a, b] of turn) for (let k = 0; k < from.length; k++) if (from[k] >= a && from[k] < b) dirty.add(k); for (const k of [...cut, ...add]) dirty.add(k);
  for (const k0 of [...dirty].sort((x, y) => x - y)) {
    if (o.length && k0 < o.at(-1).z) continue; let a = k0, z = k0 + 1; while (a > 0 && !edge(a - 1)) a--; while (z < t.length && (!edge(z) || dirty.has(z))) z++;
    let fix = ''; for (let k = a; k < z; k++) fix += cut.has(k) ? '' : (add.has(k) ? ' ' : '') + t[k];
    let x = from[a], y = z < t.length ? from[z] : text.length, old = text.slice(x, y); const lead = /^[^가-힣a-zA-Z0-9]*/.exec(old)[0]; if (lead && fix.startsWith(lead)) { x += lead.length; old = old.slice(lead.length); fix = fix.slice(lead.length); }
    const tail = /[\s.?!~…)\]}"'”’,;:]*$/.exec(old)[0]; if (tail && fix.endsWith(tail)) { y -= tail.length; old = old.slice(0, old.length - tail.length); fix = fix.slice(0, fix.length - tail.length); }
    o.push({ z, a: x, b: y, was: old, fix });
  }
  return o.filter(e => e.was !== e.fix && !skip.has(e.was)).map(({ a, b, was, fix }) => ({ a, b, was, fix }));
}
