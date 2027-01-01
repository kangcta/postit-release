// 메모 꾸미기: 문서 배경 종이 여섯 가지와 장식 여섯 가지. 그림은 모두 직접 그린 식이다(바깥 그림 없음).
// 장식의 원본은 여기 하나이고, tools/deco.js가 PC(src/DecoArt.cs)와 안드로이드(res/drawable/deco_*.xml)의 것을 만든다.
// 저장: 색상 파일에 "문서 이름*look": "종이+장식" (docs-format.md)
const Paper = (() => {
  const PAPERS = [['plain', '백지'], ['legal', '리갈패드'], ['grid', '모눈지'], ['dots', '점 종이'], ['ledger', '장부 종이'], ['kraft', '크라프트지']];
  const DECOS = [['none', '장식 없음'], ['sync', '싱크 스티커'], ['magnet', '동그란 자석'], ['ribbon', '책갈피 리본'], ['tabs', '색인 탭'], ['binder', '사무용 집게'], ['ring', '스프링']];
  const NAVY = '#22336B', TEAL = '#4FC3DC', CORAL = '#FF8A65', INK = '#0B1A33', WHITE = '#FFFFFF';   // 싱크메모 아이콘의 색
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
  const F = (d, fill, fo = 1) => ({ d, fill, fo }), L = (d, stroke, so, sw) => ({ d, stroke, so, sw }), f = n => +n.toFixed(2);
  const box = (x, y, w, h, r) => `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
  const dot = (x, y, r) => `M${f(x - r)} ${y}A${r} ${r} 0 1 1 ${f(x + r)} ${y}A${r} ${r} 0 1 1 ${f(x - r)} ${y}Z`;
  const tab = (y, dx = 0) => `M${dx} ${y}H${dx + 7}Q${dx + 12} ${y} ${dx + 12} ${y + 5}V${y + 20}Q${dx + 12} ${y + 25} ${dx + 7} ${y + 25}H${dx}Z`;
  const magnet = c => [F(dot(13, 18, 11), INK, .25), F(dot(12, 15, 11), mix(c, INK, .25)), F(dot(12, 13.5, 10.5), c), F(dot(12, 13.5, 6.5), WHITE, .22), F(dot(8.5, 10, 2.2), WHITE, .8)];
  // 장식 조각: at은 종이의 어디에 붙는지(l 왼쪽 끝, c 가운데, r 오른쪽 끝, n 위쪽에 고르게 여러 개), x와 y는 그 자리에서 조각의 왼쪽 위까지, w와 h는 조각의 크기
  const ART = {
    sync: [{ at: 'r', x: -41, y: -12, w: 41, h: 41, p: [F(box(2, 3, 25, 25, 7), INK, .2), F(box(15, 14, 25, 25, 7), INK, .2), F(box(1, 1, 25, 25, 7), TEAL), F(box(14, 12, 25, 25, 7), CORAL), F('M21 12H26V19Q26 26 19 26H14V19Q14 12 21 12Z', WHITE)] }],
    magnet: [{ at: 'l', x: 14, y: -13, w: 26, h: 30, p: magnet(CORAL) }, { at: 'r', x: -38, y: -13, w: 26, h: 30, p: magnet(TEAL) }],
    ribbon: [{ at: 'r', x: -38, y: -8, w: 23, h: 38, p: [F('M2 3H22V37L12 29L2 37Z', INK, .2), F('M0 1H20V35L10 27L0 35Z', CORAL), F('M0 1H20V9H0Z', mix(CORAL, INK, .2)), L('M3 11V29M17 11V29', WHITE, .55, 1.2)] }],
    tabs: [{ at: 'r', x: 0, y: 36, w: 13, h: 94, p: [CORAL, '#F6C644', TEAL].flatMap((c, i) => [F(tab(2 + i * 32), INK, .18), F(tab(1 + i * 32), c), F(box(4, 7 + i * 32, 3, 13, 1.5), WHITE, .6)]) }],
    binder: [{ at: 'c', x: -27, y: -14, w: 54, h: 34, p: [L('M16 18C12 8 17 2 27 2C37 2 42 8 38 18', '#8493A6', 1, 3), L('M16 17C13 8 18 2 27 1.5', '#E3EAF1', 1, 1), F('M4 18H52L48 33H8Z', INK, .22), F('M7 14Q27 10 47 14L52 31H2Z', NAVY), F('M7 14Q27 10 47 14L48 18H6Z', WHITE, .22)] }],
    ring: [{ at: 'n', x: -5, y: -10, w: 10, h: 25, p: [F(dot(5, 20, 4), INK, .45), L('M5 20V3', NAVY, 1, 5), L('M4 19V3', WHITE, .45, 1.4)] }]
  };
  const RINGS = w => Math.max(2, Math.floor((w - 24) / 26));   // 스프링 개수와 자리: 양 끝에서 22
  const places = (deco, w) => (ART[deco] || []).flatMap(a => a.at === 'n' ? Array.from({ length: RINGS(w) }, (_, i) => [22 + (w - 44) * i / (RINGS(w) - 1) + a.x, a.y, a]) : [[(a.at === 'r' ? w : a.at === 'c' ? w / 2 : 0) + a.x, a.y, a]]);
  const path = o => `<path d="${o.d}" fill="${o.fill || 'none'}"${o.fill ? ` fill-opacity="${o.fo}"` : ` stroke="${o.stroke}" stroke-opacity="${o.so}" stroke-width="${o.sw}" stroke-linecap="round"`}/>`;

  // 종이의 색과 무늬. c: 색 한 줄(COLORS). 줄이 있는 종이는 줄 높이(row)에 맞춘다
  const RULED = { legal: 1, ledger: 1 }, base = (p, c) => p === 'kraft' ? mix(mix(c[2], c[4], .28), '#C9A77C', .38) : c[2], strip = (p, c) => p === 'legal' ? mix(c[3], c[4], .35) : p === 'kraft' ? mix(base(p, c), '#8A6A3F', .24) : c[3];
  const SPECKS = (() => { let s = 5, a = '', b = ''; const n = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 96; i++) { const x = 4 + n() * 188, y = 4 + n() * 190, t = `M${f(x)} ${f(y)}L${f(x + 2 + n() * 4)} ${f(y + n() * 3 - 1.5)}`; i % 2 ? a += t : b += t; } return [L(a, '#5B3D1C', .22, 1), L(b, WHITE, .4, 1)]; })();
  // 되풀이되는 무늬 한 칸: [너비, 높이, 조각들]
  function tile(p, c, row) {
    if (p === 'grid') { let l = ''; for (let i = 13; i < 52; i += 13) l += `M${i}.5 0V52M0 ${i}.5H52`; return [52, 52, [L(l, c[4], .16, 1), L('M.5 0V52M0 .5H52', c[4], .32, 1)]]; }
    if (p === 'dots') return [14, 14, [F(dot(7, 7, 1.1), c[4], .36)]];
    if (p === 'kraft') return [200, 200, SPECKS];
    if (p === 'legal') return [40, row, [L(`M0 ${row - 1.5}H40`, c[4], .42, 1)]];
    if (p === 'ledger') return [40, row * 2, [F(`M0 0H40V${row}H0Z`, c[3], .55)]];
    return null;
  }
  const css = (p, c, row) => { const t = tile(p, c, row); return t ? `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${t[0]}" height="${t[1]}">${t[2].map(path).join('')}</svg>`)}")` : 'none'; };
  // 고르는 창의 작은 그림
  function thumb(look, c, w = 92, h = 64) {
    const [p, d] = split(look), t = tile(p, c, 13), id = 'p' + (thumb.n = (thumb.n || 0) + 1), k = .62, bar = p === 'legal' ? 9 : 0;
    return `<svg viewBox="-8 -10 ${w + 18} ${h + 14}" width="${w + 18}" height="${h + 14}" aria-hidden="true">${t ? `<defs><pattern id="${id}" width="${t[0]}" height="${t[1]}" patternUnits="userSpaceOnUse" patternTransform="translate(0 ${bar})">${t[2].map(path).join('')}</pattern></defs>` : ''}<rect y="1.5" width="${w}" height="${h}" rx="5" fill="${INK}" fill-opacity=".25"/><rect width="${w}" height="${h}" rx="5" fill="${base(p, c)}"/>${t ? `<rect y="${bar}" width="${w}" height="${h - bar}" rx="5" fill="url(#${id})"/>` : ''}${bar ? `<path d="M0 ${bar}V5Q0 0 5 0H${w - 5}Q${w} 0 ${w} 5V${bar}Z" fill="${strip(p, c)}"/><path d="M12 ${bar}V${h}M14.5 ${bar}V${h}" stroke="#D9534A" stroke-opacity=".5"/>` : ''}<rect width="${w}" height="${h}" rx="5" fill="none" stroke="#0003"/><g transform="scale(${k})">${places(d, w / k).map(([x, y, a]) => `<g transform="translate(${f(x)} ${d === 'tabs' ? 6 : y})">${a.p.map(path).join('')}</g>`).join('')}</g></svg>`;
  }
  const has = (l, k) => l.some(x => x[0] === k), split = s => { const [p, d] = String(s || '').split('+'); return [has(PAPERS, p) ? p : 'plain', has(DECOS, d) ? d : 'none']; }, join = (p, d) => p === 'plain' && d === 'none' ? null : p + '+' + d;
  return { PAPERS, DECOS, ART, SPECKS, RULED, base, strip, css, tile, thumb, split, join, mix };
})();
if (typeof module !== 'undefined') module.exports = Paper;
